## What this proposes

This document proposes evolving CVCerto from a single-user application into a multi-user system controlled by Role-Based Access Control (RBAC) with two roles: `supervisor` and `user`. Supervisors receive a dedicated Supervisor Panel to create accounts with temporary passwords (enforcing a password change on first login), activate/deactivate/delete users, configure per-user daily AI quotas, and view daily AI usage and submitted application counts, while restricting Outlook email dispatching and the Daily AI Jobs Radar exclusively to supervisors. Regular users start with an empty Master Profile and must complete four mandatory profile sections before unlocking AI job analysis, share a server-enforced daily AI quota (defaulting to 10 requests/day) across AI operations via Supabase Edge Functions, and see profile edits immediately reflected in both the on-screen resume preview and exported PDF. At the database and security layer, profile saving moves to an atomic PostgreSQL RPC, quota consumption is tracked atomically in a new table, RLS policies lock down supervisor-only tables, and client-side Gemini API calls are removed.

## How the existing system works, per this document

Currently, CVCerto operates as a single-user application backed by Supabase (Auth, PostgreSQL, Edge Functions) and the Google Gemini API. Newly created accounts are automatically seeded with hardcoded personal data from both client-side code (`MASTER_PROFILE`) and a database trigger (`handle_new_user()`), and there is no role distinction between administrators and regular users. Edits to personal/header fields in the Master Profile fail to update the on-screen preview (`ResumeCanvas`) or exported PDF due to hardcoded contact info and PDF generator caching, while saving the profile performs separate non-atomic `delete` and `insert` calls from the client without synchronizing `public.profiles`. Finally, AI calls lack server-side daily quota and active-user enforcement, and skill analysis (`AiSkillAnalysisService.ts`) plus a job-analysis fallback invoke Gemini directly from the browser using `VITE_GEMINI_API_KEY`.

---

## Findings

### 1. Unspecified Initial Supervisor Promotion Rule
* **Severity**: Major
* **Affected Scope**: Technical Plan §2 (Line 94), Non-Functional Requirements (Line 190), Detailed Implementation Plan #1 (Line 200)
* **Discrepancy Description & Rationale**: The document states that `004_rbac_supervisor_quotas.sql` will "promover o e-mail do administrador/criador na migração inicial para `'supervisor'`", but never specifies which email, how it is configured/injected into the SQL migration, or what happens if that email does not exist (e.g., in a clean local/staging database). A fresh reader or implementer cannot write or verify the migration deterministically without knowing how the initial supervisor account is identified.

### 2. Unresolved Behavior and Access Control for `consume_ai_quota`
* **Severity**: Major
* **Affected Scope**: Technical Plan §2 (Line 106), Technical Plan §3 (Line 123), Detailed Implementation Plan #1 & #5 (Lines 200, 216)
* **Discrepancy Description & Rationale**: Three aspects of `consume_ai_quota(p_user_id uuid)` are ambiguous:
  1. Line 106 leaves supervisor handling undecided: "(retornando permitido sem incrementar, ou registrando apenas para auditoria)".
  2. It does not specify the RPC's return shape (e.g., boolean vs. object with remaining quota) or whether a failed Gemini call after quota consumption refunds the credit.
  3. It does not specify how `consume_ai_quota` is restricted from direct client invocation (e.g., `REVOKE EXECUTE` from `authenticated` / service-role-only execution), since it accepts an arbitrary `p_user_id uuid` parameter.

### 3. Vague Definition of the "Vagas Enviadas" Metric
* **Severity**: Major
* **Affected Scope**: Technical Plan §3 (`supervisor-users`, Line 118), Detailed Implementation Plan #3 (Line 208)
* **Discrepancy Description & Rationale**: Line 118 defines the submitted-jobs count as "`job_applications` com status distinto de rascunho ou total conforme regra". Neither the possible status values of `job_applications` nor the actual rule ("distinto de rascunho" vs. total) are defined anywhere in the document.

### 4. Missing Schema Mapping Between `ResumeData` (`p_profile`), `public.profiles`, and `public.master_facts`
* **Severity**: Major
* **Affected Scope**: Technical Plan §2 (Lines 99–102), Technical Plan §4 (Line 133), Detailed Implementation Plan #9 & #14 (Lines 232, 253)
* **Discrepancy Description & Rationale**: `save_master_profile(p_profile jsonb)` is described as updating `public.profiles` columns (`full_name`, `target_role`, `phone`, `city`, `age`, `linkedin_url`, `github_url`) from `p_profile->'personalInfo'` and decomposing facts into `public.master_facts`. However, the schema of `master_facts` is never described or linked, and `personalInfo` keys differ across the document (`location` vs. `city`, `targetRoleOrTags` vs. `target_role`, `linkedin`/`github` vs. `linkedin_url`/`github_url`), leaving the exact JSON-to-column mapping implicit.

### 5. Gap in Immediate Server-Side Blocking of Deactivated Users (`is_active = false`)
* **Severity**: Major
* **Affected Scope**: CUJ 4 (Line 63), Technical Plan §2 (Lines 107–110), Technical Plan §3 (Line 119)
* **Discrepancy Description & Rationale**: CUJ 4 states that a deactivated account has its access blocked immediately on the server. While the document specifies checking `profiles.is_active` in Edge Functions, `save_master_profile`, and `AuthContext`, plus setting `ban_duration` in Supabase Auth, it does not address existing table RLS policies (e.g., `master_facts`, `job_applications`, `profiles`). Because `ban_duration` does not immediately invalidate an already-issued JWT, it is unclear whether RLS policies on user tables will also enforce `is_active = true` or if existing sessions retain direct PostgREST read/write access until token expiry.

### 6. Unexplained `clear_must_change_password()` Authorization & Protection Model
* **Severity**: Major
* **Affected Scope**: Technical Plan §1 (Line 78), Detailed Implementation Plan #1 & #15 (Lines 200, 259)
* **Discrepancy Description & Rationale**: The document introduces a new RPC `public.clear_must_change_password()` called by `ForcePasswordChangeGate` after `updateUser`, but does not explain why an RPC is required (e.g., whether `must_change_password`, `is_active`, and `daily_ai_quota` on `public.profiles` are protected from direct client `UPDATE` via RLS/triggers) or how the server verifies that a password change actually occurred before clearing the flag.

### 7. Unmapped Tab Identifiers and Unexplained Project Tables
* **Severity**: Major
* **Affected Scope**: Technical Plan §2 (Line 108), Detailed Implementation Plan #14 & #16 (Lines 254, 266)
* **Discrepancy Description & Rationale**:
  * Lines 254 and 266 refer to UI tab keys `email`, `portals`, `edit`, and `supervisor`, but `portals` is never mentioned or mapped anywhere earlier in the document (a fresh reader has to guess whether `portals` corresponds to "Radar Diário de Vagas IA").
  * Line 108 restricts `ms_connections` and `email_logs` to supervisors without briefly defining what `ms_connections` stores (presumably Microsoft/Outlook OAuth connections).

### 8. Missing Context on Existing `app_role` Enum, `user_roles` Cardinality, and `profiles.email` Backfill
* **Severity**: Major
* **Affected Scope**: Technical Plan §2 (Lines 91–97), Detailed Implementation Plan #1 (Line 200)
* **Discrepancy Description & Rationale**: The plan adds `'supervisor'` to `public.app_role` and adds `email` (plus other columns) to `public.profiles`, but does not state what values `app_role` currently contains, whether `user_roles` enforces one role per user or allows multiple roles, or whether existing rows in `public.profiles` will have their new `email` column backfilled from `auth.users` during migration.

### 9. PDF Pagination Scope Mismatch Between Non-Goals and Implementation Plan
* **Severity**: Major
* **Affected Scope**: Non-Goals (Line 36), Technical Plan §4 (Lines 138–140), Detailed Implementation Plan #14 (Lines 250–255)
* **Discrepancy Description & Rationale**: Line 36 implies that PDF pagination fixes are in scope ("além da correção dos dados dinâmicos, paginação e nome do arquivo"), and Line 253 mentions preventing content from being cut off in `ResumeCanvas.tsx`. However, the document never explains what the pagination/cutting bug is, and no PDF template component is listed in the Target Files to Create/Modify section.

### 10. Inconsistent Type Names for `UserAccess.ts`
* **Severity**: Nit
* **Affected Scope**: Technical Plan §4 (Line 132) vs. Detailed Implementation Plan #8 (Line 228)
* **Discrepancy Description & Rationale**: Line 132 names the types in `UserAccess.ts` as `UserProfileAccess` and `SupervisorUserSummary`, whereas Line 228 names them `UserAccessProfile` and `SupervisorUserItem`.

### 11. Vague UX Contract for "Aviso de Transparência"
* **Severity**: Nit
* **Affected Scope**: Technical Plan §4 (Line 147), Detailed Implementation Plan #14 & #16 (Lines 254, 267)
* **Discrepancy Description & Rationale**: Described as "Banner/modal informativo em PT-BR visível no login/primeiro acesso e no menu de conta", it is unclear whether this is a dismissible banner, a blocking modal requiring acknowledgement on first login, or passive informational copy, and where in `WorkspaceLayout` the account menu lives.

### 12. Undefined Project-Specific Conventions (`*Stl`, `theme.ts`, `graphify`)
* **Severity**: Nit
* **Affected Scope**: Technical Plan §4 (Lines 144–146), Detailed Implementation Plan #15 (Line 257), Verification Plan (Lines 276, 279)
* **Discrepancy Description & Rationale**: `(*Stl)` appears next to new components on lines 144–146 without explanation until line 276 clarifies it is a styled-components naming suffix. Similarly, `npm run graphify` is listed on line 279 as "Architecture Graph" without a brief definition or link for a new team member.
