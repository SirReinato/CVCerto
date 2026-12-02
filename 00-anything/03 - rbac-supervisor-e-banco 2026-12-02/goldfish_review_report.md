# Goldfish Annotated Review Report

**Status:** resolved  
**Target:** `00-anything/03 - rbac-supervisor-e-banco 2026-12-02/rbac-supervisor-e-banco.md` (`full file`)

## Prioritized Findings & AI Suggestions

### [Issue B1] [`egm-design` / `egm-implementation-readiness`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L95-L110) (`Camada de Banco de Dados & Boas Práticas`)
*   **Discrepancy Description:** A política existente `profiles_update_own` em `consolidated_schema.sql` permite `UPDATE` direto do cliente em todas as colunas de `public.profiles` (permitindo alterar `is_active`, `must_change_password` e `daily_ai_quota`). Além disso, `ai_daily_usage` não habilita RLS e `user_roles` / `ai_daily_usage` não possuem políticas `SELECT` para o próprio usuário (`auth.uid() = user_id`).
*   **Rationale:** Sem remover `profiles_update_own` e adicionar `SELECT` próprio, usuários comuns podem escalar cota/status via PostgREST e o `AuthContext` receberá vazio ao ler o próprio papel e saldo.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Como todas as edições do usuário passam por `save_master_profile` e `clear_must_change_password`, remover `profiles_update_own` fecha a brecha em 1 linha de SQL sem triggers complexos.
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` e `Detailed Implementation Plan #1, #2`
    *   Change: Adicionar `DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;`, `ALTER TABLE public.ai_daily_usage ENABLE ROW LEVEL SECURITY;` e políticas `user_roles_select_own` / `ai_daily_usage_select_own` (`for select using (auth.uid() = user_id)`).

### [Issue B2] [`egm-design` / `egm-comprehension`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L103-L106) (`consume_ai_quota`)
*   **Discrepancy Description:** `consume_ai_quota(p_user_id)` não revoga `EXECUTE` de `PUBLIC`/`authenticated` (risco de IDOR), permite bypass quando `daily_ai_quota = 0` no primeiro `INSERT` do dia, e deixa em aberto o retorno e comportamento em erro 5xx do Gemini.
*   **Rationale:** Qualquer usuário autenticado poderia drenar a cota de outro UUID ou consumir 1 requisição com cota `0`.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Restringir execução a `service_role`, checar `NOT is_active OR v_limit <= 0` antes do `INSERT ... ON CONFLICT`, definir retorno `(allowed, used_count, daily_limit, remaining)` e adotar semântica de pré-cobrança (sem RPC de estorno).
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` (linha 106) e `Detailed Implementation Plan #1`
    *   Change: Documentar `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`, guard `v_limit <= 0` antes do `INSERT`, retorno estruturado, incremento para supervisor apenas para auditoria (sem bloqueio) e semântica de pré-cobrança.

### [Issue B3] [`egm-design` / `egm-zoom-out`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L91-L94) (`Evolução de Papéis`)
*   **Discrepancy Description:** `consolidated_schema.sql` já define `app_role as enum ('user', 'admin')` com `'admin'` não utilizado. Adicionar `'supervisor'` via `ALTER TYPE ... ADD VALUE` e usá-lo na mesma transação falha no PostgreSQL (`55P04`) e deixa `'admin'` como valor morto.
*   **Rationale:** Reutilizar `'admin'` no banco enquanto a UI exibe "Supervisor" elimina o erro `55P04`, evita migração dividida e mantém `user_roles` limpo.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Decisão mais simples e compatível com o schema existente.
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2`, `Detailed Implementation Plan #1, #2, #7`
    *   Change: Reutilizar `app_role = ('user', 'admin')` no PostgreSQL (`is_supervisor(uid)` verifica `role = 'admin'`, mantendo o rótulo "Supervisor" na UI) e normalizar 1 papel por usuário em `user_roles`.

### [Issue B4] [`egm-zoom-out` / `egm-design`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L38-L41) (`Open Questions OQ1 & OQ2`)
*   **Discrepancy Description:** `OQ1` (se `signUp` público em `Login.tsx` será removido e desativado no Supabase Auth) e `OQ2` (se Dossiê de Entrevista fica dentro de `analyze-job`) permanecem abertas, comprometendo a proteção da cota gratuita do Gemini.
*   **Rationale:** Se o cadastro público continuar ativo na UI ou na API do Supabase Auth, terceiros podem criar contas ilimitadas com 10 requisições/dia cada.
*   ***AI Suggestion:*** `ESCALATE`
*   ***Justification:*** Requer confirmação explícita do autor para fechar `OQ1` (remover `signUp` em `Login.tsx` + desativar *Allow new users to sign up* no Supabase Auth) e `OQ2` (manter Dossiê dentro de `analyze-job` = 1 requisição).
*   ***Proposed Edit:***
    *   Location: `Open Questions` e `Detailed Implementation Plan #5, #16`
    *   Change: Remover seção `Open Questions` (ou movê-las para decisões fechadas): desativar `signUp` público na UI e no Supabase Auth; manter `interviewDossier` integrado à chamada única de `analyze-job`.

### [Issue B5] [`egm-codebase-details` / `egm-zoom-out`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L133) (`personalInfo.location` vs `city`)
*   **Discrepancy Description:** O documento usa `personalInfo.location`, mas `Resume.ts`, `ResumePDFTemplate.tsx`, `AtsTextFormatter.ts` e `public.profiles` usam `city`.
*   **Rationale:** Causará erro de compilação TypeScript (`tsc -b`).
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Correção objetiva verificada no código.
*   ***Proposed Edit:***
    *   Location: Linhas 133, 232 e 253
    *   Change: Substituir `location` por `city` e mapear `p_profile->'personalInfo'->>'city'` para `profiles.city` na RPC `save_master_profile`.

### [Issue B6] [`egm-codebase-details`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L242-L244) (`AiJobAnalysisService.ts`)
*   **Discrepancy Description:** `AiJobAnalysisService.ts` ainda possui `evaluateMockInterviewAnswer()` chamando Gemini direto do browser com `VITE_GEMINI_API_KEY`, e `fallbackLocalAnalysis()` contém dados pessoais hardcoded do Renato.
*   **Rationale:** Mantém bypass de cota/chave no client e risco de vazamento de PII para outros usuários.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Verificado diretamente em `AiJobAnalysisService.ts`.
*   ***Proposed Edit:***
    *   Location: `Technical Plan §3–4` e `Detailed Implementation Plan #5, #12`
    *   Change: Migrar `evaluateMockInterviewAnswer()` para Edge Function protegida por cota (ou avaliação local determinística sem `VITE_GEMINI_API_KEY`) e remover dados pessoais fixos / `fallbackLocalAnalysis()`.

### [Issue B7] [`egm-implementation-readiness` / `egm-codebase-details`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L196-L271) (`Target Files to Create/Modify`)
*   **Discrepancy Description:** Faltam 5 arquivos existentes no plano de implementação: `ResumePDFTemplate.tsx` (título/rodapé hardcoded do Renato + seção `summary` vazia), `ApplicationsKanban.tsx` (`fileName` hardcoded + botão Outlook visível para `user`), `AtsTextFormatter.ts` (`filename` default hardcoded), `JobAnalyzer.tsx` (renderizar `ProfileReadinessBanner`, tratar `403`/`429`, atualizar saldo) e `NewSkillView.tsx` (tratar `403`/`429`, atualizar saldo).
*   **Rationale:** Sem esses 5 arquivos, G1, G3, G4 e G5 ficam incompletos.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Todos os 5 arquivos possuem acoplamentos diretos verificados no código.
*   ***Proposed Edit:***
    *   Location: `Detailed Implementation Plan`
    *   Change: Adicionar os 5 arquivos à lista `Target Files to Create/Modify` com suas alterações específicas.

### [Issue B8] [`egm-codebase-details`] - Severity: Blocker
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L269-L271) (`Target Files #17`)
*   **Discrepancy Description:** `tests/e2e/radar.spec.ts` mocka sessão sem `profiles` / `user_roles` e com `master_facts` vazio, clicando direto em `Portais de Vagas`. Com RBAC fail-closed e redirect de perfil vazio, os 5 testes do Radar quebrarão.
*   **Rationale:** `npm run test:e2e` falhará se `radar.spec.ts` não for atualizado.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Manter a suíte E2E existente verde é requisito do Verification Plan.
*   ***Proposed Edit:***
    *   Location: `Detailed Implementation Plan #17`
    *   Change: Incluir `tests/e2e/radar.spec.ts` (Modify) para mockar `profiles` (`is_active: true`, `must_change_password: false`) e `user_roles` (`role: 'admin'`).

### [Issue M1] [`egm-design` / `egm-zoom-out`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L119) (`Desativação imediata`)
*   **Discrepancy Description:** `ban_duration` não invalida JWT já emitido até expirar (1h).
*   **Rationale:** Usuário desativado pode continuar usando sessões abertas.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Justification:*** Chamar `auth.admin.signOut(targetId, 'global')` junto com `ban_duration` + `is_active = false` resolve sem alterar todas as 17 tabelas RLS.
*   ***Proposed Edit:***
    *   Location: `Technical Plan §3` e `Detailed Implementation Plan #3`
    *   Change: Especificar `auth.admin.signOut(targetId, 'global')` na desativação em `supervisor-users`.

### [Issue M2] [`egm-design`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L108) (`RLS restrita ao supervisor`)
*   **Discrepancy Description:** Políticas de `ms_connections`, `email_logs`, `daily_job_radar_runs` e `daily_job_radar_items` precisam preservar `auth.uid() = user_id AND public.is_supervisor(auth.uid())`.
*   **Rationale:** Evita que um futuro segundo supervisor acesse tokens OAuth ou logs de outro supervisor.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` (linha 108)
    *   Change: Exigir `auth.uid() = user_id AND public.is_supervisor(auth.uid())` nessas 4 tabelas.

### [Issue M3] [`egm-design` / `egm-zoom-out`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L98-L102) (`save_master_profile`)
*   **Discrepancy Description:** Manter `languages`, `summary` e `additionalInfo` dentro de `type = 'personal_info'` (simétrico ao `getOrCreateProfile()`), coalescer `profiles.full_name` para `''` (`NOT NULL`) e tratar arrays vazios.
*   **Rationale:** Evita perda de `languages` ou erro de `NOT NULL` em rascunhos parciais.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` (linhas 98–102) e `Detailed Implementation Plan #1`
    *   Change: Documentar armazenamento de `languages`/`summary`/`additionalInfo` em `personal_info` e `coalesce(..., '')` em `profiles.full_name`.

### [Issue M4] [`egm-structural` / `egm-zoom-out`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L89-L110) (`clear_must_change_password`)
*   **Discrepancy Description:** `clear_must_change_password()` aparece no Plano de Implementação, mas falta no Technical Plan §2, junto à justificativa do fluxo de senha temporária vs SMTP gratuito do Supabase (2 e-mails/hora).
*   **Rationale:** Deixa clara a arquitetura e o motivo de não usar `inviteUserByEmail`.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` e `Alternatives Considered`
    *   Change: Documentar `public.clear_must_change_password()` (`SECURITY DEFINER`, `auth.uid()`, `is_active = true`) e registrar o limite do SMTP gratuito como justificativa para senha temporária.

### [Issue M5] [`egm-zoom-out`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L133) (`Resume.ts` vs `ProfileCompletenessValidator.ts`)
*   **Discrepancy Description:** `Resume.ts` já valida `ResumeDataSchema` com Zod. Criar `ProfileCompletenessValidator.ts` separado duplica regras.
*   **Rationale:** Reutilizar `Resume.ts` com `EMPTY_RESUME_DATA` e `ReadyResumeSchema` elimina um arquivo redundante.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §4` e `Detailed Implementation Plan #9`
    *   Change: Estender `src/domain/entities/Resume.ts` com `EMPTY_RESUME_DATA` e `ReadyResumeSchema` (`.min(1)` em `experiences` e `education`), removendo a criação de `ProfileCompletenessValidator.ts`.

### [Issue M6] [`egm-zoom-out` / `egm-implementation-readiness`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L112-L127) (`Edge Functions`)
*   **Discrepancy Description:** Falta módulo compartilhado `supabase/functions/_shared/auth.ts`, contrato `POST { action }` em `supervisor-users`, definição exata de `"vagas enviadas"` (`status NOT IN ('rascunho', 'curriculo_gerado')`), setup de `@supabase/supabase-js` em `analyze-job` e leitura de `error.context.status` (`FunctionsHttpError`) no frontend.
*   **Rationale:** Evita duplicação de segurança em 4 Edge Functions e ambiguidade de contrato.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §3` e `Detailed Implementation Plan #3–#6, #11–#12`
    *   Change: Adicionar `supabase/functions/_shared/auth.ts`, definir `{ action }` em `supervisor-users`, fixar `"vagas enviadas"` e especificar `FunctionsHttpError` (`error.context.status`).

### [Issue M7] [`egm-zoom-out`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L96-L110) (`YAGNI DB & UI`)
*   **Discrepancy Description:** `profiles.created_by`, duplicação de `profiles.email` (já presente em `auth.users`), índices prematuros (`idx_profiles_is_active`, `idx_ai_generations_user_created_at`, `idx_job_applications_user_created_at`) e excesso de modais/KPIs no `SupervisorPanel.tsx` adicionam complexidade sem necessidade.
*   **Rationale:** Simplifica o schema e a UI mantendo 100% dos requisitos.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2, §4` e `Detailed Implementation Plan #1, #15`
    *   Change: Remover `created_by`, `profiles.email` (ler de `auth.admin.listUsers()`), os 3 índices especulativos (reusando `idx_applications_user_status`), e enxugar `SupervisorPanel.tsx` para tabela única + ações inline + 1 formulário de criação.

### [Issue M8] [`egm-codebase-details`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L246-L267) (`ResumeCanvas`, `Home`, `AuthContext`)
*   **Discrepancy Description:** `ResumeCanvas.tsx` tem rodapé `moderno` hardcoded (L648/L830); `Home.tsx` tem `"Currículo Base Oficial (N2/N3)"` e `handleSaveNewSkill` mascarando erros; `AuthContext` libera `loading = false` antes de carregar papel/status, causando flash em `ProtectedRoute.tsx`.
*   **Rationale:** Impede vazamento de strings antigas e race condition no carregamento da sessão.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Detailed Implementation Plan #13, #14, #16`
    *   Change: Tornar rodapé `moderno` e título de `Home.tsx` dinâmicos, propagar erro em `handleSaveNewSkill` e aguardar `accessLoading` antes de liberar `ProtectedRoute`.

### [Issue M9] [`egm-comprehension` / `egm-design`] - Severity: Major
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L94) (`Promoção inicial do Supervisor`)
*   **Discrepancy Description:** Falta definir como o supervisor inicial é promovido de forma idempotente sem commitar e-mail pessoal (PII) na migration versionada.
*   **Rationale:** Evita PII no Git e falhas em bancos locais/staging limpos.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2` e `Detailed Implementation Plan #1`
    *   Change: Documentar comando SQL idempotente pós-migração (`INSERT INTO public.user_roles ... ON CONFLICT DO NOTHING`) ou seed fora da migration versionada.

### [Issue N1] [`egm-style`] - Severity: Nit
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L47) (`Nomenclatura`)
*   **Discrepancy Description:** Divergência entre `UserProfileAccess`/`SupervisorUserSummary` e `UserAccessProfile`/`SupervisorUserItem`, `AppRole` e uso informal de `"amigo convidado"`.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §4`, `Detailed Implementation Plan #7, #8` e `CUJ 1`
    *   Change: Padronizar `UserAccessProfile`, `SupervisorUserItem`, `AppRole = 'user' | 'admin'` e `"usuário convidado"`.

### [Issue N2] [`egm-style` / `egm-structural` / `egm-codebase-details`] - Severity: Nit
*   **Affected Scope:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L108) (`UX, mapeamento de abas, *Stl, .env.example`)
*   **Discrepancy Description:** Mapear explicitamente as abas (`portals` = Radar Diário IA, `email` = Disparo Outlook) e `ms_connections`, definir UX do Aviso de Transparência, reforçar `*Stl` em arquivos legados tocados e deduplicar `.env.example` removendo `VITE_GEMINI_API_KEY`.
*   ***AI Suggestion:*** `PROPOSE FIX`
*   ***Proposed Edit:***
    *   Location: `Technical Plan §2, §4` e `Detailed Implementation Plan #14, #16, #17`
    *   Change: Aplicar os ajustes de clareza, `*Stl` e limpeza do `.env.example`.
