# Stage 5 — Initial Zoom Out Review (Skeptical Architect)

**Target Document:** [rbac-supervisor-e-banco.md](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/00-anything/03%20-%20rbac-supervisor-e-banco%202026-12-02/rbac-supervisor-e-banco.md) (lines 1–283)

---

### Summary Assessment

The document clearly states a valid root problem (making CVCerto safe to share with invited users without leaking personal seed data or exhausting free Gemini quotas). However, the proposed architecture over-engineers several areas by **rebuilding capabilities Supabase Auth and Zod already provide**, **duplicating Edge Function security boilerplate**, **leaving a core threat-model decision (`OQ1`) unresolved**, and **adding speculative schema/index/UI complexity** for what is effectively a small invite-only app.

---

### Findings

#### 1. Unresolved `OQ1` Undermines the Entire Quota & RBAC Security Model
* **Severity:** Blocker
* **Affected Scope:** `Open Questions` (L38–41), `Goals` (G1–G3, L24–26), `Detailed Implementation Plan` #16 (L267)
* **Simplicity Rationale:** Leaving public `signUp` open as an "open question" contradicts the root problem (protecting the free Gemini API quota). If public self-signup remains enabled, any external actor can create unlimited accounts and get 10 free Gemini requests per account, rendering the quota system and Supervisor onboarding flow ineffective. Decide upfront: disable public `signUp` (both in `Login.tsx` and in Supabase Auth settings via "Disable new user signups" / invite-only) and remove `signUp` from `AuthContext.tsx` if not needed. Similarly, `OQ2` is already answered by the codebase: [analyze-job/index.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/functions/analyze-job/index.ts#L89-L184) already generates `interviewDossier` in a single request—splitting it would be pure YAGNI.

#### 2. Custom Temporary-Password Lifecycle Reinvents Native Supabase Auth Invite / Recovery
* **Severity:** Major
* **Affected Scope:** `CUJ 1` (L45–48), `Technical Plan` §1–4 (L77–78, L96, L117, L120, L144), `Detailed Implementation Plan` #1, #3, #13, #15 (L200, L208, L248, L259)
* **Simplicity Rationale:** The design builds 6 custom moving parts just to onboard users with a temporary password: (1) `profiles.must_change_password` column, (2) trigger metadata parsing in `handle_new_user()`, (3) `clear_must_change_password()` RPC, (4) `ForcePasswordChangeGate.tsx` blocking screen, (5) `mustChangePassword` state in `AuthContext`, and (6) a custom `resetUserPassword` endpoint + modal. Supabase Auth natively solves this with `auth.admin.inviteUserByEmail()` / `auth.admin.generateLink({ type: 'invite' | 'recovery' })` and `auth.resetPasswordForEmail()`. Using native invite/recovery links eliminates plaintext temporary passwords, removes 1 DB column, 1 RPC, 1 blocking component, and 1 admin action—and was not even evaluated in `Alternatives Considered`.

#### 3. Adding `'supervisor'` to `app_role` Leaves Dead `'admin'` Enum Value Behind
* **Severity:** Major
* **Affected Scope:** `Technical Plan` §2 (L91–94), `Detailed Implementation Plan` #1, #7 (L200, L224)
* **Simplicity Rationale:** [consolidated_schema.sql](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/consolidated_schema.sql#L11-L14) and [database.types.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/shared/types/database.types.ts#L9) **already define** `app_role as enum ('user', 'admin')`, and `'admin'` is completely unused. Adding a third value `'supervisor'` creates dead enum clutter (`'user' | 'admin' | 'supervisor'`) that diverges from the proposed TS type `'user' | 'supervisor'` and introduces Postgres transaction constraints around `ALTER TYPE ... ADD VALUE`. Reuse `'admin'` in the DB/enum (displaying "Supervisor" in the PT-BR UI), or explicitly rename the unused enum value (`RENAME VALUE 'admin' TO 'supervisor'`) rather than accumulating dead roles.

#### 4. `ProfileCompletenessValidator.ts` Reinvents Existing `ResumeDataSchema` (and Already Drifts from It)
* **Severity:** Major
* **Affected Scope:** `Technical Plan` §4 (L133), `Detailed Implementation Plan` #9 (L230–232)
* **Simplicity Rationale:** [Resume.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/src/domain/entities/Resume.ts#L39-L58) already defines `ResumeDataSchema` with Zod validating `fullName`, `targetRoleOrTags`, `city`, `phone`, `email`, `summary`, `experiences`, and `education`. Writing a separate manual validator in a new file duplicates those rules—and the design doc already shows drift by referencing `personalInfo.location` (L133, L232, L253) when the actual entity field is `personalInfo.city`. Reuse/extend `ResumeDataSchema` (e.g., adding `.min(1)` on `experiences` and `education` in a `ReadyResumeSchema` helper right inside `Resume.ts`) and colocate `EMPTY_RESUME_DATA` with the `Resume` entity.

#### 5. Duplicated Auth, Quota, and Gemini Boilerplate Across Separate Edge Functions
* **Severity:** Major
* **Affected Scope:** `Technical Plan` §3 (L122–127), `Detailed Implementation Plan` #4, #5, #6 (L210–221)
* **Simplicity Rationale:** Splitting `analyze-job` and `analyze-skill` into separate Edge Functions without a shared server module (`supabase/functions/_shared/`) duplicates CORS headers, JWT verification, `profiles.is_active` checks, `consume_ai_quota` calls, `403`/`429` error mapping, and the Gemini model fallback loop across multiple functions (alongside [daily-ai-jobs-radar/index.ts](file:///c:/Users/renato.lima/Documents/00%20-%20Server/geradorCurriculo/CVCerto/supabase/functions/daily-ai-jobs-radar/index.ts)). Either extract a single shared auth/quota/Gemini helper in `supabase/functions/_shared/` or route both AI actions through one Edge Function to eliminate security-critical duplication.

#### 6. Premature Indexes, Unused Audit Writes, and Redundant Schema Columns
* **Severity:** Major
* **Affected Scope:** `Technical Plan` §2 (L96–97, L110), `Non-Functional Requirements` (L188), `Detailed Implementation Plan` #1 (L200)
* **Simplicity Rationale:** Several proposed DB additions are YAGNI or premature optimizations for an invite-only app with a small user base:
  * **`idx_profiles_is_active`**: Indexing a low-cardinality boolean column on a tiny `profiles` table will be ignored by Postgres's query planner.
  * **`idx_ai_generations_user_created_at` & writing to `ai_generations`**: The Supervisor Panel reads daily consumption from `ai_daily_usage` (L118, L208), and no feature in this design queries `ai_generations`. Adding both audit inserts and an index for unread logs is speculative.
  * **`profiles.email` duplication**: `auth.users` is already the source of truth for email, and `supervisor-users` already runs with `SUPABASE_SERVICE_ROLE_KEY`. Copying `email` into `public.profiles` creates sync drift if a user updates their email.
  * **`profiles.created_by`**: No requirement or CUJ tracks *which* supervisor created a user. Drop it.

#### 7. UI Over-Engineering in `SupervisorPanel.tsx` and Implementation-Level Altitude Drops
* **Severity:** Nit
* **Affected Scope:** `Technical Plan` §4 (L140, L146), `Detailed Implementation Plan` #14–16 (L250–267)
* **Simplicity Rationale:**
  * Building KPI summary cards plus multiple separate modals (create, quota edit, password reset, delete confirmation) for a handful of invited friends adds unnecessary UI surface area; a single user table with inline quota/active controls and one "Add/Invite User" form fulfills G2 with far less code.
  * Sections #14–16 drop into low-level implementation weeds (exact `<PDFDownloadLink>` `key` prop mechanics, exact tab union strings, exact badge copy `'IA Hoje: X/10'`) rather than staying at architectural interfaces and data-flow boundaries.

---

### Recommended Simplification Path (High-Altitude)

1. **Resolve `OQ1` & `OQ2` now:** Disable public `signUp` (invite/supervisor-only) and keep `interviewDossier` inside `analyze-job`.
2. **Reuse platform & codebase primitives:** Use Supabase Auth invite/recovery links instead of `must_change_password` + `ForcePasswordChangeGate`; reuse/rename existing `app_role` (`'admin'`) instead of adding a 3rd enum value; reuse `ResumeDataSchema` in `Resume.ts` instead of a parallel validator.
3. **Centralize Edge Function guards:** Put JWT + `is_active` + `consume_ai_quota` + Gemini invocation in `supabase/functions/_shared/` (or a unified AI Edge Function).
4. **Trim speculative DB & UI artifacts:** Drop `profiles.created_by`, `profiles.email` duplication, `idx_profiles_is_active`, and unused `ai_generations` indexing; keep `SupervisorPanel` to a minimal table + single create/invite form.
