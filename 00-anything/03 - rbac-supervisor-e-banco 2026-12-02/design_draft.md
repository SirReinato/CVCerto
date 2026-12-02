# RBAC, Painel de Supervisor, Cota Unificada de IA e Endurecimento do Banco de Dados

*   **Author:** Renato França
*   **Status:** Draft
*   **Date:** 2026-12-02

--------------------------------------------------------------------------------

## Overview

O CVCerto atualmente opera como uma aplicação voltada a um único usuário padrão: qualquer conta criada herda automaticamente um perfil mestre fixo com dados pessoais pré-preenchidos, não possui distinção de papéis entre administrador e usuários comuns e consome a API do Gemini sem controle de cota diária. Este documento define a evolução do sistema para um modelo multiusuário controlado por RBAC (`supervisor` e `user`), com Painel de Supervisor para gestão de contas e cotas, onboarding zerado com requisitos mínimos obrigatórios, correção da sincronia entre edição do Perfil Mestre e visualização/exportação de currículo, e endurecimento da persistência e segurança no Supabase.

## The Problem

Hoje o sistema apresenta quatro limitações que impedem seu compartilhamento seguro com outros usuários:

1. **Ausência de controle de acesso e gestão de contas:** Não existe separação entre o criador da plataforma (`supervisor`) e usuários convidados (`user`), nem fluxo para criar contas com senha temporária, forçar troca de senha no primeiro acesso, desativar/excluir contas ou acompanhar consumo diário e vagas enviadas.
2. **Risco de esgotamento da cota gratuita de IA e acesso a módulos restritos:** Usuários comuns teriam acesso irrestrito às chamadas do Gemini (análise de vaga, dossiê de entrevista e análise de habilidades), além de visualizarem módulos que devem permanecer exclusivos do supervisor (Disparo Outlook e Radar Diário de Vagas IA).
3. **Perfis novos iniciam com dados de terceiros e edições não refletem no currículo:** Contas novas são semeadas automaticamente com dados pessoais fixos no código e no trigger do banco, em vez de começarem zeradas. Além disso, alterações feitas no cabeçalho e dados pessoais do Perfil Mestre não atualizam o currículo exibido/exportado em PDF devido a campos fixos no componente de visualização e cache do gerador de PDF.
4. **Fragilidade na persistência do banco de dados:** A gravação do Perfil Mestre apaga e reinsere registros sem transação atômica, `public.profiles` não é mantida sincronizada com os dados editados e não há controle de cota ou bloqueio de usuário inativo validado no servidor.

## Goals

*   **G1 — Controle de Acesso por Papéis (RBAC):** Garantir que apenas o papel `supervisor` acesse o Painel de Supervisor, Disparo Outlook e Radar Diário de Vagas IA, enquanto usuários `user` acessam exclusivamente seus próprios dados e módulos permitidos, com validação tanto na interface quanto no banco/Edge Functions.
*   **G2 — Painel de Supervisor:** Permitir criar usuários com e-mail e senha temporária (com troca obrigatória no primeiro acesso), ativar/desativar/excluir contas, ajustar a cota diária individual de IA e visualizar o consumo diário de IA e total de vagas enviadas por usuário.
*   **G3 — Cota Diária Unificada de IA:** Limitar usuários comuns a 10 requisições de IA por dia (valor padrão configurável por usuário), compartilhadas entre análise de vaga (+ adaptação local de currículo), dossiê de entrevista (se separado) e análise de nova habilidade por IA.
*   **G4 — Onboarding Zerado e Qualidade Mínima:** Garantir que novos usuários iniciem com o Perfil Mestre vazio e precisem preencher dados pessoais/cabeçalho, resumo profissional, ao menos 1 experiência profissional e formação acadêmica antes de liberar análise de vaga e geração de currículo.
*   **G5 — Sincronia Fiel entre Perfil Mestre e Currículo:** Corrigir a renderização em tela e a exportação em PDF para que toda alteração salva no Perfil Mestre reflita imediatamente no currículo visualizado e baixado.
*   **G6 — Transparência e Boas Práticas no Supabase:** Exibir aviso claro de administração da conta pelo supervisor, garantir persistência transacional do perfil, sincronia com `public.profiles`, validação de usuários ativos e índices para consultas de auditoria.

## Non-Goals

*   Implementação de cobrança, planos pagos ou gateway de pagamento.
*   Edição direta do conteúdo do currículo de um usuário comum pelo supervisor dentro da interface do app.
*   Liberação do Radar Diário de Vagas IA ou disparo de e-mails via Outlook para usuários comuns nesta etapa.
*   Redesenho visual completo dos templates de PDF existentes além da correção dos dados dinâmicos, paginação e nome do arquivo.

## Open Questions

*   **OQ1 — Auto-cadastro público (`signUp`) em `Login.tsx`:** O botão/aba de criação de conta pública na tela de login deve ser removido/desativado para que apenas o Supervisor crie contas, ou deve permanecer ativo?
*   **OQ2 — Dossiê de Entrevista na Cota:** O Dossiê de Entrevista permanecerá gerado dentro da chamada única de `analyze-job` (contando 1 requisição junto com a análise da vaga) ou haverá acionamento separado (consumindo 1 requisição adicional)?

## Critical User Journeys (CUJs)

### CUJ 1: Criação de Usuário pelo Supervisor e Primeiro Acesso
*   **Given**: O supervisor está autenticado no Painel de Supervisor.
*   **When**: Cria uma conta informando e-mail, nome e senha temporária, e o amigo convidado realiza o primeiro login com essas credenciais.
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
*   **Then**: O painel exibe o consumo de IA do dia e o total de vagas enviadas de cada usuário; uma conta desativada tem seu acesso bloqueado imediatamente no servidor.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

A arquitetura separa estritamente a **experiência na interface** (ocultação de abas, checklists e indicadores) da **aplicação real de segurança e cotas** (PostgreSQL RLS, RPCs transacionais e Edge Functions autenticadas).

### 1. Fluxo de Autenticação, RBAC e Cota de IA

```mermaid
flowchart TD
    A["Login (Supabase Auth)"] --> B{"profiles.is_active?"}
    B -- "false" --> B1["Bloqueio / SignOut imediato"]
    B -- "true" --> C{"must_change_password?"}
    C -- "true" --> C1["ForcePasswordChangeGate (updateUser + limpa flag)"]
    C -- "false" --> D["Workspace (Home + WorkspaceLayout)"]
    D --> E{"role === 'supervisor'?"}
    E -- "true" --> E1["Todas as abas + Painel Supervisor + Sem limite de IA"]
    E -- "false" --> E2["Oculta Outlook e Radar IA + Exibe saldo IA (X/10)"]
    E2 --> F{"ProfileCompletenessValidator.isReady?"}
    F -- "false" --> F1["Banner de pendencias + Bloqueia Analisar Vaga"]
    F -- "true" --> G["Chama Edge Function (analyze-job / analyze-skill)"]
    G --> H["JWT + is_active + consume_ai_quota() atomico -> Gemini"]
```

### 2. Camada de Banco de Dados & Boas Práticas (Supabase)

*   **Evolução de Papéis (`app_role` e `user_roles`):**
    *   Adicionar `'supervisor'` ao enum `public.app_role` (mantendo `'user'` como padrão para contas comuns).
    *   Criar função auxiliar `public.is_supervisor(uid uuid) returns boolean` (`SECURITY DEFINER`, `STABLE`, `SET search_path = public`) consultando `public.user_roles` para evitar recursão infinita em políticas RLS.
    *   Promover o e-mail do administrador/criador na migração inicial para `'supervisor'`.
*   **Evolução de `public.profiles` e Trigger `handle_new_user()`:**
    *   Remover os valores pessoais fixos de `handle_new_user()`. Passar a gravar apenas `id`, `email` (de `auth.users.email`), `full_name` (de `raw_user_meta_data->>'full_name'`, default `''`), `is_active = true`, `must_change_password = coalesce((raw_user_meta_data->>'must_change_password')::boolean, false)` e `daily_ai_quota = 10`.
    *   Adicionar `created_by uuid references auth.users(id) on delete set null` e constraint `check (daily_ai_quota >= 0)`.
*   **Persistência Atômica do Perfil Mestre (`save_master_profile` RPC):**
    *   Substituir o padrão atual `delete` + `insert` no client por uma RPC PostgreSQL `public.save_master_profile(p_profile jsonb)` executada em transação única:
        1. Valida `auth.uid()` e `is_active = true`.
        2. Atualiza `public.profiles` (`full_name`, `target_role`, `phone`, `city`, `age`, `linkedin_url`, `github_url`, `updated_at`) a partir de `p_profile->'personalInfo'`.
        3. Remove os registros antigos de `public.master_facts` do usuário e insere os novos fatos decompostos (`personal_info`, `experience`, `education`, `certification`, `skill`, `project`). Se qualquer inserção falhar, toda a transação sofre rollback.
*   **Controle Atômico de Cota Diária (`ai_daily_usage` + `consume_ai_quota` RPC):**
    *   Nova tabela `public.ai_daily_usage (user_id uuid, usage_date date, used_count int not null default 0, updated_at timestamptz, primary key (user_id, usage_date))`.
    *   A data de corte usa `timezone('America/Sao_Paulo', now())::date`.
    *   A RPC `public.consume_ai_quota(p_user_id uuid)` verifica se `is_supervisor(p_user_id)` é verdadeiro (retornando permitido sem incrementar, ou registrando apenas para auditoria); para `user`, executa `INSERT ... ON CONFLICT (user_id, usage_date) DO UPDATE SET used_count = ai_daily_usage.used_count + 1 WHERE ai_daily_usage.used_count < v_limit`, garantindo ausência de *race condition* em requisições simultâneas.
*   **Políticas RLS e Índices:**
    *   Restringir `ms_connections`, `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` para permitir acesso apenas quando `public.is_supervisor(auth.uid())` for verdadeiro.
    *   Adicionar política de leitura para `supervisor` em `profiles`, `user_roles`, `ai_daily_usage` e `job_applications` (para métricas do painel).
    *   Criar índices `idx_ai_generations_user_created_at`, `idx_job_applications_user_created_at` e `idx_profiles_is_active`.

### 3. Camada de Servidor (Supabase Edge Functions)

*   **`supervisor-users` (Nova Edge Function):**
    *   Autentica o chamador via JWT e exige `is_supervisor(caller.id) === true`.
    *   Usa `SUPABASE_SERVICE_ROLE_KEY` internamente para operações administrativas no Supabase Auth:
        *   **Criar usuário:** `auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, must_change_password: true } })`, define papel `'user'` e `daily_ai_quota`.
        *   **Listar usuários e métricas:** retorna lista combinando `profiles`, `user_roles`, consumo de hoje em `ai_daily_usage` e contagem de vagas enviadas (`job_applications` com status distinto de rascunho ou total conforme regra).
        *   **Ativar/Desativar:** atualiza `profiles.is_active` e aplica/remove `ban_duration` via `auth.admin.updateUserById`.
        *   **Alterar cota / Resetar senha temporária:** atualiza `daily_ai_quota` ou redefine senha temporária + `must_change_password = true`.
        *   **Excluir usuário:** bloqueia auto-exclusão (`targetId === caller.id`) e executa `auth.admin.deleteUser(targetId)`.
*   **`analyze-job` (Endurecimento):**
    *   Valida JWT (`supabase.auth.getUser(token)`), verifica `profiles.is_active`, chama `consume_ai_quota`, executa o Gemini e registra log em `ai_generations`. Retorna `429` quando a cota diária estiver esgotada.
*   **`analyze-skill` (Nova Edge Function):**
    *   Substitui a chamada direta ao Gemini que hoje ocorre no navegador em `AiSkillAnalysisService.ts`. Valida JWT, `is_active`, consome 1 crédito da mesma cota diária via `consume_ai_quota` e monta o prompt usando os dados reais do perfil do usuário (sem nome fixo).
*   **`daily-ai-jobs-radar` (Endurecimento):**
    *   Exige `is_supervisor(user.id)` logo após validar o JWT, retornando `403 Forbidden` para usuários comuns.

### 4. Camada de Domínio, Correção de Sync e Apresentação (Frontend)

*   **Domínio (`src/domain/`):**
    *   `entities/UserAccess.ts`: tipos `AppRole`, `UserProfileAccess`, `SupervisorUserSummary` e schemas Zod de resposta das Edge Functions.
    *   `rules/ProfileCompletenessValidator.ts`: função pura `validateProfileReadiness(resume: ResumeData)` que verifica: (1) `personalInfo` (`fullName`, `targetRoleOrTags`, `email`, `phone`, `location`), (2) `summary` não vazio, (3) `experiences.length >= 1` com campos essenciais preenchidos e (4) `education.length >= 1`.
*   **Infraestrutura (`src/infrastructure/`):**
    *   `MasterProfileRepository.ts`: remove `MASTER_PROFILE`, retorna `EMPTY_RESUME_DATA` quando não houver fatos e usa `supabase.rpc('save_master_profile', { p_profile })` para salvar.
    *   `SupervisorRepository.ts`: encapsula chamadas à Edge Function `supervisor-users` e leitura de saldo diário.
    *   `AiJobAnalysisService.ts` e `AiSkillAnalysisService.ts`: removem chamadas diretas ao Gemini via `VITE_GEMINI_API_KEY`, delegando exclusivamente às Edge Functions.
*   **Correção do Bug `ProfileEditor` -> `ResumeCanvas` / PDF:**
    *   `ResumeCanvas.tsx`: substituir o bloco fixo `<ContactInfo>` pelas propriedades dinâmicas de `data.personalInfo`, ocultar seções opcionais vazias e ajustar renderização para listas com 1 ou mais itens.
    *   `WorkspaceLayout.tsx`: gerar `fileName` dinâmico a partir de `activeResume.personalInfo.fullName` e aplicar `key` derivada de um hash/versão do currículo no `<PDFDownloadLink>` para garantir regeneração do PDF após qualquer salvamento.
    *   `Home.tsx`: inicializar estado com `EMPTY_RESUME_DATA` e flag `isProfileLoading`; propagar falha de salvamento sem mascarar estado local.
*   **Contexto, Gates e Painel (`src/context/`, `src/presentation/`):**
    *   `AuthContext.tsx`: carregar `role`, `isActive`, `mustChangePassword`, `dailyAiQuota` e `usedToday` (fail-closed para `'user'` sem privilégios elevados em caso de erro).
    *   `ForcePasswordChangeGate.tsx` (`*Stl`): intercepta login quando `mustChangePassword === true`.
    *   `ProfileReadinessBanner.tsx` (`*Stl`): exibe checklist dos 4 itens obrigatórios e bloqueia o acionamento da análise de vaga até o perfil estar completo.
    *   `SupervisorPanel.tsx` (`*Stl`): aba exclusiva do supervisor com KPIs, tabela de usuários (consumo hoje, vagas enviadas, status) e ações administrativas.
    *   **Aviso de Transparência:** Banner/modal informativo em PT-BR visível no login/primeiro acesso e no menu de conta explicando a administração pelo supervisor e a privacidade do conteúdo do currículo.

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

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security & Privacy:**
    *   `SUPABASE_SERVICE_ROLE_KEY` e `GEMINI_API_KEY` restritas exclusivamente às Supabase Edge Functions (nunca em `VITE_*`).
    *   Fail-closed no `AuthContext`: em caso de erro de leitura de papel/perfil, assumir ausência de privilégios elevados.
    *   Transparência clara ao usuário final sobre a administração da conta pelo supervisor e visualização de métricas de uso (consumo diário e vagas enviadas).
*   **Performance & Quota Safety:**
    *   Contagem de cota diária via `INSERT ... ON CONFLICT DO UPDATE ... WHERE used_count < v_limit` para eliminar *race conditions* em cliques simultâneos.
    *   Índices dedicados em `ai_generations(user_id, created_at desc)`, `job_applications(user_id, created_at desc)` e `profiles(is_active)` para manter o Painel do Supervisor responsivo.
*   **Rollout & Backward Compatibility:**
    *   A migração `004_rbac_supervisor_quotas.sql` deve preservar os dados existentes do usuário administrador atual em `master_facts` e promover sua conta para `supervisor`, garantindo zero perda de dados no upgrade.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Target Files to Create/Modify

#### 1. `supabase/migrations/004_rbac_supervisor_quotas.sql` (Create)
*   **Type / Scope**: Migração SQL PostgreSQL / Supabase
*   **Proposed Changes**: Evolui `app_role` para incluir `'supervisor'`; adiciona `email`, `is_active`, `must_change_password`, `daily_ai_quota` e `created_by` em `public.profiles`; cria função `public.is_supervisor(uid uuid)` (`SECURITY DEFINER`, `STABLE`, `SET search_path = public`); remove dados pessoais hardcoded de `handle_new_user()`; cria tabela `public.ai_daily_usage` e RPC atômica `public.consume_ai_quota(p_user_id uuid)`; cria RPC transacional `public.save_master_profile(p_profile jsonb)` sincronizando `master_facts` e `public.profiles`; cria RPC `public.clear_must_change_password()`; restringe políticas RLS de `ms_connections`, `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` ao supervisor; adiciona leitura de métricas para o supervisor; cria índices de performance e promove o e-mail administrador inicial para `'supervisor'`.

#### 2. `supabase/consolidated_schema.sql` (Modify)
*   **Type / Scope**: Schema consolidado de referência
*   **Proposed Changes**: Espelhar integralmente as alterações da migration `004_rbac_supervisor_quotas.sql` (enum, colunas de `profiles`, tabelas, RPCs, trigger `handle_new_user` limpo, políticas RLS e índices) para manter paridade de ambiente limpo.

#### 3. `supabase/functions/supervisor-users/index.ts` (Create)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Endpoint administrativo autenticado por JWT que valida `is_supervisor(caller.id)` e usa `SUPABASE_SERVICE_ROLE_KEY` para: listar usuários com `used_today` (`ai_daily_usage`) e contagem de vagas enviadas (`job_applications`), criar usuário com senha temporária e `must_change_password = true`, atualizar `daily_ai_quota` ou `is_active` (aplicando/removendo banimento no Auth), redefinir senha temporária e excluir usuário (com bloqueio contra auto-exclusão).

#### 4. `supabase/functions/analyze-skill/index.ts` (Create)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Move a análise de novas habilidades com Gemini do navegador para o servidor. Valida JWT, verifica `profiles.is_active`, consome 1 crédito da cota diária via `consume_ai_quota`, monta prompt usando o contexto real do perfil do usuário (sem nome fixo) e grava auditoria em `public.ai_generations`.

#### 5. `supabase/functions/analyze-job/index.ts` (Modify)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Adiciona validação de JWT (`auth.getUser`), checagem de `profiles.is_active`, chamada atômica a `consume_ai_quota` (retornando HTTP `429` se esgotada para `user`, com bypass para `supervisor`) e registro em `public.ai_generations`.

#### 6. `supabase/functions/daily-ai-jobs-radar/index.ts` (Modify)
*   **Type / Scope**: Supabase Edge Function (Deno / TypeScript)
*   **Proposed Changes**: Adiciona verificação explícita de `is_supervisor(user.id)` logo após validar o JWT, retornando HTTP `403` para usuários com papel `user`.

#### 7. `src/shared/types/database.types.ts` (Modify)
*   **Type / Scope**: Tipagem TypeScript do banco
*   **Proposed Changes**: Atualiza tipos de `app_role` (`'user' | 'supervisor'`), novos campos de `profiles`, tabela `ai_daily_usage` e assinaturas das novas RPCs.

#### 8. `src/domain/entities/UserAccess.ts` (Create)
*   **Type / Scope**: Camada de Domínio (Entidades e Schemas Zod)
*   **Proposed Changes**: Define tipos `AppRole`, `UserAccessProfile`, `SupervisorUserItem` e schemas Zod para validar payloads e respostas da Edge Function `supervisor-users` e saldo de cota.

#### 9. `src/domain/rules/ProfileCompletenessValidator.ts` (Create)
*   **Type / Scope**: Camada de Domínio (Regra Pura)
*   **Proposed Changes**: Exporta `EMPTY_RESUME_DATA` (substituindo o uso de `MASTER_PROFILE` como template inicial) e `validateProfileReadiness(resume: ResumeData)` retornando `{ isReady: boolean; missingFields: string[] }` cobrindo: dados pessoais/cabeçalho (`fullName`, `targetRoleOrTags`, `email`, `phone`, `location`), resumo profissional, >= 1 experiência válida e >= 1 formação acadêmica.

#### 10. `src/infrastructure/supabase/MasterProfileRepository.ts` (Modify)
*   **Type / Scope**: Camada de Infraestrutura (Repositório)
*   **Proposed Changes**: Remove import/seed/fallback de `MASTER_PROFILE`; retorna `EMPTY_RESUME_DATA` quando `master_facts` está vazio; propaga erros de leitura em vez de mascarar com dados fictícios; refatora `saveProfile()` para invocar `supabase.rpc('save_master_profile', { p_profile })` em transação única.

#### 11. `src/infrastructure/supabase/SupervisorRepository.ts` (Create)
*   **Type / Scope**: Camada de Infraestrutura (Repositório)
*   **Proposed Changes**: Encapsula chamadas autenticadas à Edge Function `supervisor-users` (`listUsers`, `createUser`, `toggleUserActive`, `updateUserQuota`, `resetUserPassword`, `deleteUser`) e consulta ao saldo diário de IA do usuário logado.

#### 12. `src/infrastructure/ai/AiJobAnalysisService.ts` e `src/infrastructure/ai/AiSkillAnalysisService.ts` (Modify)
*   **Type / Scope**: Camada de Infraestrutura (Serviços de IA)
*   **Proposed Changes**: Remove fallback/chamadas diretas ao Gemini via `VITE_GEMINI_API_KEY` no navegador; `AiSkillAnalysisService` passa a invocar a Edge Function `analyze-skill`; ambos tratam respostas `403` (conta inativa) e `429` (cota diária esgotada) com mensagens claras em PT-BR.

#### 13. `src/context/AuthContext.tsx` (Modify)
*   **Type / Scope**: Contexto Global de Sessão e RBAC
*   **Proposed Changes**: Expõe `role`, `isSupervisor`, `isActive`, `mustChangePassword`, `aiQuota` (`usedToday`, `dailyLimit`, `remaining`) e `refreshAccessProfile()`, aplicando comportamento *fail-closed* (sem privilégios elevados em erro) e bloqueio/signOut quando `isActive === false`.

#### 14. `src/presentation/components/ResumeCanvas.tsx` e `src/presentation/components/WorkspaceLayout.tsx` (Modify)
*   **Type / Scope**: Camada de Apresentação (Visualização, PDF e Navegação)
*   **Proposed Changes**:
    *   `ResumeCanvas.tsx`: remove `<ContactInfo>` hardcoded e renderiza dinamicamente `data.personalInfo` (`location`, `phone`, `email`, `age`, `linkedin`, `github`), tratando seções vazias e listas de 1 ou mais experiências sem cortar conteúdo.
    *   `WorkspaceLayout.tsx`: gera `fileName` dinâmico no `<PDFDownloadLink>` e adiciona `key` reativa baseada no estado atualizado do currículo + template para forçar atualização do PDF; oculta abas `email` e `portals` quando `!isSupervisor`; exibe aba `supervisor` apenas para `isSupervisor`; mostra badge de saldo diário (`IA Hoje: X/10`) para `user` e aviso de transparência administrativa.

#### 15. `src/presentation/components/ForcePasswordChangeGate.tsx`, `ProfileReadinessBanner.tsx` e `SupervisorPanel.tsx` (Create)
*   **Type / Scope**: Camada de Apresentação (`*Stl` + `theme.ts`, zero `.css`)
*   **Proposed Changes**:
    *   `ForcePasswordChangeGate.tsx`: modal/tela bloqueante no primeiro acesso quando `mustChangePassword === true` para definir nova senha e limpar a flag via `clear_must_change_password()`.
    *   `ProfileReadinessBanner.tsx`: checklist interativo dos 4 blocos obrigatórios com atalho para `ProfileEditor`, bloqueando o disparo de análise de vaga enquanto `!isReady`.
    *   `SupervisorPanel.tsx`: painel com KPIs agregados, tabela de usuários (e-mail, nome, status, consumo hoje, vagas enviadas, cota) e modais para criar conta com senha temporária, alterar cota, resetar senha, ativar/desativar e excluir com confirmação.

#### 16. `src/screens/Home.tsx` e `src/screens/Login.tsx` (Modify)
*   **Type / Scope**: Telas Principais
*   **Proposed Changes**:
    *   `Home.tsx`: inicializa `masterResume` e `previewResume` com `EMPTY_RESUME_DATA` (sem `MASTER_PROFILE`), redireciona usuário com perfil vazio para `edit` no primeiro acesso, atualiza saldo de cota após chamadas de IA, bloqueia acesso direto às abas restritas (`email`, `portals`, `supervisor`), integra `ForcePasswordChangeGate` e `SupervisorPanel`, e não mascara erros em `handleSaveProfile`.
    *   `Login.tsx`: exibe aviso transparente sobre acesso gerenciado pelo supervisor e ajusta fluxo de `signUp` conforme decisão da `OQ1`.

#### 17. `.env.example`, `AGENTS.md`, `README.md` e `tests/e2e/rbac-supervisor.spec.ts` (Modify / Create)
*   **Type / Scope**: Governança, Documentação e Testes E2E
*   **Proposed Changes**: Documentar novas Edge Functions, tabelas/RPCs, componentes e rotas em `AGENTS.md` (incluindo histórico) e `README.md`; manter `.env.example` limpo sem `VITE_GEMINI_API_KEY` como requisito ativo para usuários; criar suíte Playwright E2E validando onboarding zerado, reflexo `ProfileEditor -> ResumeCanvas`, gate de perfil mínimo, ocultação de abas para `user`, fluxo de troca de senha e `SupervisorPanel` (com mocks de rede).

### Verification Plan

*   **Compilation/Build**: `npm run build` (`tsc -b && vite build`) sem erros de tipagem ou bundle.
*   **Static Analysis & Linting**: `npm run lint` (`eslint .`) sem novos erros ou warnings críticos; inspeção garantindo zero arquivos `.css` em `src/` e sufixo `Stl` em 100% dos novos styled-components.
*   **Security & Dependencies**: `npm audit` e `npx semgrep scan --config auto` (verificando ausência de `SERVICE_ROLE_KEY` ou chaves privadas em `src/` e `VITE_*`).
*   **E2E/Integration**: `npm run test:e2e` executando `tests/e2e/rotas.spec.ts`, `tests/e2e/radar.spec.ts` e `tests/e2e/rbac-supervisor.spec.ts` em Chromium headless.
*   **Architecture Graph**: `npm run graphify` atualizado após todas as alterações estruturais.

--------------------------------------------------------------------------------

*Drafted with EGM*



