# Stage 8 — Intermediate Zoom Out Review (`rbac-supervisor-e-banco.md`)

Avaliação de simplicidade, YAGNI e coesão arquitetural considerando o documento completo ([rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L1-L283)), o schema atual ([consolidated_schema.sql](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L1-L502)) e os achados das Etapas 5, 6 e 7.

---

## Findings

### 1. [Blocker] Evitar `ALTER TYPE app_role ADD VALUE 'supervisor'` — Reutilizar `'admin'` já existente
* **Severity:** Blocker
* **Affected Scope:** Technical Plan §2 (linhas 91–94) e Target Files §1–§2 (linhas 198–204)
* **Simplicity Rationale:** O enum `public.app_role` em [consolidated_schema.sql](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L12) já define `('user', 'admin')`. Tentar corrigir o Blocker #3 do Critic (erro PostgreSQL `55P04` ao usar novo valor de enum na mesma transação) dividindo migrações em dois arquivos (`004a` + `004b`) introduz complexidade operacional desnecessária apenas para deixar `'admin'` como valor morto. **Solução mais simples:** reutilizar `'admin'` no banco (`is_supervisor(uid)` verifica `role = 'admin'`), mantendo o rótulo "Supervisor" apenas na UI em PT-BR. Elimina o Blocker #3 com zero `ALTER TYPE` e zero migração dividida.

### 2. [Blocker] Eliminar auto-escalação em `public.profiles` removendo `profiles_update_own` (sem triggers nem ACL por coluna)
* **Severity:** Blocker
* **Affected Scope:** Technical Plan §2 (linhas 95–102, 107–110) e Target Files §1 (linhas 198–200)
* **Simplicity Rationale:** O Blocker #1 do Critic aponta que `profiles_update_own` permite ao usuário alterar `is_active`, `daily_ai_quota` e `must_change_password`. Corrigir isso com triggers `BEFORE UPDATE`, subqueries em `WITH CHECK` ou `GRANT UPDATE(col1, ...)` adiciona fragilidade e complexidade. Como o próprio design já move a atualização dos dados pessoais para a RPC `save_master_profile` (`SECURITY DEFINER`) e as ações administrativas para `supervisor-users` (`service_role`), o cliente **não precisa de política `UPDATE` direta em `public.profiles`**. Basta fazer `DROP POLICY "profiles_update_own" ON public.profiles`. Isso resolve o Blocker #1 em 1 linha de SQL.

### 3. [Blocker] Fechar `OQ1` (auto-cadastro público) para não invalidar a cota de IA
* **Severity:** Blocker
* **Affected Scope:** Open Questions (linha 40) e Target Files §16 (linha 267)
* **Simplicity Rationale:** Deixar `signUp` público aberto contradiz frontalmente **G2** e **G3** (qualquer pessoa cria contas ilimitadas e recebe 10 chamadas Gemini/dia por conta). Remover o fluxo público de `signUp` em `Login.tsx` e desativar *Allow new users to sign up* no painel do Supabase Auth (o que ainda permite `auth.admin.createUser` via `service_role`) resolve o risco sem código adicional de rate-limit ou aprovação de cadastro.

### 4. [Major] Evitar sobre-engenharia na correção de `consume_ai_quota` (sem RPC de estorno / sem checagem redundante de sessão)
* **Severity:** Major
* **Affected Scope:** Technical Plan §2 (linhas 103–106) e Target Files §1, §4, §5 (linhas 200, 210–216)
* **Simplicity Rationale:** Para resolver o Blocker #2 do Critic (IDOR por `EXECUTE` para `PUBLIC` + bypass quando `daily_ai_quota = 0`) e a ambiguidade da Etapa 6:
  1. `REVOKE ALL ON FUNCTION public.consume_ai_quota(uuid) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;` — como apenas Edge Functions chamam a RPC, o IDOR desaparece em 2 linhas sem lógica extra de auth dentro da função.
  2. Validar `IF v_limit <= 0 THEN RETURN ... (allowed := false); END IF;` antes do `INSERT ... ON CONFLICT`.
  3. **YAGNI — Não criar `refund_ai_quota`:** Estorno distribuído em caso de erro 5xx do Gemini adiciona complexidade desproporcional para um app de cota gratuita entre amigos. Documentar explicitamente a semântica de débito prévio (pre-charge) é suficiente.

### 5. [Major] Evitar sobre-engenharia no bloqueio imediato de usuários desativados (JWT expiry gap)
* **Severity:** Major
* **Affected Scope:** Technical Plan §3 (linha 119) e NFRs (linhas 182–185)
* **Simplicity Rationale:** A Etapa 6 apontou a janela entre desativar um usuário e a expiração do JWT. Implementar uma tabela de revogação de JWT ou injetar verificação `is_active` nas políticas RLS de todas as 17 tabelas seria superdimensionado. **Solução simples:** na ação de desativar em `supervisor-users`, executar `profiles.is_active = false` + `ban_duration` + `auth.admin.signOut(targetId, 'global')`. Como todas as Edge Functions de IA e `save_master_profile` já checam `profiles.is_active`, a revogação fica coberta sem alterar 17 tabelas.

### 6. [Major] Não decompor `language` em linhas separadas de `master_facts` e padronizar `city`
* **Severity:** Major
* **Affected Scope:** Technical Plan §2 (linhas 101–102), §4 (linha 133) e Target Files §9, §14 (linhas 232, 253)
* **Simplicity Rationale:** Em [MasterProfileRepository.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/infrastructure/supabase/MasterProfileRepository.ts#L64-L69) e [L123-L133](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/infrastructure/supabase/MasterProfileRepository.ts#L123-L133), `languages`, `summary` e `additionalInfo` já são persistidos dentro do registro único `type = 'personal_info'`. Criar uma nova decomposição para `type = 'language'` na RPC `save_master_profile` quebraria a simetria com `getOrCreateProfile()` sem ganho algum. Além disso, [Resume.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/entities/Resume.ts#L43) e `public.profiles` já usam `city` — corrigir as duas menções a `location` no documento para `city`.

### 7. [Major] Reutilizar `ResumeDataSchema` em vez de criar `ProfileCompletenessValidator.ts` duplicado
* **Severity:** Major
* **Affected Scope:** Technical Plan §4 (linha 133) e Target Files §9 (linhas 230–232)
* **Simplicity Rationale:** [Resume.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/entities/Resume.ts#L39-L58) já valida `personalInfo` (`fullName`, `targetRoleOrTags`, `city`, `phone`, `email`), `summary`, `experiences` e `education` via Zod. Criar um novo módulo de regras replicando validações manuais duplica a fonte da verdade. Exportar `EMPTY_RESUME_DATA` e um `ReadyResumeSchema` (estendendo `ResumeDataSchema` com `.min(1)` em `experiences` e `education`) diretamente em `src/domain/entities/Resume.ts` elimina um arquivo inteiro e garante consistência.

### 8. [Major] Extrair `supabase/functions/_shared/auth.ts` para evitar duplicação em 4 Edge Functions
* **Severity:** Major
* **Affected Scope:** Technical Plan §3 (linhas 112–127) e Target Files §3–§6 (linhas 206–220)
* **Simplicity Rationale:** As 4 Edge Functions (`supervisor-users`, `analyze-skill`, `analyze-job`, `daily-ai-jobs-radar`) repetem CORS, extração de JWT, `auth.getUser`, checagem de `profiles.is_active` e verificação de supervisor/cota. Um único utilitário enxuto `supabase/functions/_shared/auth.ts` (~40 linhas) evita divergência de segurança entre funções sem criar abstrações excessivas.

### 9. [Major] Remover colunas, índices e componentes de UI especulativos (YAGNI)
* **Severity:** Major
* **Affected Scope:** Technical Plan §2 (linhas 96–97, 110), NFRs (linha 188) e Target Files §1, §15 (linhas 200, 261)
* **Simplicity Rationale:**
  * **`profiles.created_by`**: Desnecessário — existe apenas 1 supervisor.
  * **`profiles.email`**: Duplica `auth.users.email` (risco de dessincronia). A Edge Function `supervisor-users` já usa `service_role` e pode ler o e-mail de `auth.admin.listUsers()`.
  * **Índices prematuros**: `idx_profiles_is_active` (booleano de baixa cardinalidade em dezenas de linhas), `idx_job_applications_user_created_at` (a tabela já tem `idx_applications_user_status` e `idx_applications_user_applied` em [consolidated_schema.sql](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L172-L173)) e `idx_ai_generations_user_created_at` (não consultado pelo painel, que lê `ai_daily_usage` pela PK).
  * **`SupervisorPanel.tsx`**: Evitar KPIs elaborados e múltiplos modais separados. Uma tabela única limpa + 1 formulário/modal de criação de usuário + ações inline (editar cota, alternar ativo, resetar senha, excluir com `confirm`/popover) entrega 100% de **G2** com metade do código de UI.
  * **Fluxo de senha temporária (`ForcePasswordChangeGate` + `clear_must_change_password`):** Se o envio de e-mail nativo do Supabase Auth (`inviteUserByEmail`) não for viável devido ao limite de 2 e-mails/hora do SMTP gratuito do Supabase, manter `must_change_password` em `public.profiles` + RPC `clear_must_change_password()` (`SECURITY DEFINER`, `auth.uid()`) é aceitável e simples — mas vale registrar essa justificativa para não parecer reinvenção de roda.

### 10. [Nit] `ResumePDFTemplate.tsx` faltante nos Target Files e regra de "vagas enviadas"
* **Severity:** Nit
* **Affected Scope:** Target Files §14 (linhas 250–254) e Technical Plan §3 (linha 118)
* **Simplicity Rationale:** Incluir `src/presentation/templates/ResumePDFTemplate.tsx` nos Target Files se houver correção de paginação/dados dinâmicos no PDF (conforme G5/Non-Goals). E fixar a definição de "vagas enviadas" em 1 linha (`status NOT IN ('rascunho', 'curriculo_gerado')`) usando o índice já existente `idx_applications_user_status`.

---

## Síntese: Arquitetura Mais Simples e Coesa (Zero Bloat)

| Área | Decisão Simples que Resolve Todos os Blockers |
| --- | --- |
| **RBAC / Enum** | Reutilizar `'admin'` já existente em `app_role` (zero `ALTER TYPE`, zero `55P04`). `is_supervisor(uid)` checa `role = 'admin'`. |
| **RLS (Correções Mínimas)** | (1) `DROP POLICY "profiles_update_own"` (fecha auto-escalação sem triggers); (2) adicionar `user_roles_select_own` (`auth.uid() = user_id`); (3) habilitar RLS em `ai_daily_usage` (`SELECT` próprio + supervisor, zero escrita client-side); (4) tabelas restritas (`ms_connections`, `email_logs`, `daily_job_radar_*`) exigem `auth.uid() = user_id AND is_supervisor(auth.uid())`. |
| **Cota Atômica** | `consume_ai_quota(p_user_id)` com `REVOKE ... FROM PUBLIC, anon, authenticated` + `GRANT ... TO service_role`, guard `v_limit <= 0` antes do `INSERT ... ON CONFLICT`, sem RPC de refund. |
| **Perfil Atômico** | `save_master_profile(p_profile jsonb)` mantém exatamente a estrutura atual de `master_facts` (`languages`/`summary`/`additionalInfo` dentro de `personal_info`), sincroniza `public.profiles` usando `city`, e valida `is_active = true`. |
| **Desativação & SignUp** | Remover `signUp` público (`OQ1`). Desativar usuário chama `is_active = false` + `ban_duration` + `auth.admin.signOut(id, 'global')`. |
| **Edge Functions** | 1 helper compartilhado `supabase/functions/_shared/auth.ts` usado por `supervisor-users`, `analyze-job`, `analyze-skill` e `daily-ai-jobs-radar`. |
| **Frontend / Domínio** | Estender `Resume.ts` com `EMPTY_RESUME_DATA` e `ReadyResumeSchema` (sem arquivo duplicado); `SupervisorPanel.tsx` enxuto (tabela + ações inline); manter `must_change_password` + `clear_must_change_password()` apenas se SMTP gratuito inviabilizar `inviteUserByEmail`. |
