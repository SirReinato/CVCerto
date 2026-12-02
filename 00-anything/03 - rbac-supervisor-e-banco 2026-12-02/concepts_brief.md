# RBAC, Painel de Supervisor, Cota Unificada de IA e Endurecimento do Banco de Dados

* **Author:** Renato França
* **Date:** 2026-12-02

## Overview

Evoluir o CVCerto para um modelo multiusuário controlado por RBAC com dois papéis (`supervisor` e `user`). O supervisor passa a contar com um Painel de Supervisor para criar contas (e-mail e senha temporária com troca obrigatória no primeiro acesso), ativar/desativar/excluir usuários, ajustar a cota diária unificada de IA (padrão de 10 requisições/dia compartilhadas entre análise de vaga, dossiê de entrevista e análise de habilidade) e acompanhar consumo diário e total de vagas enviadas. Usuários comuns iniciam com Perfil Mestre totalmente zerado — exigindo dados pessoais/cabeçalho, resumo profissional, ao menos 1 experiência e formação acadêmica antes de liberar IA/currículo adaptado —, têm as abas de Disparo Outlook e Radar Diário de Vagas IA bloqueadas, e recebem aviso transparente de que a conta é administrada pelo supervisor. A iniciativa também corrige o bug em que edições no Perfil Mestre não refletem no preview/PDF do currículo e aplica boas práticas de persistência atômica, sincronia de perfil e segurança RLS no Supabase.

## Analysis

### 1. Diagnóstico do Código Atual (Causas Raiz Identificadas)
* **Bug `ProfileEditor` -> `ResumeCanvas` / PDF:** Em `src/presentation/components/ResumeCanvas.tsx`, o bloco `<ContactInfo>` exibe uma string fixa (`SAMAMBAIA, DF. | (61) 9935-3163 | RFRANCA.LIMA@OUTLOOK.COM | 28 ANOS`) em vez de ler `data.personalInfo`. Em `src/presentation/components/WorkspaceLayout.tsx`, o `<PDFDownloadLink>` usa `fileName="cv-renato-de-franca-lima.pdf"` fixo e não possui `key` reativa ligada ao estado atualizado do currículo, o que pode manter o PDF em cache após edições. Em `src/screens/Home.tsx`, o estado inicial usa `MASTER_PROFILE` e `handleSaveProfile` apenas exibe um aviso caso a gravação falhe, deixando a tela local divergente do banco.
* **Seed Hardcoded para Novos Usuários:** `MasterProfileRepository.getOrCreateProfile()` semeia `MASTER_PROFILE` sempre que `master_facts` está vazio e também retorna `MASTER_PROFILE` em caso de erro de leitura. Além disso, o trigger `handle_new_user()` em `supabase/consolidated_schema.sql` preenche `public.profiles` com dados fixos.
* **Persistência Não-Atômica:** `MasterProfileRepository.saveProfile()` executa `DELETE` em `master_facts` seguido de `INSERT` sem transação. Uma falha no `INSERT` apaga todos os fatos do usuário. Além disso, `public.profiles` não é atualizado quando o usuário edita `personalInfo`.
* **Bypass de Cota e RBAC na Camada de IA:** `supabase/functions/analyze-job/index.ts` não valida JWT, `is_active`, papel ou cota diária. `AiJobAnalysisService.ts` possui fallback direto no navegador via `VITE_GEMINI_API_KEY`, e `AiSkillAnalysisService.ts` chama o Gemini diretamente do navegador com prompt contendo nome fixo.

### 2. Arquitetura de RBAC e Segurança no Servidor
* **Regra Central:** Ocultar abas no frontend não garante segurança. Todas as regras de RBAC, status da conta (`is_active`), cota diária e bloqueio de módulos precisam ser aplicadas no PostgreSQL (RLS e RPCs) e nas Edge Functions.
* **Papéis (`app_role`):** Evoluir o enum `app_role` para incluir `'supervisor'` ao lado de `'user'`, com função auxiliar `public.is_supervisor(uid uuid)` (`SECURITY DEFINER`, `SET search_path = public`) para políticas RLS sem recursão.
* **Ciclo de Vida de Contas (`supervisor-users` Edge Function):**
  * Criação de usuário via `SUPABASE_SERVICE_ROLE_KEY` no servidor, definindo senha temporária e `must_change_password = true` em `public.profiles`.
  * No primeiro login, `ForcePasswordChangeGate` bloqueia o workspace até o usuário definir uma nova senha via `supabase.auth.updateUser({ password })` e limpar a flag.
  * Desativação marca `profiles.is_active = false` e aplica banimento/revogação no `auth.users` via Admin API para impedir novos logins imediatamente.
  * Exclusão usa `auth.admin.deleteUser(targetUserId)` (com trava impedindo auto-exclusão do supervisor), acionando `ON DELETE CASCADE`.
* **Bloqueio de Radar e Outlook:** `daily-ai-jobs-radar` passa a exigir `is_supervisor(user.id)` (retornando `403` para `user`), e as políticas RLS de `ms_connections`, `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` ficam restritas ao supervisor.

### 3. Cota Diária Unificada de IA e Risco de Quota Compartilhada
* **Economia da Cota:** No plano gratuito do Gemini, a chave `GEMINI_API_KEY` do servidor é compartilhada por todos os usuários. Com 10 requisições/dia por usuário comum, 10 usuários podem somar até 100 chamadas diárias.
* **Contagem Atômica:** Criar tabela `public.ai_daily_usage` (chave `(user_id, usage_date)` em `America/Sao_Paulo`) e RPC transacional com `INSERT ... ON CONFLICT DO UPDATE ... WHERE used_count < p_limit` para evitar race conditions em cliques simultâneos.
* **Escopo da Cota:**
  * Analisar vaga + adaptar currículo (`analyze-job`) consome **1** requisição (pois a adaptação em `ResumeTailoringEngine` é determinística em TypeScript).
  * Análise de habilidade por IA (`analyze-skill`) consome **1** requisição da mesma cota; adição/edição manual de habilidades no `ProfileEditor` permanece livre (custo zero de IA).
  * Dossiê de entrevista: se gerado em chamada separada, consome **1** requisição da mesma cota; se incluído na resposta única de `analyze-job`, conta junto na mesma requisição.
  * Supervisor não sofre bloqueio de cota.

### 4. Onboarding Zerado, Validação de Completude e Transparência
* **Perfil Zerado:** Remover `MASTER_PROFILE` de `MasterProfileRepository.ts` e `Home.tsx`, substituindo por `EMPTY_RESUME_DATA` (preenchendo apenas o e-mail da conta autenticada quando disponível) e remover os valores fixos de `handle_new_user()`.
* **Regra Pura de Completude (`ProfileCompletenessValidator.ts`):** Exigir (1) dados pessoais/cabeçalho (`fullName`, `targetRoleOrTags`, `email`, `phone`, `location`), (2) resumo profissional, (3) ao menos 1 experiência profissional válida e (4) ao menos 1 formação acadêmica válida antes de liberar `JobAnalyzer` e geração de currículo adaptado.
* **Transparência Administrativa:** Exibir aviso claro em PT-BR no login/primeiro acesso e no rodapé/menu do usuário informando que a conta é administrada pelo supervisor do CVCerto, que gerencia acesso, limite diário de IA e visualiza métricas de uso (requisições diárias e quantidade de vagas enviadas).

### 5. Boas Práticas de Banco de Dados (Supabase)
* **Persistência Atômica (`save_master_profile` RPC):** Substituir `delete` + `insert` no client por uma função SQL transacional que atualiza `master_facts` e sincroniza os campos de contato/cabeçalho em `public.profiles` na mesma transação.
* **Índices:** Adicionar índices em `ai_generations(user_id, created_at desc)`, `job_applications(user_id, created_at desc)` e `profiles(is_active)` para acelerar consultas do Painel do Supervisor e contagem de métricas.
* **Fail-Closed no Frontend:** Se `AuthContext` falhar ao carregar o papel do usuário, assumir ausência de privilégios elevados; nunca fazer fallback silencioso para `supervisor` ou para `MASTER_PROFILE`.

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * RBAC (`supervisor` e `user`) validado no Supabase (RLS + Edge Functions) e refletido na UI.
  * Painel de Supervisor para criar contas com senha temporária, ativar/desativar/excluir usuários, ajustar cota diária e visualizar consumo diário de IA e total de vagas enviadas.
  * Troca obrigatória de senha no primeiro acesso (`must_change_password`).
  * Cota diária única (padrão 10/dia) para chamadas de IA (`analyze-job`, dossiê se separado, `analyze-skill`), com contagem atômica no servidor.
  * Onboarding zerado para novos perfis com obrigatoriedade de dados pessoais/cabeçalho, resumo, >= 1 experiência e >= 1 formação acadêmica.
  * Correção da sincronia `ProfileEditor` -> `ResumeCanvas` e PDF (`PDFDownloadLink`).
  * Bloqueio de Disparo Outlook (`email`) e Radar Diário (`portals`) para usuários comuns no frontend e no servidor.
  * Persistência atômica de `master_facts` + sincronia com `public.profiles` + índices + aviso de transparência.

* **Out-of-Scope Non-Goals:**
  * Sistema de pagamentos, assinaturas ou cobrança automatizada.
  * Edição direta do currículo de outros usuários pelo supervisor dentro da interface do app (o supervisor visualiza consumo diário, vagas enviadas e status da conta no painel).
  * Liberação do Radar Diário de Vagas IA ou integração Outlook para usuários comuns nesta etapa.
  * Alterações no formato visual dos templates de PDF além da correção dos dados dinâmicos e paginação.

## Alternatives Weighed

* **Gerenciar cota diária apenas no frontend (localStorage / estado React):** Rejeitado por ser trivialmente contornável limpando o armazenamento local ou chamando a API diretamente.
* **Manter `VITE_GEMINI_API_KEY` no client para `AiSkillAnalysisService` e fallback de `AiJobAnalysisService`:** Rejeitado porque expõe a chave da API no bundle do navegador e impede o controle de cota diária e de usuários desativados.
* **Limitar adição manual de habilidades no `ProfileEditor` a 10/dia:** Rejeitado após análise porque editar texto localmente não consome tokens de IA; a trava deve incidir apenas na chamada de IA (`analyze-skill`).
* **Manter `delete` + `insert` separados em `MasterProfileRepository.saveProfile`:** Rejeitado pelo risco de perda total de dados do perfil caso o `insert` falhe após o `delete`.

## Key Decisions & Staging for Next Steps

1. **Decisão em Aberto para Confirmar antes do `/egm-draft`:**
   * O auto-cadastro público (`signUp`) atualmente presente em `src/screens/Login.tsx` deve ser **removido/desativado** para que apenas o Supervisor crie contas, ou deve permanecer ativo como fallback?
   * O Dossiê de Entrevista continuará sendo gerado junto na chamada única de `analyze-job` (contando 1 requisição) ou terá botão separado (que também consumirá 1 requisição da cota)?
2. **Sequência de Fases Planejada:**
   * **Fase 1:** Migração SQL (`004_rbac_supervisor_quotas.sql`) com `app_role`, evolução de `profiles`, `ai_daily_usage`, `is_supervisor()`, `save_master_profile` RPC, `consume_ai_quota` RPC, índices e RLS.
   * **Fase 2:** Edge Functions (`supervisor-users`, endurecimento de `analyze-job` e `daily-ai-jobs-radar`, criação de `analyze-skill`).
   * **Fase 3:** Domínio e correção de bugs (`ProfileCompletenessValidator`, `EMPTY_RESUME_DATA`, `MasterProfileRepository`, `ResumeCanvas`, `WorkspaceLayout` e remoção de fallbacks Gemini no client).
   * **Fase 4:** `AuthContext` com RBAC/cota, `ForcePasswordChangeGate`, aviso de transparência, bloqueio de abas para `user`, `SupervisorPanel` (`*Stl`).
   * **Fase 5:** Testes E2E Playwright, `npm run lint`, `npm run build`, atualização de `AGENTS.md` e `npm run graphify`.
