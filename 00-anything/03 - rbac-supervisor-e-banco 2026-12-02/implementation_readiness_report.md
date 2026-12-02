# Goldfish Review Report — Stage 9 (Implementation Readiness Test)

**Target:** [`rbac-supervisor-e-banco.md`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md#L194-L283) (`Lines 194-283`)

## Reviewer Status

| Reviewer | Status |
| --- | --- |
| `egm-implementation-readiness` | completed |
| `egm-codebase-details` | completed |
| `egm-style` | completed |

**Severity Breakdown:** 🔴 5 Blockers | 🟡 4 Major | 🟢 2 Nits

---

## Prioritized Findings (Blockers -> Major -> Nits)

### 1. Privilege Escalation via `profiles_update_own` RLS Policy & Missing `SELECT` Policies on `user_roles` / `ai_daily_usage` — Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** Lines 198–204 (`004_rbac_supervisor_quotas.sql`, `consolidated_schema.sql`), Lines 238–240 (`SupervisorRepository.ts`), Lines 246–248 (`AuthContext.tsx`)
* **Discrepancy Description**:
  1. In [`supabase/consolidated_schema.sql`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L416-L417), the existing policy `profiles_update_own` allows any authenticated user to `UPDATE` all columns of their own `public.profiles` row (`using (auth.uid() = id) with check (auth.uid() = id)`). Adding `is_active`, `must_change_password`, `daily_ai_quota`, and `created_by` to `public.profiles` without dropping or column-restricting `profiles_update_own` lets any `user` run `supabase.from('profiles').update({ daily_ai_quota: 99999, must_change_password: false, is_active: true })` directly from the browser, completely bypassing quota and security gates.
  2. In [`supabase/consolidated_schema.sql`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L396), RLS is enabled on `public.user_roles`, yet **no `SELECT` policy exists** for regular users (lines 412–463). Item 1 only specifies supervisor read policies and omits `user_roles_select_own` and `ai_daily_usage_select_own` (`auth.uid() = user_id`), which will cause `AuthContext.tsx` and `SupervisorRepository.ts` to receive empty results when reading the logged-in user's own role and daily AI usage.
* **Rationale & Recommendation**: In `004_rbac_supervisor_quotas.sql` (and `consolidated_schema.sql`): (a) drop `profiles_update_own` entirely (since profile edits go through `save_master_profile` RPC and password-flag clearing goes through `clear_must_change_password` RPC) or block non-supervisor edits to sensitive columns via `REVOKE UPDATE` / a `BEFORE UPDATE` trigger; (b) explicitly create `user_roles_select_own` and `ai_daily_usage_select_own` policies (`for select using (auth.uid() = user_id)`) and enable RLS on `public.ai_daily_usage`.

### 2. Type-Breaking Field Name Mismatch: `personalInfo.location` Does Not Exist (Actual Field is `city`) — Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-codebase-details`, `egm-implementation-readiness`
* **Affected Scope:** Lines 230–232 (`ProfileCompletenessValidator.ts`), Lines 250–254 (`ResumeCanvas.tsx`) *(also line 133)*
* **Discrepancy Description**: Items 9 and 14 reference `data.personalInfo.location`, but [`src/domain/entities/Resume.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/entities/Resume.ts#L40-L49) defines the field as `city: z.string().min(1)` (also consumed as `.city` in [`ResumePDFTemplate.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/templates/ResumePDFTemplate.tsx#L335) and [`AtsTextFormatter.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/services/AtsTextFormatter.ts#L15)). Using `location` will fail `tsc -b`.
* **Rationale & Recommendation**: Replace `location` with `city` in lines 133, 232, and 253, and ensure `save_master_profile(p_profile jsonb)` maps `p_profile->'personalInfo'->>'city'` to `profiles.city`, `linkedin` to `profiles.linkedin_url`, and `github` to `profiles.github_url`.

### 3. Unprotected Client-Side Gemini Call in `evaluateMockInterviewAnswer()` & Hardcoded PII in `fallbackLocalAnalysis()` — Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-codebase-details`, `egm-implementation-readiness`
* **Affected Scope:** Lines 214–216 (Item 5), Lines 242–244 (Item 12)
* **Discrepancy Description**:
  1. [`src/infrastructure/ai/AiJobAnalysisService.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/infrastructure/ai/AiJobAnalysisService.ts#L417-L498) contains `evaluateMockInterviewAnswer()` (called by [`InterviewPrepModal.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/components/InterviewPrepModal.tsx#L26)), which calls the Gemini API directly from the browser using `VITE_GEMINI_API_KEY`. Item 12 only covers `analyzeJob` and `analyzeSkill`, leaving this endpoint unguarded against quota bypass and secret exposure.
  2. [`AiJobAnalysisService.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/infrastructure/ai/AiJobAnalysisService.ts#L256-L412) (`fallbackLocalAnalysis`) contains hardcoded personal data of Renato (`Renato de França Lima`, `Brasfort`, `Truly Informática`, `(61) 9935-3163`, `rfranca.lima@outlook.com`) that would leak to other users if triggered.
* **Rationale & Recommendation**: Explicitly specify in Items 5 and 12 how `evaluateMockInterviewAnswer()` is handled (either routed through an Edge Function consuming `consume_ai_quota`, or converted to deterministic local evaluation with zero `VITE_GEMINI_API_KEY` usage) and remove `fallbackLocalAnalysis()` (or remove all hardcoded personal/company strings from it).

### 4. Missing Target Files Required for G3 (Quota Sync), G4 (Profile Gate), and G5 (PII-Free PDF/ATS Export) — Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** Lines 196–271 (`Target Files to Create/Modify`)
* **Discrepancy Description**: Five existing files that must be modified to fulfill Goals G1, G3, G4, and G5 are missing from the implementation plan:
  1. [`src/presentation/templates/ResumePDFTemplate.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/templates/ResumePDFTemplate.tsx#L277): hardcodes `<Document title="cv-renato-de-franca-lima">` (line 277) and `"Renato de França Lima • Currículo Profissional N2/N3 • Padrão A4 Oficial"` in the `moderno` template footer (line 314), and renders `RESUMO PROFISSIONAL` even when `data.summary` is empty (line 346).
  2. [`src/presentation/components/ApplicationsKanban.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/components/ApplicationsKanban.tsx#L546-L605): hardcodes `fileName="cv-renato-de-franca-lima.pdf"` on `<PDFDownloadLink>` (line 552) without a reactive `key`, and renders the `Outlook` button whenever `onSendEmail` is provided (line 582)—`Home.tsx` must pass `onSendEmail={isSupervisor ? handleOpenEmailWithApp : undefined}` so `user` accounts do not see a dead Outlook action.
  3. [`src/domain/services/AtsTextFormatter.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/services/AtsTextFormatter.ts#L101): hardcodes default `filename = "cv-renato-de-franca-lima-ats.txt"`.
  4. [`src/presentation/components/JobAnalyzer.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/components/JobAnalyzer.tsx#L241-L340): not listed, yet must render `ProfileReadinessBanner`, disable submission when `!isReady` or `aiQuota.remaining <= 0`, surface `403`/`429` error messages (currently swallows `err` with a generic toast at line 279), and trigger quota refresh after analysis.
  5. [`src/presentation/components/NewSkillView.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/components/NewSkillView.tsx#L27-L31): not listed, yet must trigger quota refresh after `AiSkillAnalysisService.analyzeSkill()` and handle `403`/`429` errors.
* **Rationale & Recommendation**: Add all 5 files to `Target Files to Create/Modify` with their concrete wiring and PII-removal changes.

### 5. Existing E2E Suite (`tests/e2e/radar.spec.ts`) Will Fail Under Fail-Closed RBAC — Severity: 🔴 Blocker
* **Reviewer Lens:** `egm-codebase-details`, `egm-implementation-readiness`
* **Affected Scope:** Lines 269–271 (Item 17), Line 278 (`Verification Plan`)
* **Discrepancy Description**: [`tests/e2e/radar.spec.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/tests/e2e/radar.spec.ts#L141-L353) mocks an authenticated session with empty `master_facts` (`[]`) and **no** mocks for `profiles`, `user_roles`, or `ai_daily_usage`, then immediately clicks `Portais de Vagas`. With fail-closed `AuthContext` defaulting to `user` (Item 13), hiding `portals` for non-supervisors (Item 14), and redirecting empty profiles to `edit` (Item 16), all 5 tests in `radar.spec.ts` will fail when running `npm run test:e2e`.
* **Rationale & Recommendation**: Add `tests/e2e/radar.spec.ts` (Modify) to Item 17 to mock `profiles` (`is_active: true`, `must_change_password: false`) and `user_roles` (`role: 'supervisor'`) so existing Radar E2E coverage continues passing.

---

### 6. Unresolved Open Questions (`OQ1`, `OQ2`) Leave Items 5 and 16 Ambiguous — Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness`
* **Affected Scope:** Lines 214–216 (Item 5), Lines 263–267 (Item 16) *(referencing Lines 38–41)*
* **Discrepancy Description**: Item 16 defers `Login.tsx` behavior to `OQ1` (*"ajusta fluxo de `signUp` conforme decisão da `OQ1`"*), and `OQ2` leaves Interview Dossier quota accounting undecided. An implementer cannot complete `Login.tsx` or `AuthContext.signUp` without an explicit decision.
* **Rationale & Recommendation**: Resolve `OQ1` and `OQ2` prior to implementation (or state explicit defaults in the plan: e.g., hide/remove public `signUp` in `Login.tsx` for supervisor-managed onboarding, and keep Interview Dossier bundled within the single `analyze-job` quota call).

### 7. Incomplete PostgreSQL / RPC Contracts in `004_rbac_supervisor_quotas.sql` — Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** Lines 198–201 (Item 1)
* **Discrepancy Description**: Five database implementation details are missing from Item 1:
  1. **`consume_ai_quota(p_user_id uuid)` execute permissions & return type**: If exposed to `authenticated` as `SECURITY DEFINER`, any user could pass another user's UUID to drain their quota. It must `REVOKE EXECUTE FROM PUBLIC, anon, authenticated` and `GRANT EXECUTE TO service_role` (invoked only from Edge Functions), and declare its return signature (e.g., `table(allowed boolean, used_count int, daily_limit int, remaining int)`).
  2. **`ALTER TYPE public.app_role ADD VALUE`**: In PostgreSQL, a newly added enum value cannot be referenced in the same transaction block where `ALTER TYPE ... ADD VALUE` runs; the migration must account for this when promoting the initial supervisor in `user_roles`.
  3. **Initial supervisor email**: Item 1 does not specify how the initial supervisor email is identified (e.g., concrete email or lookup against existing `auth.users`) or how existing `'admin'` enum values in [`consolidated_schema.sql`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L12) are treated.
  4. **Backfill of `profiles.email`**: Existing rows in `public.profiles` need `UPDATE public.profiles p SET email = u.email FROM auth.users u WHERE p.id = u.id` during migration `004`.
  5. **`save_master_profile` handling of `NOT NULL` columns**: `profiles.full_name` is `NOT NULL` ([`consolidated_schema.sql`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L54)); the RPC must coalesce `fullName` to `''` and handle empty arrays for `experiences`, `education`, `certifications`, `skills`, and `projects`.
* **Rationale & Recommendation**: Specify these 5 SQL contract details explicitly in Item 1 before writing migration `004_rbac_supervisor_quotas.sql`.

### 8. Missing Edge Function Dispatch Contract (`supervisor-users`), `vagas enviadas` Definition, and `FunctionsHttpError` Parsing — Severity: 🟡 Major
* **Reviewer Lens:** `egm-implementation-readiness`, `egm-codebase-details`
* **Affected Scope:** Lines 206–209 (Item 3), Lines 214–216 (Item 5), Lines 238–244 (Items 11 & 12)
* **Discrepancy Description**:
  1. Item 3 does not define the request/response contract for dispatching the 6 operations inside `supervisor-users/index.ts` (e.g., `POST` body `{ action: 'list' | 'create' | 'toggle_active' | 'update_quota' | 'reset_password' | 'delete', ... }`), nor the exact `job_applications.status` filter used to count "vagas enviadas" (currently ambiguous between `status != 'rascunho'` vs `status NOT IN ('rascunho', 'curriculo_gerado')`).
  2. [`supabase/functions/analyze-job/index.ts`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/functions/analyze-job/index.ts#L1-L15) does not yet import `@supabase/supabase-js` or read `SUPABASE_URL`/`SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY`, and line 4 still references Renato in its header comment.
  3. In `supabase-js`, non-2xx Edge Function responses return `FunctionsHttpError` where the HTTP status (`403`/`429`) lives on `error.context.status`. Item 12 should explicitly specify reading `error.context.status` and JSON body to reliably map `403`/`429` errors.
* **Rationale & Recommendation**: Add the explicit `action` contract and `vagas enviadas` status predicate to Item 3, note Supabase client setup in Item 5, and specify `FunctionsHttpError` status inspection in Items 11 and 12.

### 9. Remaining Hardcoded Strings in `ResumeCanvas.tsx` / `Home.tsx` & `AuthContext` Loading Race — Severity: 🟡 Major
* **Reviewer Lens:** `egm-codebase-details`
* **Affected Scope:** Lines 246–255 (Items 13 & 14), Lines 263–267 (Item 16)
* **Discrepancy Description**:
  1. [`src/presentation/components/ResumeCanvas.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/presentation/components/ResumeCanvas.tsx#L648) (lines 648 and 830) hardcodes `"Renato de França Lima • Currículo Profissional N2/N3 • Padrão A4 Oficial"` in the `moderno` template footer on both pages; Item 14 only mentions `<ContactInfo>`.
  2. [`src/screens/Home.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/screens/Home.tsx#L63) hardcodes `"Currículo Base Oficial (N2/N3)"` (lines 63, 256), fallback `"Analista de Suporte N2/N3"` (lines 182, 198), and masks Supabase save failures in `handleSaveNewSkill` (lines 306–314) just like `handleSaveProfile` (Item 16 only mentions `handleSaveProfile`).
  3. [`src/context/AuthContext.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/context/AuthContext.tsx#L30-L54) sets `loading = false` immediately when `getSession()` resolves. If `role`, `isActive`, and `mustChangePassword` are fetched in a secondary effect after `loading = false`, [`ProtectedRoute.tsx`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/rotas/ProtectedRoute.tsx#L33-L49) will briefly mount `Home.tsx` before `isActive`/`mustChangePassword` are resolved.
* **Rationale & Recommendation**: Keep `AuthContext.loading` true (or expose `accessLoading` checked by `ProtectedRoute.tsx`/`Home.tsx`) until the access profile resolves; add the `moderno` footer fixes to Item 14 and `handleSaveNewSkill` + generic titles to Item 16.

---

### 10. Entity & Enum Naming Drift Between Sections — Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style`
* **Affected Scope:** Lines 222–228 (Items 7 & 8) *(vs Line 132)*
* **Discrepancy Description**: Line 132 names the domain entities `UserProfileAccess` and `SupervisorUserSummary`, whereas line 228 names them `UserAccessProfile` and `SupervisorUserItem`. Additionally, line 224 proposes `AppRole = 'user' | 'supervisor'`, dropping `'admin'` even though the PostgreSQL enum in [`consolidated_schema.sql`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L12) retains `'admin'`.
* **Rationale & Recommendation**: Standardize on `UserAccessProfile` / `SupervisorUserItem` across the document and define `AppRole = 'user' | 'admin' | 'supervisor'` in `src/shared/types/database.types.ts`.

### 11. `AGENTS.md` `*Stl` Migration on Edited Legacy Files & `.env.example` Duplicate Entries — Severity: 🟢 Nit
* **Reviewer Lens:** `egm-style`, `egm-codebase-details`
* **Affected Scope:** Lines 250–255 (Item 14), Lines 263–271 (Items 16 & 17)
* **Discrepancy Description**: Per [`AGENTS.md`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/AGENTS.md#L335-L343), any new or refactored styled-components in modified legacy files (`ResumeCanvas.tsx`, `WorkspaceLayout.tsx`, `Login.tsx`) must use the `Stl` suffix. Also, [`.env.example`](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/.env.example#L8-L15) currently duplicates `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` on lines 8–10 and 13–15.
* **Rationale & Recommendation**: Note `*Stl` enforcement for touched styled-components in Items 14 and 16, and deduplicate `.env.example` in Item 17 while removing `VITE_GEMINI_API_KEY`.
