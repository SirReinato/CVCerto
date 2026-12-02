# RBAC, Painel de Supervisor, Cota Unificada de IA e Endurecimento do Banco de Dados

*   **Author:** Renato França
*   **Status:** Proposed
*   **Date:** 2026-12-02

--------------------------------------------------------------------------------

## Overview

O CVCerto atualmente opera como uma aplicação voltada a um único usuário padrão: qualquer conta criada herda automaticamente um perfil mestre fixo com dados pessoais pré-preenchidos, não possui distinção de papéis entre administrador e usuários comuns e consome a API do Gemini sem controle de cota diária. Este documento define a evolução do sistema para um modelo multiusuário controlado por RBAC (`admin` exibido como "Supervisor" na UI, e `user`), com Painel de Supervisor para gestão de contas e cotas, onboarding zerado com requisitos mínimos obrigatórios, correção da sincronia entre edição do Perfil Mestre e visualização/exportação de currículo, e endurecimento da persistência e segurança no Supabase.

## The Problem

Hoje o sistema apresenta quatro limitações que impedem seu compartilhamento seguro com outros usuários:

1. **Ausência de controle de acesso e gestão de contas:** Não existe separação entre o criador da plataforma (`admin` / Supervisor) e usuários convidados (`user`), nem fluxo para criar contas com senha temporária, forçar troca de senha no primeiro acesso, desativar/excluir contas ou acompanhar consumo diário e vagas enviadas.
2. **Risco de esgotamento da cota gratuita de IA e acesso a módulos restritos:** Usuários comuns teriam acesso irrestrito às chamadas do Gemini (análise de vaga, dossiê de entrevista e análise de habilidades), além de visualizarem módulos que devem permanecer exclusivos do supervisor (aba `email` — Disparo Outlook — e aba `portals` — Radar Diário de Vagas IA).
3. **Perfis novos iniciam com dados de terceiros e edições não refletem no currículo:** Contas novas são semeadas automaticamente com dados pessoais fixos no código e no trigger do banco, em vez de começarem zeradas. Além disso, alterações feitas no cabeçalho e dados pessoais do Perfil Mestre não atualizam o currículo exibido/exportado em PDF devido a campos fixos no componente de visualização e cache do gerador de PDF.
4. **Fragilidade na persistência do banco de dados:** A gravação do Perfil Mestre apaga e reinsere registros sem transação atômica, `public.profiles` não é mantida sincronizada com os dados editados e não há controle de cota ou bloqueio de usuário inativo validado no servidor.

## Goals

*   **G1 — Controle de Acesso por Papéis (RBAC):** Garantir que apenas o papel `admin` (Supervisor) acesse o Painel de Supervisor (`supervisor`), Disparo Outlook (`email`) e Radar Diário de Vagas IA (`portals`), enquanto usuários `user` acessam exclusivamente seus próprios dados e módulos permitidos, com validação tanto na interface quanto no banco/Edge Functions.
*   **G2 — Painel de Supervisor:** Permitir criar usuários com e-mail e senha temporária (com troca obrigatória no primeiro acesso), ativar/desativar/excluir contas, ajustar a cota diária individual de IA e visualizar o consumo diário de IA e total de vagas enviadas por usuário.
*   **G3 — Cota Diária Unificada de IA:** Limitar usuários comuns a 10 requisições de IA por dia (valor padrão configurável por usuário), compartilhadas entre análise de vaga (+ adaptação local de currículo), dossiê de entrevista (ver OQ2) e análise de nova habilidade por IA.
*   **G4 — Onboarding Zerado e Qualidade Mínima:** Garantir que novos usuários iniciem com o Perfil Mestre vazio e precisem preencher dados pessoais/cabeçalho, resumo profissional, ao menos 1 experiência profissional e formação acadêmica antes de liberar análise de vaga e geração de currículo.
*   **G5 — Sincronia Fiel entre Perfil Mestre e Currículo:** Corrigir a renderização em tela e a exportação em PDF para que toda alteração salva no Perfil Mestre reflita imediatamente no currículo visualizado e baixado.
*   **G6 — Transparência e Boas Práticas no Supabase:** Exibir aviso claro de administração da conta pelo supervisor, garantir persistência transacional do perfil, sincronia com `public.profiles`, validação de usuários ativos e RLS restritiva.

## Non-Goals

*   Implementação de cobrança, planos pagos ou gateway de pagamento.
*   Edição direta do conteúdo do currículo de um usuário comum pelo supervisor dentro da interface do app.
*   Liberação do Radar Diário de Vagas IA ou disparo de e-mails via Outlook para usuários comuns nesta etapa.
*   Redesenho visual completo dos templates de PDF existentes além da correção dos dados dinâmicos, paginação e nome do arquivo.

## Resolved Decisions (Ex-Open Questions)

*   **OQ1 — Auto-cadastro público com aprovação do Supervisor:** O fluxo de `signUp` permanece disponível em `Login.tsx`, porém contas criadas por auto-cadastro iniciam com `is_active = false` (aguardando validação). Ao entrar, o usuário é direcionado para uma tela bloqueante informando que o cadastro aguarda aprovação do supervisor (`PendingApprovalGate`), sem acesso ao workspace nem consumo de IA. No Painel do Supervisor, o administrador visualiza as contas pendentes e decide aprovar/ativar ou excluir.
*   **OQ2 — Dossiê de Entrevista na cota:** O Dossiê de Entrevista permanece gerado dentro da chamada única de `analyze-job`, consumindo **1 requisição** no total.

## Critical User Journeys (CUJs)

### CUJ 1: Criação de Usuário pelo Supervisor e Primeiro Acesso
*   **Given**: O supervisor está autenticado no Painel de Supervisor.
*   **When**: Cria uma conta informando e-mail, nome e senha temporária, e o usuário convidado realiza o primeiro login com essas credenciais.
*   **Then**: O usuário é bloqueado no gate de troca obrigatória de senha até definir sua senha definitiva, visualiza o aviso de transparência administrativa e entra no Perfil Mestre totalmente zerado.

### CUJ 2: Preenchimento do Perfil Zerado e Reflexo Imediato no Currículo
*   **Given**: Um usuário comum acessa o sistema pela primeira vez com o Perfil Mestre vazio.
*   **When**: Preenche dados pessoais/cabeçalho, resumo profissional, ao menos 1 experiência e 1 formação acadêmica e salva.
*   **Then**: Os dados são persistidos atomicamente no banco, o preview do currículo e o PDF exportado passam a exibir exatamente os novos dados, e a aba de análise de vagas com IA é desbloqueada.

### CUJ 3: Consumo da Cota Diária Unificada de IA
*   **Given**: Um usuário comum possui perfil completo e saldo diário de 10 requisições de IA.
*   **When**: Executa análises de vaga ou análises de habilidades com IA até atingir 10 requisições no dia.
*   **Then**: Cada chamada decrementa o saldo no servidor de forma atômica; na 11ª tentativa, o servidor retorna bloqueio de cota e a interface informa o limite atingido sem consumir a API do Gemini.

### CUJ 4: Monitoramento e Gestão de Acesso pelo Supervisor
*   **Given**: O supervisor acessa o Painel de Supervisor.
*   **When**: Consulta a lista de usuários ou altera o status/cota de uma conta (ex.: desativar ou excluir um usuário).
*   **Then**: O painel exibe o consumo de IA do dia e o total de vagas enviadas de cada usuário; uma conta desativada tem seu acesso e sessões ativas bloqueados imediatamente no servidor.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

A arquitetura separa estritamente a **experiência na interface** (ocultação de abas, checklists e indicadores) da **aplicação real de segurança e cotas** (PostgreSQL RLS, RPCs transacionais e Edge Functions autenticadas).

### 1. Fluxo de Autenticação, RBAC e Cota de IA

```mermaid
flowchart TD
    A["Login (Supabase Auth)"] --> B{"profiles.is_active?"}
    B -- "false" --> B1["Bloqueio / SignOut imediato"]
    B -- "true" --> C{"must_change_password?"}
    C -- "true" --> C1["ForcePasswordChangeGate (updateUser + clear_must_change_password)"]
    C -- "false" --> D["Workspace (Home + WorkspaceLayout)"]
    D --> E{"role === 'admin' (Supervisor)?"}
    E -- "true" --> E1["Todas as abas + Painel Supervisor + Sem limite de IA"]
    E -- "false" --> E2["Oculta email e portals + Exibe saldo IA (X/10)"]
    E2 --> F{"ReadyResumeSchema.safeParse?"}
    F -- "false" --> F1["Banner de pendencias + Bloqueia Analisar Vaga"]
    F -- "true" --> G["Chama Edge Function (analyze-job / analyze-skill)"]
    G --> H["JWT + is_active + consume_ai_quota() atomico -> Gemini"]
```

### 2. Camada de Banco de Dados & Boas Práticas (Supabase)

*   **Reutilização de Papéis (`app_role` e `user_roles`):**
    *   Reutilizar o enum existente `public.app_role ('user', 'admin')` sem `ALTER TYPE`, evitando erro transacional `55P04` no PostgreSQL e papéis mortos. No banco, `'admin'` representa o papel de Supervisor (exibido como "Supervisor" na UI em PT-BR).
    *   Normalizar `public.user_roles` para 1 papel por usuário (ao promover para `'admin'`, remover `'user'` do mesmo `user_id`), e criar função auxiliar `public.is_supervisor(uid uuid) returns boolean` (`SECURITY DEFINER`, `STABLE`, `SET search_path = public`) verificando `role = 'admin'`.
    *   **Promoção inicial idempotente:** Executar passo SQL idempotente pós-migração (`INSERT INTO public.user_roles (user_id, role) SELECT id, 'admin' FROM auth.users WHERE email = '<SUPERVISOR_EMAIL>' ON CONFLICT DO NOTHING`) sem commitar e-mail pessoal (PII) na migração versionada.
*   **Evolução de `public.profiles` e Trigger `handle_new_user()`:**
    *   Remover os valores pessoais fixos de `handle_new_user()`. Gravar apenas `id`, `full_name` (de `raw_user_meta_data->>'full_name'`, default `''`), `is_active = coalesce((raw_user_meta_data->>'created_by_supervisor')::boolean, false)` (assim contas criadas via `signUp` público iniciam com `is_active = false`, aguardando aprovação do supervisor), `must_change_password = coalesce((raw_user_meta_data->>'must_change_password')::boolean, false)` e `daily_ai_quota = 10` (`check (daily_ai_quota >= 0)`). Não duplicar `email` nem criar `created_by` (o e-mail de autenticação reside em `auth.users`).
    *   **Fechamento de auto-escalação:** Remover a política `profiles_update_own` (`DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;`), impedindo que clientes alterem `is_active`, `must_change_password` ou `daily_ai_quota` via PostgREST. Toda mutação passa exclusivamente por RPCs `SECURITY DEFINER` ou `service_role`.
    *   **Limpeza de `must_change_password`:** Criar RPC `public.clear_must_change_password()` (`SECURITY DEFINER`, `SET search_path = public`) que valida `auth.uid()` e `is_active = true`, atualizando `must_change_password = false` após `supabase.auth.updateUser({ password })`.
*   **Persistência Atômica do Perfil Mestre (`save_master_profile` RPC):**
    *   Substituir o padrão atual `delete` + `insert` no client por uma RPC PostgreSQL `public.save_master_profile(p_profile jsonb)` (`SECURITY DEFINER`, `SET search_path = public`) executada em transação única:
        1. Valida `auth.uid()` e `is_active = true`.
        2. Atualiza `public.profiles` (`full_name` coalescido para `''`, `target_role`, `phone`, `city`, `age`, `linkedin_url`, `github_url`, `updated_at`) a partir de `p_profile->'personalInfo'`.
        3. Remove os registros antigos de `public.master_facts` do usuário e insere os novos fatos mantendo exatamente a estrutura atual (`personal_info` contendo `personalInfo`, `summary`, `languages` e `additionalInfo`, além de `experience`, `education`, `certification`, `skill`, `project`). Se qualquer inserção falhar, toda a transação sofre rollback.
*   **Controle Atômico de Cota Diária (`ai_daily_usage` + `consume_ai_quota` RPC):**
    *   Nova tabela `public.ai_daily_usage (user_id uuid, usage_date date, used_count int not null default 0, updated_at timestamptz, primary key (user_id, usage_date))` com `ENABLE ROW LEVEL SECURITY`.
    *   A data de corte usa `timezone('America/Sao_Paulo', now())::date`.
    *   `REVOKE ALL ON FUNCTION public.consume_ai_quota(uuid) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid) TO service_role;` (impedindo IDOR pelo navegador).
    *   A RPC bloqueia/lê `profiles` (`is_active`, `daily_ai_quota`): se `NOT is_active`, retorna `{ allowed: false }`. Se `is_supervisor(p_user_id)`, incrementa `ai_daily_usage` para auditoria/visibilidade no painel e retorna `{ allowed: true }`. Para `user`, se `daily_ai_quota <= 0`, retorna `{ allowed: false }` **antes** do `INSERT ... ON CONFLICT`; caso contrário, executa `INSERT ... ON CONFLICT (user_id, usage_date) DO UPDATE SET used_count = ai_daily_usage.used_count + 1 WHERE ai_daily_usage.used_count < v_limit`, retornando `(allowed boolean, used_count int, daily_limit int, remaining int)` sob semântica de pré-cobrança (sem estorno em erro 5xx).
*   **Políticas RLS:**
    *   Adicionar `user_roles_select_own` e `ai_daily_usage_select_own` (`for select using (auth.uid() = user_id)`), sem políticas de escrita client-side.
    *   Restringir `ms_connections` (tokens OAuth do Microsoft Outlook), `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` para `auth.uid() = user_id AND public.is_supervisor(auth.uid())`, preservando isolamento entre supervisores.
    *   Adicionar política `SELECT` para `is_supervisor(auth.uid())` em `profiles`, `user_roles`, `ai_daily_usage` e `job_applications`. Reutilizar os índices já existentes (`idx_applications_user_status`, etc.) sem criar índices especulativos.

### 3. Camada de Servidor (Supabase Edge Functions)

*   **`supabase/functions/_shared/auth.ts` (Novo Módulo Compartilhado):**
    *   Centraliza headers CORS, validação de JWT (`auth.getUser`), leitura de `profiles.is_active`, verificação de `is_supervisor(user.id)` e consumo de cota via `consume_ai_quota` usando `service_role`, evitando duplicação entre as 4 Edge Functions.
*   **`supervisor-users` (Nova Edge Function):**
    *   Exige `is_supervisor(caller.id)` e recebe `POST` com `{ action: 'list' | 'create' | 'toggle_active' | 'update_quota' | 'reset_password' | 'delete', ... }`:
        *   `list`: combina `auth.admin.listUsers()`, `profiles`, `user_roles`, consumo de hoje em `ai_daily_usage` e contagem de vagas enviadas (`job_applications` com `status NOT IN ('rascunho', 'curriculo_gerado')`).
        *   `create`: `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, created_by_supervisor: true, must_change_password: true } })`, define `daily_ai_quota` e `is_active = true`.
        *   `toggle_active`: aprova/ativa contas pendentes ou desativa contas existentes atualizando `profiles.is_active`; ao desativar após uso, aplica `ban_duration` e executa `auth.admin.signOut(targetId, 'global')` para revogação imediata das sessões ativas (ao aprovar/ativar, garante `ban_duration: 'none'`).
        *   `update_quota` / `reset_password`: ajusta `daily_ai_quota` ou redefine senha temporária + `must_change_password = true`.
        *   `delete`: bloqueia auto-exclusão (`targetId === caller.id`) e executa `auth.admin.deleteUser(targetId)`.
*   **`analyze-job` (Endurecimento):**
    *   Usa `_shared/auth.ts` + `@supabase/supabase-js` para validar JWT, checar `is_active`, consumir cota (HTTP `429` se esgotada) e registrar auditoria em `ai_generations`.
*   **`analyze-skill` (Nova Edge Function) & `evaluateMockInterviewAnswer`:**
    *   `analyze-skill` substitui a chamada direta ao Gemini que hoje ocorre em `AiSkillAnalysisService.ts`, validando JWT, `is_active` e consumindo 1 crédito via `_shared/auth.ts` (usando dados reais do perfil, sem nome fixo).
    *   `evaluateMockInterviewAnswer()` em `AiJobAnalysisService.ts` deve ser migrada para rota autenticada via Edge Function (ou convertida para avaliação determinística local), eliminando qualquer uso de `VITE_GEMINI_API_KEY` no navegador.
*   **`daily-ai-jobs-radar` (Endurecimento):**
    *   Usa `_shared/auth.ts` para exigir `is_supervisor(user.id)`, retornando HTTP `403` para usuários comuns.

### 4. Camada de Domínio, Correção de Sync e Apresentação (Frontend)

*   **Domínio (`src/domain/`):**
    *   `entities/UserAccess.ts`: tipos `AppRole` (`'user' | 'admin'`), `UserAccessProfile`, `SupervisorUserItem` e schemas Zod de resposta das Edge Functions.
    *   `entities/Resume.ts`: exportar `EMPTY_RESUME_DATA` e `ReadyResumeSchema` (estendendo `ResumeDataSchema` com `.min(1)` em `experiences` e `education`, exigindo `personalInfo.fullName`, `targetRoleOrTags`, `email`, `phone`, `city` e `summary` não vazio), evitando criar validador paralelo.
*   **Infraestrutura (`src/infrastructure/`):**
    *   `MasterProfileRepository.ts`: remove `MASTER_PROFILE`, retorna `EMPTY_RESUME_DATA` quando `master_facts` está vazio, propaga erros de leitura e invoca `supabase.rpc('save_master_profile', { p_profile })`.
    *   `SupervisorRepository.ts`: encapsula chamadas à Edge Function `supervisor-users`, consulta ao saldo diário (`ai_daily_usage`) e trata `FunctionsHttpError` via `error.context.status`.
    *   `AiJobAnalysisService.ts` e `AiSkillAnalysisService.ts`: removem `VITE_GEMINI_API_KEY`, `fallbackLocalAnalysis()` com PII fixo e chamadas diretas ao Gemini; tratam HTTP `403` e `429` via `FunctionsHttpError` com mensagens claras em PT-BR.
*   **Correção do Bug `ProfileEditor` -> `ResumeCanvas` / PDF / ATS:**
    *   `ResumeCanvas.tsx`: substituir o bloco fixo `<ContactInfo>` pelas propriedades dinâmicas de `data.personalInfo` (`city`, `phone`, `email`, `age`, `linkedin`, `github`) e tornar o rodapé do template `moderno` dinâmico (removendo `"Renato de França Lima • Currículo Profissional N2/N3 • Padrão A4 Oficial"`), ocultando seções opcionais vazias.
    *   `ResumePDFTemplate.tsx`: tornar `<Document title>` e rodapé `moderno` dinâmicos a partir de `data.personalInfo.fullName`, e ocultar a seção `RESUMO PROFISSIONAL` quando `data.summary` estiver vazio.
    *   `AtsTextFormatter.ts`: remover `filename = "cv-renato-de-franca-lima-ats.txt"` hardcoded.
    *   `WorkspaceLayout.tsx` e `ApplicationsKanban.tsx`: gerar `fileName` dinâmico no `<PDFDownloadLink>` com `key` reativa ligada ao estado do currículo + template; ocultar botão Outlook no Kanban quando `!isSupervisor`.
    *   `Home.tsx`: inicializar estado com `EMPTY_RESUME_DATA`, usar título dinâmico em vez de `"Currículo Base Oficial (N2/N3)"`, propagar falhas em `handleSaveProfile` e `handleSaveNewSkill`, e atualizar saldo de cota após chamadas de IA.
*   **Contexto, Gates e Painel (`src/context/`, `src/presentation/`):**
    *   `AuthContext.tsx`: expõe `role`, `isSupervisor`, `isActive`, `mustChangePassword`, `aiQuota` (`usedToday`, `dailyLimit`, `remaining`), `accessLoading` (bloqueando montagem prematura em `ProtectedRoute.tsx` até resolver papel/status) e `refreshAccessProfile()`, com comportamento *fail-closed* para `'user'` sem privilégios elevados.
    *   `ForcePasswordChangeGate.tsx` (`*Stl`): intercepta login quando `mustChangePassword === true`.
    *   `PendingApprovalGate.tsx` (`*Stl`): tela exibida quando `!isActive` (usuário recém-cadastrado via `signUp` público aguardando aprovação do supervisor), com aviso claro de validação pendente e botão de logout / atualizar status.
    *   `ProfileReadinessBanner.tsx` (`*Stl`): exibido em `JobAnalyzer.tsx`, lista pendências do `ReadyResumeSchema` e desabilita análise quando `!isReady` ou `aiQuota.remaining <= 0`.
    *   `SupervisorPanel.tsx` (`*Stl`): aba exclusiva do supervisor (`supervisor`) com tabela única enxuta de usuários (consumo hoje, vagas enviadas, status, cota), ações inline (ativar/desativar, editar cota, resetar senha, excluir com confirmação) e 1 formulário de criação de conta.
    *   **Aviso de Transparência:** Banner informativo passivo em PT-BR visível em `Login.tsx` e no menu/rodapé de conta em `WorkspaceLayout.tsx` informando administração pelo supervisor (consumo diário e contagem de vagas enviadas) e privacidade do conteúdo do currículo.

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: Gerenciar cota diária apenas no frontend (`localStorage` ou estado React)
*   **Pros**: Implementação rápida sem necessidade de criar tabela `ai_daily_usage` ou RPC no PostgreSQL.
*   **Cons**: Facilmente contornável limpando o armazenamento do navegador, abrindo aba anônima ou chamando a Edge Function diretamente; não protege a `GEMINI_API_KEY` gratuita contra abuso.
*   **Reason for Rejection**: Segurança e controle de cota dependem de estado confiável no servidor; validação client-side serve apenas para feedback visual.

### Alternative B: Manter `VITE_GEMINI_API_KEY` no client para `AiSkillAnalysisService` e fallback de `AiJobAnalysisService`
*   **Pros**: Evita criar a Edge Function `analyze-skill` e mantém um fallback offline de Edge Function para análise de vagas.
*   **Cons**: Expõe a chave da API do Gemini no bundle JavaScript público do navegador, permite bypass completo da cota diária de 10 requisições e impede bloquear usuários desativados (`is_active = false`).
*   **Reason for Rejection**: Viola o princípio de zero segredos no client-side e inviabiliza o enforcement da cota diária e do RBAC.

### Alternative C: Limitar a adição manual de habilidades no `ProfileEditor` a 10/dia
*   **Pros**: Aplicaria uma trava numérica uniforme sobre qualquer cadastro de habilidade.
*   **Cons**: Digitar habilidades no Perfil Mestre não consome tokens do Gemini; bloquearia usuários preenchendo seu perfil inicial sem trazer economia real de API.
*   **Reason for Rejection**: Rejected by author: a trava de 10 requisições/dia deve incidir exclusivamente sobre operações que consomem a API de IA (`analyze-job` e `analyze-skill`), mantendo a edição manual do perfil livre.

### Alternative D: Manter `delete` + `insert` separados em `MasterProfileRepository.saveProfile`
*   **Pros**: Não exige escrever função RPC no PostgreSQL.
*   **Cons**: Se o `insert` falhar por rede, timeout ou violação de schema após o `delete`, todos os fatos do perfil do usuário são apagados permanentemente, além de manter `public.profiles` dessincronizada.
*   **Reason for Rejection**: Risco inaceitável de perda de dados; substituído por uma RPC transacional única (`save_master_profile`).

### Alternative E: Permitir que o Painel do Supervisor edite currículos de outros usuários diretamente na UI
*   **Pros**: Daria controle de edição completo ao supervisor pela interface.
*   **Cons**: Aumenta a complexidade da UI, cria risco de sobrescrever dados reais do candidato sem consentimento e desvia do objetivo de acompanhar apenas uso e candidaturas.
*   **Reason for Rejection**: Rejected by author: no Painel do Supervisor basta visualizar consumo diário de IA, vagas enviadas e gerenciar contas/cotas.

### Alternative F: Usar apenas `inviteUserByEmail` do Supabase Auth em vez de senha temporária + `ForcePasswordChangeGate`
*   **Pros**: Evita `must_change_password`, `clear_must_change_password()` RPC e `ForcePasswordChangeGate`.
*   **Cons**: O SMTP gratuito padrão do Supabase limita envios a 2 e-mails/hora, inviabilizando criar contas rapidamente para amigos sem configurar provedor SMTP externo.
*   **Reason for Rejection**: O fluxo com senha temporária + troca obrigatória no primeiro login funciona de forma imediata sem dependência de SMTP customizado.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security & Privacy:**
    *   `SUPABASE_SERVICE_ROLE_KEY` e `GEMINI_API_KEY` restritas exclusivamente às Supabase Edge Functions (nunca em `VITE_*`).
    *   Fail-closed no `AuthContext` e `ProtectedRoute`: em caso de erro de leitura de papel/perfil, assumir ausência de privilégios elevados.
    *   Transparência clara ao usuário final sobre a administração da conta pelo supervisor e visualização de métricas de uso (consumo diário e vagas enviadas).
*   **Styling & Governance (`AGENTS.md`):**
    *   Zero arquivos `.css` dentro de `src/` e sufixo obrigatório `Stl` em 100% dos styled-components criados ou modificados em componentes legados.
*   **Quota Safety & Rollout:**
    *   Contagem de cota diária via `INSERT ... ON CONFLICT DO UPDATE ... WHERE used_count < v_limit` para eliminar *race conditions* em cliques simultâneos, com pré-cobrança.
    *   A migração `004_rbac_supervisor_quotas.sql` deve preservar os dados existentes em `master_facts`, seguida de promoção idempotente do usuário administrador inicial para `'admin'`.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `supabase/migrations/004_rbac_supervisor_quotas.sql` (Create)
*   **Type / Scope**: Migração SQL PostgreSQL / Supabase
*   **Proposed Changes**: Reutiliza `app_role ('user', 'admin')`; adiciona `is_active`, `must_change_password` e `daily_ai_quota` em `public.profiles`; executa `DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;`; cria `public.is_supervisor(uid uuid)` (`role = 'admin'`); remove dados pessoais hardcoded de `handle_new_user()`; cria `public.ai_daily_usage` com `ENABLE ROW LEVEL SECURITY`; cria `public.consume_ai_quota(p_user_id uuid)` (com `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`, guard `NOT is_active OR v_limit <= 0`, retorno `(allowed, used_count, daily_limit, remaining)` e auditoria para admin); cria `public.save_master_profile(p_profile jsonb)` e `public.clear_must_change_password()`; adiciona `user_roles_select_own`, `ai_daily_usage_select_own` e leitura do supervisor; restringe `ms_connections`, `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` com `auth.uid() = user_id AND public.is_supervisor(auth.uid())`.

#### 2. `supabase/consolidated_schema.sql` (Modify)
*   **Type / Scope**: Schema consolidado de referência
*   **Proposed Changes**: Espelhar integralmente as alterações da migration `004_rbac_supervisor_quotas.sql` (colunas de `profiles`, remoção de `profiles_update_own`, `ai_daily_usage`, RPCs, trigger `handle_new_user` limpo e políticas RLS) para manter paridade de ambiente limpo.

#### 3. `supabase/functions/_shared/auth.ts` (Create)
*   **Type / Scope**: Módulo compartilhado de Edge Functions (Deno / TypeScript)
*   **Proposed Changes**: Centraliza CORS, extração e validação de JWT (`auth.getUser`), checagem de `profiles.is_active`, verificação de `is_supervisor` e invocação de `consume_ai_quota` via `service_role`.

#### 4. `supabase/functions/supervisor-users/index.ts` (Create)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Endpoint administrativo protegido por `_shared/auth.ts` (`is_supervisor`) recebendo `POST { action: 'list' | 'create' | 'toggle_active' | 'update_quota' | 'reset_password' | 'delete', ... }`. Lista usuários via `auth.admin.listUsers()` + `profiles` + `ai_daily_usage` + contagem de `job_applications` (`status NOT IN ('rascunho', 'curriculo_gerado')`); cria usuário com `must_change_password: true`; ao desativar, aplica `ban_duration` e `auth.admin.signOut(targetId, 'global')`; bloqueia auto-exclusão.

#### 5. `supabase/functions/analyze-skill/index.ts` (Create)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Move a análise de novas habilidades com Gemini do navegador para o servidor usando `_shared/auth.ts`, consumindo 1 crédito da cota diária e montando prompt com dados reais do perfil do usuário (sem nome fixo).

#### 6. `supabase/functions/analyze-job/index.ts` (Modify)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Integra `@supabase/supabase-js` + `_shared/auth.ts` para validar JWT, `is_active` e consumir cota (`429` se esgotada), removendo comentários com nome fixo.

#### 7. `supabase/functions/daily-ai-jobs-radar/index.ts` (Modify)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Exige `is_supervisor(user.id)` via `_shared/auth.ts`, retornando HTTP `403` para usuários comuns.

#### 8. `src/shared/types/database.types.ts` (Modify)
*   **Type / Scope**: Tipagem TypeScript do banco
*   **Proposed Changes**: Atualiza tipos de `app_role` (`'user' | 'admin'`), novos campos de `profiles`, tabela `ai_daily_usage` e assinaturas das RPCs `save_master_profile`, `consume_ai_quota` e `clear_must_change_password`.

#### 9. `src/domain/entities/UserAccess.ts` e `src/domain/entities/Resume.ts` (Create / Modify)
*   **Type / Scope**: Camada de Domínio (Entidades e Schemas Zod)
*   **Proposed Changes**:
    *   `UserAccess.ts`: define `AppRole`, `UserAccessProfile`, `SupervisorUserItem` e schemas Zod das respostas da Edge Function `supervisor-users` e saldo de cota.
    *   `Resume.ts`: exporta `EMPTY_RESUME_DATA` e `ReadyResumeSchema` (estendendo `ResumeDataSchema` com `.min(1)` em `experiences` e `education`, exigindo `fullName`, `targetRoleOrTags`, `email`, `phone`, `city` e `summary`).

#### 10. `src/infrastructure/supabase/MasterProfileRepository.ts` e `SupervisorRepository.ts` (Modify / Create)
*   **Type / Scope**: Camada de Infraestrutura (Repositórios)
*   **Proposed Changes**:
    *   `MasterProfileRepository.ts`: remove `MASTER_PROFILE`; retorna `EMPTY_RESUME_DATA` quando vazio; propaga erros; usa `supabase.rpc('save_master_profile', { p_profile })`.
    *   `SupervisorRepository.ts`: encapsula chamadas à Edge Function `supervisor-users`, lê saldo diário em `ai_daily_usage` e trata `FunctionsHttpError` (`error.context.status`).

#### 11. `src/infrastructure/ai/AiJobAnalysisService.ts` e `AiSkillAnalysisService.ts` (Modify)
*   **Type / Scope**: Camada de Infraestrutura (Serviços de IA)
*   **Proposed Changes**: Remove chamadas diretas ao Gemini via `VITE_GEMINI_API_KEY` (incluindo `evaluateMockInterviewAnswer()` e `fallbackLocalAnalysis()` com PII fixo); `AiSkillAnalysisService` invoca `analyze-skill`; ambos tratam `403`/`429` via `FunctionsHttpError` (`error.context.status`).

#### 12. `src/context/AuthContext.tsx` e `src/rotas/ProtectedRoute.tsx` (Modify)
*   **Type / Scope**: Contexto Global de Sessão, RBAC e Guarda de Rota
*   **Proposed Changes**: `AuthContext` expõe `role`, `isSupervisor`, `isActive`, `mustChangePassword`, `aiQuota`, `accessLoading` e `refreshAccessProfile()`, com *fail-closed* para `'user'` em caso de erro. `ProtectedRoute.tsx` aguarda `loading || accessLoading` e direciona `!isActive` para `PendingApprovalGate` (sem montar `Home.tsx`).

#### 13. `src/presentation/components/ResumeCanvas.tsx`, `ResumePDFTemplate.tsx` e `src/domain/services/AtsTextFormatter.ts` (Modify)
*   **Type / Scope**: Visualização, Exportação PDF e Texto ATS (`*Stl`)
*   **Proposed Changes**:
    *   `ResumeCanvas.tsx`: `<ContactInfo>` dinâmico usando `data.personalInfo` (`city`, `phone`, `email`, `age`, `linkedin`, `github`), rodapé `moderno` dinâmico, ocultação de seções vazias e `*Stl` nos componentes tocados.
    *   `ResumePDFTemplate.tsx`: `<Document title>` e rodapé `moderno` dinâmicos; oculta `RESUMO PROFISSIONAL` se `summary` vazio.
    *   `AtsTextFormatter.ts`: remove `filename = "cv-renato-de-franca-lima-ats.txt"` hardcoded.

#### 14. `src/presentation/components/WorkspaceLayout.tsx`, `ApplicationsKanban.tsx`, `JobAnalyzer.tsx` e `NewSkillView.tsx` (Modify)
*   **Type / Scope**: Camada de Apresentação (`*Stl`)
*   **Proposed Changes**:
    *   `WorkspaceLayout.tsx`: `fileName` dinâmico + `key` reativa no `<PDFDownloadLink>`; oculta `email` e `portals` quando `!isSupervisor`; exibe `supervisor` para `isSupervisor`; exibe saldo `IA Hoje: X/10` e aviso de transparência no menu/rodapé de conta.
    *   `ApplicationsKanban.tsx`: `fileName` dinâmico + `key` no `<PDFDownloadLink>` e ocultação do botão Outlook quando `onSendEmail` for `undefined`.
    *   `JobAnalyzer.tsx`: renderiza `ProfileReadinessBanner`, bloqueia envio quando `!isReady` ou `aiQuota.remaining <= 0`, exibe erros `403`/`429` e atualiza saldo.
    *   `NewSkillView.tsx`: trata erros `403`/`429` e atualiza saldo após análise.

#### 15. `src/presentation/components/ForcePasswordChangeGate.tsx`, `PendingApprovalGate.tsx`, `ProfileReadinessBanner.tsx` e `SupervisorPanel.tsx` (Create)
*   **Type / Scope**: Camada de Apresentação (`*Stl` + `theme.ts`, zero `.css`)
*   **Proposed Changes**:
    *   `ForcePasswordChangeGate.tsx`: intercepta `mustChangePassword === true`, atualiza senha e chama `clear_must_change_password()`.
    *   `PendingApprovalGate.tsx`: tela exibida quando `!isActive` (usuário cadastrado via `signUp` público aguardando validação do supervisor), com botões de atualizar status e sair.
    *   `ProfileReadinessBanner.tsx`: checklist dos 4 blocos obrigatórios com atalho para `edit`.
    *   `SupervisorPanel.tsx`: tabela enxuta de usuários (e-mail, nome, status ativo/pendente, consumo hoje, vagas enviadas, cota), ações inline (aprovar/ativar/desativar, cota, resetar senha, excluir) e formulário de criação de usuário.

#### 16. `src/screens/Home.tsx` e `src/screens/Login.tsx` (Modify)
*   **Type / Scope**: Telas Principais (`*Stl`)
*   **Proposed Changes**:
    *   `Home.tsx`: inicializa com `EMPTY_RESUME_DATA`, título dinâmico, redireciona perfil vazio para `edit`, passa `onSendEmail={isSupervisor ? ... : undefined}`, bloqueia abas restritas, propaga erros em `handleSaveProfile` e `handleSaveNewSkill`, e integra `ForcePasswordChangeGate` e `SupervisorPanel`.
    *   `Login.tsx`: exibe aviso passivo de transparência administrativa e mantém `signUp` público informando que o acesso será liberado após validação do supervisor (`PendingApprovalGate`).

#### 17. `.env.example`, `AGENTS.md`, `README.md`, `tests/e2e/radar.spec.ts` e `tests/e2e/rbac-supervisor.spec.ts` (Modify / Create)
*   **Type / Scope**: Governança, Documentação e Testes E2E
*   **Proposed Changes**: Deduplicar `ADZUNA_APP_ID`/`ADZUNA_APP_KEY` e remover `VITE_GEMINI_API_KEY` em `.env.example`; atualizar `AGENTS.md` e `README.md`; atualizar `tests/e2e/radar.spec.ts` com mocks de `profiles` e `user_roles` (`role: 'admin'`); criar `tests/e2e/rbac-supervisor.spec.ts` cobrindo onboarding zerado, reflexo `ProfileEditor -> ResumeCanvas`, gate de perfil mínimo, ocultação de abas, troca de senha e `SupervisorPanel`.

### Verification Plan

*   **Compilation/Build**: `npm run build` (`tsc -b && vite build`) sem erros de tipagem ou bundle.
*   **Static Analysis & Linting**: `npm run lint` (`eslint .`) sem novos erros ou warnings críticos; zero `.css` em `src/` e sufixo `Stl` em 100% dos styled-components novos/modificados.
*   **Security & Dependencies**: `npm audit` e `npx semgrep scan --config auto` (ausência de `SERVICE_ROLE_KEY` ou chaves privadas em `src/` e `VITE_*`).
*   **E2E/Integration**: `npm run test:e2e` executando `tests/e2e/rotas.spec.ts`, `tests/e2e/radar.spec.ts` e `tests/e2e/rbac-supervisor.spec.ts` em Chromium headless.
*   **Architecture Graph**: `npm run graphify` atualizado após todas as alterações estruturais.

--------------------------------------------------------------------------------

*Drafted with EGM*
