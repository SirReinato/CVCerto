# Goldfish Review Report — Stage 7 (Critic Review)

**Target:** `c:\Users\renato.lima\Documents\00 - Server\geradorCurriculo\CVCerto\00-anything\03 - rbac-supervisor-e-banco 2026-12-02\rbac-supervisor-e-banco.md` (`Lines 1-193`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-design` | completed |
| `egm-structural` | completed |
| `egm-style` | completed |

**Severity Breakdown:** 3 🔴 Blockers | 7 🟡 Majors | 4 🟢 Nits

---

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. Direct `UPDATE` on `public.profiles` Allows Client-Side Quota, Active-Status, and Password-Gate Bypass - Severity: Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 95-110` (`Camada de Banco de Dados & Boas Práticas (Supabase)`)
* **Discrepancy Description**: In `supabase/consolidated_schema.sql` (lines 416-417), the existing policy `profiles_update_own` allows any authenticated user to `UPDATE` all columns of their own `public.profiles` row (`using (auth.uid() = id) with check (auth.uid() = id)`). By adding `is_active`, `must_change_password`, `daily_ai_quota`, `created_by`, and `email` directly to `public.profiles` without revoking or restricting direct `UPDATE` on those columns, any `user` can bypass the 10/day AI quota, clear `must_change_password`, or set `is_active = true` directly via the Supabase PostgREST API.
* **Rationale & Recommendation**: Either (a) drop `profiles_update_own` and force all user profile updates through `SECURITY DEFINER` RPCs (`save_master_profile` and `clear_must_change_password`), or (b) add a `BEFORE UPDATE` trigger / column-level `REVOKE UPDATE (is_active, must_change_password, daily_ai_quota, created_by, email) ON public.profiles FROM authenticated` so non-supervisors can never mutate governance columns.

### 2. `consume_ai_quota` Has Authorization Exposure (`p_user_id` IDOR) and a `daily_ai_quota = 0` Bypass Bug - Severity: Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 97, 103-106` (`Camada de Banco de Dados & Boas Práticas (Supabase)`)
* **Discrepancy Description**:
  1. **Privilege / IDOR risk**: PostgreSQL grants `EXECUTE` on new functions to `PUBLIC` by default. If `public.consume_ai_quota(p_user_id uuid)` is `SECURITY DEFINER` and callable by `authenticated`, any user can invoke it with another user's UUID to exhaust their daily quota (griefing/DoS).
  2. **`daily_ai_quota = 0` bypass**: Line 97 explicitly permits `daily_ai_quota >= 0`. However, on the first call of the day, no row exists in `ai_daily_usage`, so `INSERT ... ON CONFLICT DO UPDATE ... WHERE used_count < v_limit` takes the `INSERT` path and succeeds with `used_count = 1`, bypassing a `0` quota.
  3. **Undefined upstream failure behavior**: The spec does not state whether a failed Gemini call (5xx/timeout) after `consume_ai_quota` consumes or refunds the credit.
* **Rationale & Recommendation**: Explicitly `REVOKE ALL ON FUNCTION public.consume_ai_quota(uuid) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;` (since only Edge Functions should call it). Inside the RPC, lock/read `profiles` (`is_active`, `daily_ai_quota`), reject immediately if `NOT is_active` or `daily_ai_quota <= 0` *before* the `INSERT`, and explicitly state the return contract (`{ allowed, used_today, daily_limit }`) and whether upstream Gemini errors are refunded or non-refundable.

### 3. PostgreSQL `ALTER TYPE app_role ADD VALUE 'supervisor'` Transaction Failure & Multi-Role `user_roles` Ambiguity - Severity: Blocker
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 91-94, 190` (`Camada de Banco de Dados`, `Non-Functional Requirements`)
* **Discrepancy Description**:
  1. **Migration transaction crash (`55P04`)**: In PostgreSQL, a newly added enum value (`ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'supervisor'`) cannot be referenced in DML (`INSERT`/`UPDATE`) within the same transaction. Running both the `ALTER TYPE` and the initial supervisor promotion inside a single Supabase migration (`004_rbac_supervisor_quotas.sql`) will fail with `ERROR: 55P04: unsafe use of new value "supervisor" of enum type app_role`.
  2. **Multi-role `user_roles` PK & existing `'admin'` value**: `consolidated_schema.sql` (lines 12, 66-70) already defines `app_role as enum ('user', 'admin')` and `user_roles` with `primary key (user_id, role)`. Promoting a user by inserting `'supervisor'` leaves their `'user'` row intact, causing single-row queries in `AuthContext` or `SupervisorPanel` to return multiple rows unless precedence or 1-role-per-user cleanup is defined. The spec also does not clarify the status of the existing `'admin'` enum value.
* **Rationale & Recommendation**: Split the enum addition into its own migration (e.g., `004_add_supervisor_role_enum.sql`) before the DML/promotion migration (`005_rbac_supervisor_quotas.sql`), or clarify whether `'admin'` is deprecated/retained. Define single-role normalization (deleting `'user'` when promoting to `'supervisor'`) or explicit precedence (`supervisor > user`) in both SQL helpers and `AuthContext`.

---

### 4. Missing RLS Enablement and Self-Read Policies for `ai_daily_usage` and `user_roles` - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-design`
* **Affected Scope:** `Lines 103-110, 136, 143` (`Camada de Banco de Dados`, `Frontend`)
* **Discrepancy Description**: Section 2 creates `public.ai_daily_usage` without specifying `ALTER TABLE public.ai_daily_usage ENABLE ROW LEVEL SECURITY`, which would leave the table readable/writable by all authenticated users via PostgREST. Additionally, `user_roles` currently has RLS enabled with **zero** policies in `consolidated_schema.sql`, and Section 2 only mentions adding read policies for `supervisor` — omitting `SELECT` policies for `user` (`auth.uid() = user_id`) on both `user_roles` and `ai_daily_usage`, which `AuthContext` (line 143) and `SupervisorRepository` (line 136) need to load the user's own role and `IA Hoje: X/10` badge.
* **Rationale & Recommendation**: Explicitly require `ENABLE ROW LEVEL SECURITY` on `public.ai_daily_usage` and add `user_roles_select_own` and `ai_daily_usage_select_own` (`for select using (auth.uid() = user_id)`) with no client-side `INSERT`/`UPDATE`/`DELETE` policies.

### 5. Deactivated Users (`is_active = false`) Retain PostgREST Access Until JWT Expiry - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 63, 107-110, 119` (`CUJ 4`, `Camada de Banco de Dados`, `Camada de Servidor`)
* **Discrepancy Description**: CUJ 4 requires that *"uma conta desativada tem seu acesso bloqueado imediatamente no servidor."* Applying `ban_duration` via `auth.admin.updateUserById` blocks new logins and token refreshes, but an already-issued Supabase JWT remains valid until expiration (default 1 hour). Because existing RLS policies on `master_facts`, `jobs`, `job_applications`, `resume_versions`, `companies`, `recruiter_contacts`, `resumes`, and `storage.objects` only check `auth.uid() = user_id`, a deactivated user with an active JWT can continue reading/writing CRM data until the JWT expires.
* **Rationale & Recommendation**: Call `auth.admin.signOut(targetId)` alongside `ban_duration` on deactivation, and add a `STABLE SECURITY DEFINER` helper `public.is_active_user(auth.uid())` to core RLS policies (or explicitly document the JWT expiry window as an accepted tradeoff in NFRs).

### 6. Supervisor-Only RLS Policies Must Preserve Tenant Ownership (`auth.uid() = user_id`) - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Line 108` (`Camada de Banco de Dados`)
* **Discrepancy Description**: Line 108 proposes restricting `ms_connections`, `email_logs`, `daily_job_radar_runs`, and `daily_job_radar_items` to allow access *"apenas quando `public.is_supervisor(auth.uid())` for verdadeiro."* Note also that `ms_connections` currently has no RLS policies at all in `consolidated_schema.sql`. If the policy checks only `is_supervisor(auth.uid())` without `auth.uid() = user_id`, any future second supervisor could read or overwrite another supervisor's encrypted Outlook OAuth refresh tokens (`ms_connections`) and email logs.
* **Rationale & Recommendation**: Specify `auth.uid() = user_id AND public.is_supervisor(auth.uid())` on `ms_connections`, `email_logs`, `daily_job_radar_runs`, and `daily_job_radar_items`.

### 7. `save_master_profile` RPC Omits `language` Fact Type, `summary` Persistence, and `profiles.full_name NOT NULL` Guard - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 98-102, 133` (`Camada de Banco de Dados`, `Camada de Domínio`)
* **Discrepancy Description**:
  1. `consolidated_schema.sql` (lines 39-47) defines 7 `fact_type` values, including `'language'`, but line 102 only lists 6 (`personal_info`, `experience`, `education`, `certification`, `skill`, `project`), which would silently drop `'language'` facts on save.
  2. `summary` is required by G4 and `ProfileCompletenessValidator` (line 133), but line 102 does not clarify where `summary` is persisted inside `master_facts` (e.g., inside `personal_info` JSONB).
  3. `public.profiles.full_name` is `NOT NULL` (`consolidated_schema.sql:54`). If a user saves a partial draft with an empty/null `fullName`, the `UPDATE` in `save_master_profile` will fail unless coalesced (`coalesce(..., '')`).
  4. Clarify that `save_master_profile` does **not** overwrite `public.profiles.email` (which mirrors `auth.users.email` for supervisor identification), keeping resume contact email inside `personal_info` JSONB.
* **Rationale & Recommendation**: Include `'language'` (or explicitly document its exclusion), specify `summary` storage, coalesce `full_name` to `''`, and note the separation between `profiles.email` and `personalInfo.email`.

### 8. Missing Server-Side Mechanism for Clearing `must_change_password` in Technical Plan - Severity: Major
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `Lines 78, 89-110, 144` (`Fluxo`, `Camada de Banco de Dados`, `Apresentação`)
* **Discrepancy Description**: The Mermaid diagram (line 78) and Frontend section (line 144) reference `ForcePasswordChangeGate` clearing `must_change_password`, but Technical Plan Section 2 (lines 89-110) omits the database/RPC mechanism (`clear_must_change_password()`) that performs this update. Once direct client `UPDATE` on `profiles.must_change_password` is blocked (Blocker #1), a dedicated `SECURITY DEFINER` RPC is required.
* **Rationale & Recommendation**: Add `public.clear_must_change_password()` to Section 2, specifying that it verifies `auth.uid()` and `is_active = true` and sets `must_change_password = false`, and document the safe sequence (`auth.updateUser({ password })` -> `clear_must_change_password()`).

### 9. Ambiguous Definitions for "Vagas Enviadas" Metric and Supervisor Quota Accounting - Severity: Major
* **Reviewer Lens:** `egm-structural`, `egm-design`
* **Affected Scope:** `Lines 106, 118` (`Camada de Banco de Dados`, `Camada de Servidor`)
* **Discrepancy Description**:
  1. Line 118 defines "vagas enviadas" ambiguously as *"(`job_applications` com status distinto de rascunho ou total conforme regra)"*. In `consolidated_schema.sql` (lines 22-34), `application_status` also includes `'curriculo_gerado'`, which represents a generated resume not yet sent.
  2. Line 106 leaves supervisor accounting undecided: *"(retornando permitido sem incrementar, ou registrando apenas para auditoria)"*. If not incremented, the supervisor's own `used_today` in the Supervisor Panel will always display `0`.
* **Rationale & Recommendation**: Decide both explicitly: (a) define "vagas enviadas" concretely (e.g., `status NOT IN ('rascunho', 'curriculo_gerado')` or `applied_at IS NOT NULL`) and (b) increment `ai_daily_usage` for supervisors for auditing/visibility while bypassing the `< v_limit` block.

### 10. Open Questions (OQ1 & OQ2) Carry Unaddressed Server-Side Security & Contract Implications - Severity: Major
* **Reviewer Lens:** `egm-design`
* **Affected Scope:** `Lines 38-41` (`Open Questions`)
* **Discrepancy Description**: OQ1 frames public `signUp` solely as a UI toggle in `Login.tsx`. However, even if the `signUp` button is removed from `Login.tsx`, Supabase Auth still accepts public signup requests via its HTTP API unless "Disable signups" is enabled in Supabase Auth settings — allowing uninvited users to self-register and consume 10 Gemini requests/day each. OQ2 also directly impacts Edge Function design and G3 quota accounting.
* **Rationale & Recommendation**: Expand OQ1 to note that disabling public self-registration requires disabling signups in Supabase Auth configuration (not only hiding the button in `Login.tsx`), and resolve both OQ1 and OQ2 before implementation begins.

---

### 11. Avoid Hardcoding Personal Email PII in Migration `004` / Document Safe Promotion Strategy - Severity: Nit
* **Reviewer Lens:** `egm-style`, `egm-design`
* **Affected Scope:** `Lines 94, 190` (`Camada de Banco de Dados`, `Non-Functional Requirements`)
* **Discrepancy Description**: Line 94 proposes promoting the creator's email inside the initial migration, without clarifying how to avoid committing personal email PII into versioned SQL or how the migration behaves on a fresh staging/local database where that user does not exist yet.
* **Rationale & Recommendation**: Specify that the promotion query must be idempotent (`INSERT ... SELECT ... WHERE ... ON CONFLICT DO NOTHING`) and consider documenting whether it runs via a post-migration SQL step / env-injected seed rather than hardcoding PII in the repository.

### 12. Terminology & Naming Consistency (`amigo convidado`, Type Names, `snake_case` vs `camelCase`) - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Lines 47, 75-77, 132, 143`
* **Discrepancy Description**: Line 47 uses informal phrasing (*"amigo convidado"*) instead of *"usuário convidado"* (used on line 17). Additionally, line 132 introduces `UserProfileAccess` and `SupervisorUserSummary`, whereas the Mermaid diagram (lines 75-77) mixes DB `snake_case` (`is_active`, `must_change_password`) with TS `camelCase`.
* **Rationale & Recommendation**: Standardize on *"usuário convidado"* and keep entity/field naming consistent across all sections.

### 13. Resolve Hedging Parentheticals Across Goals and Technical Plan - Severity: Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** `Lines 26, 106, 118`
* **Discrepancy Description**: Multiple parenthetical hedges — `(se separado)` (line 26), `(retornando permitido sem incrementar, ou registrando apenas para auditoria)` (line 106), and `(com status distinto de rascunho ou total conforme regra)` (line 118) — leave requirements open to interpretation during implementation.
* **Rationale & Recommendation**: Replace hedging parentheticals with concrete decisions or explicit cross-references to Open Questions (e.g., *"ver OQ2"*).

### 14. Note `AGENTS.md` `Stl` Migration & Zero-CSS Constraints for Modified Legacy Components - Severity: Nit
* **Reviewer Lens:** `egm-structural`
* **Affected Scope:** `Lines 139-140, 144-146, 180-191` (`Apresentação`, `Non-Functional Requirements`)
* **Discrepancy Description**: Lines 144-146 properly annotate new components with `(*Stl)`, but `ResumeCanvas.tsx` and `WorkspaceLayout.tsx` (lines 139-140) are also modified, and `AGENTS.md` (Sections 2 & 9) mandates progressive migration to the `Stl` suffix on modified legacy styled-components and zero `.css` imports in `src/`.
* **Rationale & Recommendation**: Add a brief bullet under Non-Functional Requirements (or Section 4) reiterating zero `.css` in `src/` and `Stl` compliance for both new and modified styled-components.
