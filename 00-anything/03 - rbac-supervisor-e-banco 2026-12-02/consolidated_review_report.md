# Consolidated Review Report — RBAC, Painel de Supervisor, Cota Unificada de IA e Endurecimento do Banco de Dados

**Target Document:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md)  
**Date:** 2026-12-02  
**Stages Executed:** Stage 5 (Initial Zoom Out), Stage 6 (Comprehension Test), Stage 7 (Critic Review), Stage 8 (Intermediate Zoom Out), Stage 9 (Implementation Readiness Test)  
**Deduplicated Severity Summary:** 🔴 8 Blockers | 🟡 9 Majors | 🟢 2 Nits

---

## 🔴 Blockers (Must Resolve Before Implementation)

### B1 — Privilege Escalation via `profiles_update_own` & Missing `SELECT` Policies on `user_roles` / `ai_daily_usage`
* **Sources:** `S7-1`, `S7-4`, `S8-2`, `S9-1`
* **Affected Scope:** Technical Plan §2 (L95–110), Detailed Implementation Plan #1, #2, #11, #13
* **Problem:** `supabase/consolidated_schema.sql` currently defines `profiles_update_own` (`using (auth.uid() = id) with check (auth.uid() = id)`), allowing any authenticated `user` to mutate `is_active`, `must_change_password`, and `daily_ai_quota` directly via PostgREST. Additionally, `ai_daily_usage` lacks `ENABLE ROW LEVEL SECURITY`, and neither `user_roles` nor `ai_daily_usage` has `SELECT` policies for regular users (`auth.uid() = user_id`) needed by `AuthContext` and `SupervisorRepository`.
* **Actionable Fix:**
  1. `DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;` (all profile edits go through `save_master_profile` RPC and `clear_must_change_password` RPC).
  2. `ALTER TABLE public.ai_daily_usage ENABLE ROW LEVEL SECURITY;`
  3. Add `user_roles_select_own` and `ai_daily_usage_select_own` (`for select using (auth.uid() = user_id)`), with zero client-side write policies.

### B2 — `consume_ai_quota` IDOR (`PUBLIC` Execute) & `daily_ai_quota = 0` Bypass
* **Sources:** `S6-2`, `S7-2`, `S8-4`, `S9-7`
* **Affected Scope:** Technical Plan §2 (L97, L103–106), Detailed Implementation Plan #1, #4, #5
* **Problem:** PostgreSQL grants `EXECUTE` to `PUBLIC` by default, so any user could call `consume_ai_quota(p_user_id)` with another user's UUID (IDOR/DoS). Furthermore, when `daily_ai_quota = 0`, the first call of the day hits the `INSERT` branch of `INSERT ... ON CONFLICT` and succeeds with `used_count = 1`. Return signature and upstream Gemini failure semantics are also unspecified.
* **Actionable Fix:**
  1. `REVOKE ALL ON FUNCTION public.consume_ai_quota(uuid) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.consume_ai_quota(uuid) TO service_role;`
  2. Inside the RPC, lock/read `profiles` (`is_active`, `daily_ai_quota`) and return `{ allowed: false, ... }` immediately if `NOT is_active` or `daily_ai_quota <= 0` **before** `INSERT ... ON CONFLICT`.
  3. Define return table `(allowed boolean, used_count int, daily_limit int, remaining int)` and document pre-charge semantics (no `refund_ai_quota` RPC). Increment `ai_daily_usage` for supervisors too (for visibility) while bypassing the `< v_limit` block.

### B3 — PostgreSQL `ALTER TYPE app_role ADD VALUE 'supervisor'` Crash (`55P04`) & Dead `'admin'` Enum
* **Sources:** `S5-3`, `S6-8`, `S7-3`, `S8-1`, `S9-7`
* **Affected Scope:** Technical Plan §2 (L91–94), Detailed Implementation Plan #1, #2, #7
* **Problem:** `app_role` in `consolidated_schema.sql` already defines `('user', 'admin')`, where `'admin'` is unused. Adding `'supervisor'` via `ALTER TYPE ... ADD VALUE` and referencing `'supervisor'` in DML inside the same migration transaction fails with PostgreSQL error `55P04`, and leaves `'admin'` as dead enum clutter plus multi-role ambiguity in `user_roles`.
* **Actionable Fix:** Reuse the existing `'admin'` enum value in PostgreSQL (`is_supervisor(uid)` checks `role = 'admin'`, while the PT-BR UI displays "Supervisor"), eliminating `ALTER TYPE`, `55P04`, and split migrations. Enforce single-role normalization (`DELETE` `'user'` when promoting to `'admin'`) or precedence (`admin > user`).

### B4 — Unresolved `OQ1` (Public `signUp`) Breaks Quota Security & `OQ2` Ambiguity
* **Sources:** `S5-1`, `S7-10`, `S8-3`, `S9-6`
* **Affected Scope:** Open Questions (L38–41), Detailed Implementation Plan #5, #16
* **Problem:** Leaving public `signUp` open lets any external actor create unlimited accounts with 10 free Gemini requests each. Hiding the UI button alone is insufficient because Supabase Auth HTTP endpoints still accept signups unless disabled in project Auth settings. Also, `analyze-job` already generates `interviewDossier` in one request (`OQ2`).
* **Actionable Fix:** Resolve `OQ1` and `OQ2` in the design doc: remove `signUp` from `Login.tsx` (and `AuthContext.tsx` if unused), disable public signups in Supabase Auth settings ("Allow new users to sign up" = off), and keep `interviewDossier` bundled inside `analyze-job` as 1 quota unit.

### B5 — Type-Breaking Field Mismatch (`personalInfo.location` vs `city`)
* **Sources:** `S5-4`, `S6-4`, `S8-6`, `S9-2`
* **Affected Scope:** Technical Plan §4 (L133), Detailed Implementation Plan #9, #14
* **Problem:** The design references `personalInfo.location`, whereas `ResumeDataSchema` (`src/domain/entities/Resume.ts`), `ResumePDFTemplate.tsx`, `AtsTextFormatter.ts`, and `public.profiles` all use `city`. Using `location` fails `tsc -b`.
* **Actionable Fix:** Replace `location` with `city` across the document and map `p_profile->'personalInfo'->>'city'` to `profiles.city` in `save_master_profile`.

### B6 — Unprotected Client-Side Gemini Call in `evaluateMockInterviewAnswer()` & Hardcoded PII in `fallbackLocalAnalysis()`
* **Sources:** `S9-3`
* **Affected Scope:** Detailed Implementation Plan #5, #12 (`AiJobAnalysisService.ts`, `InterviewPrepModal.tsx`)
* **Problem:** `AiJobAnalysisService.ts` still exposes `evaluateMockInterviewAnswer()` calling Gemini directly from the browser with `VITE_GEMINI_API_KEY`, and `fallbackLocalAnalysis()` contains hardcoded personal/company PII (`Renato de França Lima`, `Brasfort`, `Truly Informática`, phone, email) that would leak to other users.
* **Actionable Fix:** Route `evaluateMockInterviewAnswer()` through an Edge Function protected by `consume_ai_quota` (or convert to deterministic local evaluation with zero `VITE_GEMINI_API_KEY`), and remove `fallbackLocalAnalysis()` or strip all hardcoded PII from it.

### B7 — Missing Target Files (`ResumePDFTemplate.tsx`, `ApplicationsKanban.tsx`, `AtsTextFormatter.ts`, `JobAnalyzer.tsx`, `NewSkillView.tsx`)
* **Sources:** `S6-9`, `S8-10`, `S9-4`
* **Affected Scope:** Detailed Implementation Plan #14, #16
* **Problem:** Five existing files required to remove hardcoded Renato PII/filenames, gate the Outlook button in Kanban, wire `ProfileReadinessBanner`, surface `403`/`429` errors, and refresh the quota badge are missing from `Target Files to Create/Modify`.
* **Actionable Fix:** Add `ResumePDFTemplate.tsx`, `ApplicationsKanban.tsx`, `AtsTextFormatter.ts`, `JobAnalyzer.tsx`, and `NewSkillView.tsx` to `Target Files to Create/Modify` with their concrete changes.

### B8 — Existing E2E Suite (`tests/e2e/radar.spec.ts`) Will Fail Under Fail-Closed RBAC
* **Sources:** `S9-5`
* **Affected Scope:** Detailed Implementation Plan #17, Verification Plan (L278)
* **Problem:** `tests/e2e/radar.spec.ts` mocks an authenticated session with empty `master_facts` (`[]`) and no mocks for `profiles`, `user_roles`, or `ai_daily_usage`, then immediately clicks `Portais de Vagas`. Under fail-closed RBAC + empty-profile redirect, all 5 tests in `radar.spec.ts` will fail.
* **Actionable Fix:** Add `tests/e2e/radar.spec.ts` (Modify) to Item 17 to mock `profiles` (`is_active: true`, `must_change_password: false`) and `user_roles` (`role: 'admin'`).

---

## 🟡 Majors (Architectural & Implementation Clarity)

### M1 — Immediate Server-Side Revocation for Deactivated Users (`is_active = false`)
* **Sources:** `S6-5`, `S7-5`, `S8-5`
* **Fix:** On user deactivation in `supervisor-users`, execute `profiles.is_active = false` + `ban_duration` + `auth.admin.signOut(targetId, 'global')`, and validate `is_active = true` in all Edge Functions and `save_master_profile` RPC (avoiding injecting `is_active` into all 17 table RLS policies).

### M2 — Supervisor-Only RLS Must Preserve Tenant Ownership (`auth.uid() = user_id`)
* **Sources:** `S7-6`
* **Fix:** Policies on `ms_connections`, `email_logs`, `daily_job_radar_runs`, and `daily_job_radar_items` must enforce `auth.uid() = user_id AND public.is_supervisor(auth.uid())` so supervisors cannot read each other's OAuth tokens or logs.

### M3 — `save_master_profile` RPC Contract Alignment
* **Sources:** `S6-4`, `S7-7`, `S8-6`, `S9-7`
* **Fix:** Keep `languages`, `summary`, and `additionalInfo` inside `type = 'personal_info'` (matching `MasterProfileRepository.getOrCreateProfile()`), coalesce `profiles.full_name` to `''` (`NOT NULL`), handle empty arrays cleanly, and keep `profiles.email` separate from `personalInfo.email`.

### M4 — Document `clear_must_change_password()` RPC & Justify Temporary-Password Flow
* **Sources:** `S5-2`, `S6-6`, `S7-8`, `S8-9`
* **Fix:** Explicitly specify `public.clear_must_change_password()` (`SECURITY DEFINER`, `auth.uid()`, `is_active = true`) in Technical Plan §2, and document why temporary passwords are used instead of `inviteUserByEmail` (Supabase free-tier SMTP rate limit of 2 emails/hour).

### M5 — Reuse `ResumeDataSchema` in `Resume.ts` Instead of `ProfileCompletenessValidator.ts`
* **Sources:** `S5-4`, `S8-7`
* **Fix:** Export `EMPTY_RESUME_DATA` and `ReadyResumeSchema` (extending `ResumeDataSchema` with `.min(1)` on `experiences` and `education`) directly in `src/domain/entities/Resume.ts` instead of creating a parallel validator.

### M6 — Shared Edge Function Helper (`_shared/auth.ts`), Dispatch Contract & `FunctionsHttpError` Parsing
* **Sources:** `S5-5`, `S6-3`, `S7-9`, `S8-8`, `S8-10`, `S9-8`
* **Fix:** Extract `supabase/functions/_shared/auth.ts` for JWT, `is_active`, `is_supervisor`, and `consume_ai_quota` across all 4 Edge Functions; define the `supervisor-users` `POST { action, ... }` contract; define `"vagas enviadas"` as `status NOT IN ('rascunho', 'curriculo_gerado')`; configure `@supabase/supabase-js` in `analyze-job`; and parse `error.context.status` on `FunctionsHttpError` in the frontend.

### M7 — Trim YAGNI DB Columns/Indexes & Simplify `SupervisorPanel.tsx`
* **Sources:** `S5-6`, `S5-7`, `S6-8`, `S8-9`
* **Fix:** Drop `profiles.created_by`, `profiles.email` duplication (read email from `auth.admin.listUsers()` in `supervisor-users`), `idx_profiles_is_active`, `idx_ai_generations_user_created_at`, and `idx_job_applications_user_created_at` (reuse existing `idx_applications_user_status`). Keep `SupervisorPanel.tsx` to a single user table with inline actions and one create-user form/modal.

### M8 — Remaining Hardcoded Strings in `ResumeCanvas.tsx` / `Home.tsx` & `AuthContext` Loading Race
* **Sources:** `S9-9`
* **Fix:** Replace hardcoded `"Renato de França Lima • Currículo Profissional N2/N3 • Padrão A4 Oficial"` in `ResumeCanvas.tsx` (`moderno` footer L648/L830) and `"Currículo Base Oficial (N2/N3)"` / fallback titles in `Home.tsx`; propagate persistence errors in `handleSaveNewSkill`; and keep `AuthContext.loading` true (or expose `accessLoading`) until role/status resolves so `ProtectedRoute.tsx` does not flash `Home.tsx`.

### M9 — Idempotent Initial Supervisor Promotion Without Committing Personal PII
* **Sources:** `S6-1`, `S7-11`, `S9-7`
* **Fix:** Document an idempotent post-migration SQL step or env-injected seed (`INSERT INTO public.user_roles ... ON CONFLICT DO NOTHING`) to promote the initial administrator without hardcoding personal email PII in versioned migrations.

---

## 🟢 Nits (Consistency, UX Copy & Hygiene)

### N1 — Standardize Entity Names & PT-BR Terminology
* **Sources:** `S6-10`, `S7-12`, `S9-10`
* **Fix:** Use `UserAccessProfile`, `SupervisorUserItem`, and `AppRole = 'user' | 'admin'` consistently across all sections, and standardize `"amigo convidado"` -> `"usuário convidado"`.

### N2 — UX Contracts, Tab Mapping, `*Stl` Rules & `.env.example` Cleanup
* **Sources:** `S6-7`, `S6-11`, `S6-12`, `S7-13`, `S7-14`, `S9-11`
* **Fix:** Define the exact UX behavior of "Aviso de Transparência" (passive banner in `Login.tsx` + account menu/footer in `WorkspaceLayout.tsx`), map tab keys (`portals`, `email`, `edit`, `supervisor`) and `ms_connections`, remove hedging parentheticals, note `*Stl` + zero-CSS rules on edited legacy files, and deduplicate `ADZUNA_APP_ID`/`ADZUNA_APP_KEY` in `.env.example` while removing `VITE_GEMINI_API_KEY`.

---

## Traceability Matrix

| Consolidated Item | Stage 5 | Stage 6 | Stage 7 | Stage 8 | Stage 9 |
| --- | --- | --- | --- | --- | --- |
| **B1** (`profiles_update_own` & RLS `SELECT`) | — | — | S7-1, S7-4 | S8-2 | S9-1 |
| **B2** (`consume_ai_quota` IDOR & `0` quota) | — | S6-2 | S7-2 | S8-4 | S9-7 |
| **B3** (`app_role` `'admin'` reuse vs `55P04`) | S5-3 | S6-8 | S7-3 | S8-1 | S9-7 |
| **B4** (Resolve `OQ1` & `OQ2`) | S5-1 | — | S7-10 | S8-3 | S9-6 |
| **B5** (`personalInfo.city` vs `location`) | S5-4 | S6-4 | — | S8-6 | S9-2 |
| **B6** (`evaluateMockInterviewAnswer` & PII fallback) | — | — | — | — | S9-3 |
| **B7** (5 missing target files) | — | S6-9 | — | S8-10 | S9-4 |
| **B8** (`tests/e2e/radar.spec.ts` RBAC mocks) | — | — | — | — | S9-5 |
| **M1** (Deactivated-user immediate revocation) | — | S6-5 | S7-5 | S8-5 | — |
| **M2** (Supervisor RLS tenant isolation) | — | — | S7-6 | — | — |
| **M3** (`save_master_profile` RPC contract) | — | S6-4 | S7-7 | S8-6 | S9-7 |
| **M4** (`clear_must_change_password` & SMTP rationale) | S5-2 | S6-6 | S7-8 | S8-9 | — |
| **M5** (Reuse `ResumeDataSchema` in `Resume.ts`) | S5-4 | — | — | S8-7 | — |
| **M6** (`_shared/auth.ts`, `action` contract, `FunctionsHttpError`) | S5-5 | S6-3 | S7-9 | S8-8, S8-10 | S9-8 |
| **M7** (Trim YAGNI columns/indexes & `SupervisorPanel`) | S5-6, S5-7 | S6-8 | — | S8-9 | — |
| **M8** (Remaining hardcoded strings & `AuthContext` race) | — | — | — | — | S9-9 |
| **M9** (Idempotent initial supervisor promotion) | — | S6-1 | S7-11 | — | S9-7 |
| **N1** (Entity naming & terminology) | — | S6-10 | S7-12 | — | S9-10 |
| **N2** (UX copy, tab map, `*Stl`, `.env.example`) | — | S6-7, S6-11, S6-12 | S7-13, S7-14 | — | S9-11 |
