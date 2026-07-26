# Current Admin and Learning Ops Audit

**Agent:** A (Existing Admin and learning operations)  
**Mode:** Read-only inspection  
**Worktree:** `learn-coding-through-phase-31a-admin-ops`  
**Branch / base:** `phase-31a-admin-ops-architecture` @ `4f64764e732b2adcd1cd05302ff95e4e27bad4e8` (= `origin/main`)  
**Inspected:** 2026-07-26  
**Constraint for Phase 31a:** Preserve existing `AdminShell`; prefer JWT admin auth as primary; do not expand browser-stored admin-key usage.

---

## 1. Executive verdict

| Area | Status | Notes |
|------|--------|--------|
| Admin SPA shell + section nav | **Works** | Single-page admin workspace; no per-section URL routes |
| JWT-gated learning/admin APIs (`/api/v1/admin/*`) | **Works** | `require_admin` accepts `admin` and `super_admin` |
| Student user CRUD | **Works (soft-delete)** | Free-text `batch_name` / `cohort_name` on `User`, not enrollment rows |
| Batch (LearningBatch) CRUD | **Works** | Create/list/update/delete wired in UI |
| Batch enrollments | **Incomplete** | Model + demo seed + read via insights; **no admin CRUD API or UI** |
| Class sessions | **Backend only** | Full CRUD under `/api/v1/admin/.../sessions`; **zero frontend clients** |
| Quiz bank import | **Works** | JWT multipart upload; insert + row errors |
| Registration waitlist / approval | **Works** | Approve/reject toggles linked `User.is_active` |
| Workflow Board | **Client-only / dummy-ish** | Stages in `localStorage`; heuristic from free-text fields |
| Jobs ops + Email Station | **Works via X-Admin-Key** | Separate from JWT learning ops; key stored in browser |
| Frontend `super_admin` role | **Broken / collapsed** | Auth maps non-`admin` to `student`; App gates only `role === 'admin'` |

**Source of truth (product):** Code Quest main app owns users, batches, attempts, approval state, and this Admin UI. Learning-ops demo seeding can populate empty DBs — treat as bootstrap, not production truth.

---

## 2. Frontend architecture (Admin surface)

### 2.1 Entry and shell (preserve)

| Piece | Path | Role |
|-------|------|------|
| Route gate | `src/App.tsx` | If `user.role === 'admin'`, render `AdminPage` only (no student shell) |
| Page composer | `src/components/pages/AdminPage.tsx` | Owns `useAdminWorkspace()`, wraps `AdminWorkspaceProvider`, renders section views inside `AdminShell` |
| Shell | `src/components/shells/AdminShell.tsx` | Top bar: brand, section pill/select nav, user chip, logout (`clearAuth`) |
| Nav items | `src/components/admin/navConfig.tsx` | Section keys + labels + icons |
| Section titles | `src/components/admin/sectionMeta.tsx` | Hero titles per section |
| Workspace state | `src/components/admin/hooks/useAdminWorkspace.ts` | Data load, student/batch mutations, waitlist, feedback review |
| Context | `src/components/admin/AdminWorkspaceContext.tsx` | Thin context around workspace value |
| Types | `src/components/admin/types.ts` | `AdminSection`, `StudentWorkflowStage` |

**Navigation model:** In-memory section state (`useState`), not React Router paths. Command palette (`Ctrl/Cmd+K`) jumps sections and can refresh / check DB health.

**AdminShell contract today:** Props `currentSection`, `sectionNav`, `onSectionChange`. Phase work must keep this shell; new ops should be new sections or panes inside existing sections, not a parallel chrome.

### 2.2 Admin sections (pages)

From `adminNavItems` / `AdminPage` switch:

| Section key | Label | View file | Primary data source |
|-------------|-------|-----------|---------------------|
| `dashboard` | Dashboard | `views/DashboardView.tsx` | Workspace: overview, metrics, monthly KPIs, charts |
| `board` | Workflow Board | `views/BoardView.tsx` | Students + **localStorage** stages |
| `students` | Students | `views/StudentsView.tsx` | `/api/v1/admin/students` CRUD |
| `classes` | Classes | `views/ClassesView.tsx` | Batches + `/batches/{id}/insights` |
| `jobspy-ops` | JobSpy Ops | `views/JobSpyOpsView.tsx` | `/api/admin/jobs/*` + `X-Admin-Key` |
| `email-station` | Email Station | `views/EmailStationView.tsx` | JWT students roster + jobs digest APIs + key |
| `job-enrichment` | Job Enrichment | `views/JobEnrichmentView.tsx` | `/api/admin/jobs/enrichment/*` + key |
| `quizzes` | Quizzes | `views/QuizzesView.tsx` | `POST /api/v1/admin/quiz-bank/import` |
| `activity` | Activity | `views/ActivityView.tsx` | `/api/v1/admin/activity` |
| `feedback` | Feedback | `views/FeedbackView.tsx` | `/api/v1/admin/feedback` |
| `access` | Access Control | `views/AccessView.tsx` | Waitlist + user-activity |

---

## 3. Workspace load: API calls on refresh

`useAdminWorkspace.loadAdminData()` (`src/components/admin/hooks/useAdminWorkspace.ts`) uses JWT from `getAuthToken()` and `Promise.allSettled` for:

| # | Client helper (`src/lib/api.ts`) | HTTP |
|---|----------------------------------|------|
| 1 | `fetchAdminStudents` | `GET /api/v1/admin/students?limit=200&skip=…` (+ optional `search`, `is_active`) |
| 2 | `fetchAdminMetrics` | `GET /api/v1/admin/metrics` |
| 3 | `fetchAdminMonthlyKpis` | `GET /api/v1/admin/kpis/monthly` |
| 4 | `fetchAdminRoleSplitInsights` | `GET /api/v1/admin/role-split-insights` |
| 5 | `fetchAdminActivity` | `GET /api/v1/admin/activity?limit=200` |
| 6 | `fetchAdminBatches` | `GET /api/v1/admin/batches` |
| 7 | `fetchAdminRegistrationWaitlist` | `GET /api/v1/admin/registration-waitlist` |
| 8 | `fetchAdminUserActivity` | `GET /api/v1/admin/user-activity?limit=500` |
| 9 | `fetchAdminPlatformOverview` | `GET /api/v1/admin/overview` |
| 10 | `fetchAdminFeedback` | `GET /api/v1/admin/feedback?status=all&limit=200` |

Partial failures: empty/null fallbacks + toast; critical labels = `overview` / `metrics` / `students`.

Additional on-demand calls:

| Action | Client | HTTP |
|--------|--------|------|
| Class detail | `fetchAdminClassInsights` | `GET /api/v1/admin/batches/{batchId}/insights` |
| Create/update/delete student | `createAdminStudent` / `updateAdminStudent` / `deleteAdminStudent` | `POST/PATCH/DELETE /api/v1/admin/students[/{id}]` |
| Create/update/delete batch | `createAdminBatch` / `updateAdminBatch` / `deleteAdminBatch` | `POST/PATCH/DELETE /api/v1/admin/batches[/{id}]` |
| Waitlist status | `updateAdminRegistrationWaitlistStatus` | `PATCH /api/v1/admin/registration-waitlist/{id}` |
| Feedback review | `reviewAdminFeedback` | `PATCH /api/v1/admin/feedback/{id}` |
| Quiz import | `importAdminQuizBank` | `POST /api/v1/admin/quiz-bank/import` (multipart) |
| DB health (command palette) | `fetchDatabaseHealth` | `GET /health/db` (no admin JWT required by client) |

**Not called from any admin view (despite backend existence):**

- `POST/GET /api/v1/admin/batches/{batch_id}/sessions`
- `PATCH/DELETE /api/v1/admin/sessions/{session_id}`
- Any enrollment create/update/delete (no such admin routes)

---

## 4. Backend admin APIs (learning ops)

**Router:** `backend/app/api/v1/admin.py`  
**Mount:** `backend/app/main.py` → `app.include_router(admin.router, prefix="/api/v1")`  
**Prefix:** `/api/v1/admin`  
**Auth:** every route `Depends(require_admin)` from `backend/app/api/deps.py`  
**Schema guard:** `ensure_admin_api_schema()` on router dependencies  

**Related routers:**

| Router | Mount | Auth |
|--------|-------|------|
| Feedback admin | `/api/v1/admin/feedback` (`feedback.admin_router`) | `require_admin` |
| Jobs admin | `/api/admin/jobs` (`jobs.admin_router`, prefix `/api`) | `require_jobs_admin` (JWT admin **or** `X-Admin-Key`) |
| Student enrollment read | `/api/v1/enrollment/me` | `get_current_user` |
| Student schedule | `/api/v1/schedule/upcoming|deadlines|calendar` | `get_current_user` |

### 4.1 Full `/api/v1/admin` inventory

| Method | Path | Purpose | UI wired? |
|--------|------|---------|-----------|
| GET | `/students` | List users (all roles; search/skip/limit/`is_active`) | Yes |
| GET | `/students/{id}` | Get one user | Client helper exists; views use list selection |
| POST | `/students` | Create user | Yes |
| PATCH | `/students/{id}` | Update fields | Yes |
| DELETE | `/students/{id}` | Soft-deactivate (`is_active=False`) | Yes |
| GET | `/metrics` | Student/admin counts + averages | Yes |
| GET | `/kpis/monthly` | Monthly KPIs (+ may seed demo batches) | Yes |
| GET | `/activity` | Admin activity log | Yes |
| GET | `/batches` | List learning batches (+ may seed demo) | Yes |
| POST | `/batches` | Create batch | Yes |
| PATCH | `/batches/{id}` | Update batch | Yes |
| DELETE | `/batches/{id}` | Delete batch (cascade enrollments/sessions via ORM) | Yes |
| GET | `/batches/{id}/insights` | Roster + attendance/project pies (+ may seed demo) | Yes |
| GET | `/role-split-insights` | Student/faculty insight tiles (+ may seed demo) | Yes |
| GET | `/registration-waitlist` | Cap waitlist | Yes |
| PATCH | `/registration-waitlist/{id}` | pending/approved/rejected | Yes |
| GET | `/user-activity` | Request activity log | Yes |
| GET | `/overview` | Platform overview counts | Yes |
| POST | `/batches/{id}/sessions` | Create class session | **No** |
| GET | `/batches/{id}/sessions` | List sessions | **No** |
| PATCH | `/sessions/{id}` | Update session | **No** |
| DELETE | `/sessions/{id}` | Delete session | **No** |
| POST | `/quiz-bank/import` | Import quiz bank file | Yes |

Schemas: `backend/app/schemas/admin.py`, session schemas in `backend/app/schemas/schedule.py`.  
Quiz import service: `backend/app/services/quiz_bank_import.py`.

---

## 5. Student CRUD (existing)

### 5.1 Data model

`User` (`backend/app/models/models.py`):

- Identity: `email`, `full_name`, `password_hash`, `role` (`student` \| `admin` \| `super_admin`)
- Learning labels (denormalized strings): `cohort_name`, `batch_name`
- Gamification: `xp_points`, `streak_days`, `credit_balance`, `selected_role_id`
- Access: `is_active`, `password_setup_required`

**Important:** `User.batch_name` is **not** a FK to `learning_batches`. Assigning a batch in Students UI does **not** create a `BatchEnrollment`.

### 5.2 API behavior

| Op | Behavior | Evidence |
|----|----------|----------|
| List | Queries **all** `User` rows (not filtered to `role=student`); search on name/email | `list_students` |
| Create | Hashes password; validates role ∈ student/admin/super_admin; logs `student_created` | `create_student` |
| Update | Patch name, role, XP, streak, credits, role id, cohort/batch strings, `is_active` | `update_student` |
| Delete | Soft delete only; blocks self-delete; logs `student_deactivated` | `delete_student` |

### 5.3 UI (`StudentsView`)

- Directory + search (search applied on next `loadAdminData` / Load button)
- Edit pane: name, role (free text), credits, XP, cohort, batch, active
- Create pane: same fields + email/password
- Delete = deactivate with confirm copy matching soft-delete

**Works:** Real JWT CRUD against DB.  
**Incomplete:** No password reset from admin UI; no hard delete; no enrollment picker; role is free-text input (backend validates).

---

## 6. Batch CRUD (existing)

### 6.1 Model

`LearningBatch` (`learning_batches`): name, track, days, `time_ist`, mode (`online`/`hybrid`), `mentor_user_id`, `start_date`, `seats_total`, `seats_filled`, relationships to enrollments + sessions (cascade delete-orphan).

### 6.2 API + UI

| Op | Backend | Frontend |
|----|---------|----------|
| List | `GET /batches` | Classes left pane |
| Create | `POST /batches` — mentor set to **current admin**; `seats_filled=0` | Form in ClassesView |
| Update | `PATCH /batches/{id}` | Edit mode via pencil |
| Delete | `DELETE /batches/{id}` | Trash (no confirm in UI) |
| Insights | `GET /batches/{id}/insights` | Class detail pane |

**Works:** Batch metadata CRUD is production-capable.  
**Gaps:** No mentor reassignment UI; `seats_filled` is not maintained by any enrollment write path (only demo seed sets it); deleting a batch removes enrollments/sessions via cascade with no UI warning.

---

## 7. Batch enrollments (existing vs missing)

### 7.1 What exists

| Layer | Reality |
|-------|---------|
| Model | `BatchEnrollment`: unique `(batch_id, user_id)`; role student/faculty; `attendance_pct`, college/year, project title/status |
| Demo seed | `_ensure_learning_ops_demo_data` / `_seed_learning_ops_demo_data` in `admin.py` — if **no batches** and ≥1 student, creates 2 demo cohorts, enrolls up to 8 students + admin as faculty, synthetic attendance/projects |
| Triggered by | `GET /kpis/monthly`, `GET /batches`, `GET /batches/{id}/insights`, `GET /role-split-insights` |
| Read for admin | Insights returns roster + pie charts from enrollment rows |
| Read for student | `GET /api/v1/enrollment/me` averages attendance and lists batch names |

### 7.2 What is missing

- No `POST/PATCH/DELETE` admin endpoints for enrollments
- No Classes/Students UI to enroll, unenroll, transfer, or edit attendance/project status
- Students UI `batch_name` string does not sync to `BatchEnrollment` or `seats_filled`
- Workflow Board “enrolled” stage uses `User.batch_name` / `cohort_name` heuristics, not enrollment table

**Verdict:** Enrollments are **readable and demo-seedable**, not **operable** as admin CRUD.

---

## 8. Class-session APIs (existing vs missing UI)

### 8.1 Admin CRUD (backend complete)

| Method | Path | Body / notes |
|--------|------|--------------|
| POST | `/api/v1/admin/batches/{batch_id}/sessions` | `ClassSessionCreate`: title, topic, date, start/end; status=`scheduled`; `created_by_user_id`=admin |
| GET | `/api/v1/admin/batches/{batch_id}/sessions` | Ordered by date/time |
| PATCH | `/api/v1/admin/sessions/{session_id}` | title/topic/date/times/status |
| DELETE | `/api/v1/admin/sessions/{session_id}` | 204 |

Model: `ClassSession` — statuses `scheduled` \| `completed` \| `cancelled`.

### 8.2 Student consumption (not admin UI)

`backend/app/api/v1/schedule.py`:

- `GET /api/v1/schedule/upcoming` — sessions for enrolled batches
- `GET /api/v1/schedule/deadlines`
- `GET /api/v1/schedule/calendar`

### 8.3 Frontend

**No** references in `src/lib/api.ts` or admin views to admin session endpoints.

**Verdict:** Session ops are **implemented on the server, unused in Admin UI**. ClassesView shows batch metadata + enrollment insights only.

---

## 9. Quiz-bank import (existing)

| Layer | Detail |
|-------|--------|
| UI | `QuizzesView` — file picker `.csv/.xlsx/.xls`; uses JWT via `getAuthToken()` |
| Client | `importAdminQuizBank` → multipart `POST /api/v1/admin/quiz-bank/import` |
| Backend | Parse file → `import_quiz_bank_rows`; returns `inserted` / `rejected` / `errors`; logs `quiz_bank_imported` when inserts > 0 |
| Docs (schema) | Also referenced under `docs/jobs/QUIZ_PACK_IMPORT_SCHEMA.md` (jobs-adjacent docs); UI lists required columns |

**Works:** Real import into quiz catalog DB.  
**Missing ops:** No admin list/edit/delete/reorder of imported questions; no dry-run-only mode in UI beyond rejection counts.

---

## 10. Access control, waitlist, approval

| Flow | Path / file | Behavior |
|------|-------------|----------|
| Register under cap | `auth.py` `_enforce_registration_limit` | May force waitlist |
| Register / Google | Creates `User` with `is_active` only if waitlist pre-approved; else waitlist + 403 pending | |
| Admin list | `GET /registration-waitlist` | AccessView |
| Admin update | `PATCH .../{id}` status | Approving activates linked user; rejecting deactivates non-admin users |
| Login gate | Inactive user → 403 pending approval | |

**Works** for approval-state operations that gate login. AccessView also shows `user-activity` (HTTP request log), not role ACLs.

---

## 11. Jobs / Email Station (adjacent admin ops)

Not JWT-only learning ops, but live inside AdminShell:

| UI | Auth used | APIs (prefix `/api/admin/jobs`) |
|----|-----------|----------------------------------|
| JobSpy Ops | Browser `X-Admin-Key` (`cq_jobs_admin_key` / `VITE_JOBS_ADMIN_API_KEY`) | scrape, stats, refresh, cleanup-links, export, … |
| Email Station | JWT to load students; **key** for preview/send | `email-preview`, `send-digest` (test / dry_run / live) |
| Job Enrichment | Key | enrichment summary / import-preview / import-commit |

Backend `require_jobs_admin` already accepts **JWT admin OR** key. Frontend JobSpy/Email paths still prefer/store the key — Phase guidance: **do not expand** browser admin-key usage; lean on JWT for new work.

Live mail gated by server `JOB_MAIL_ENABLED` (UI copy in EmailStationView).

---

## 12. Dummy data and fallback behavior

| Mechanism | Where | What happens | Production risk |
|-----------|-------|--------------|-----------------|
| Learning-ops demo seed | `admin.py` `_ensure_learning_ops_demo_data` | Auto-creates 2 batches + enroll enrollments when `learning_batches` empty | Can invent cohorts on first admin KPI/batch read |
| KPI / overview blend | `dashboardKpiBlend.ts` | Fills null API fields from client-derived counts; **invents** `catalog_quizzes` / `catalog_projects` when deriving overview (`Math.max(10, totalStudents)` etc.) | Dashboard can look “full” with synthetic catalog numbers if overview fails |
| Partial load fallbacks | `useAdminWorkspace` | Failed settled promises → `[]` / `null` | Silent empty sections with toast |
| Workflow stages | `localStorage` key `admin-student-workflow-stages` | Drag-drop overrides; not persisted to API | Per-browser only |
| Stage heuristic | `workflow.ts` `resolveStudentWorkflowStage` | Uses `batch_name`/`cohort_name` strings + XP + `is_active` | Diverges from real `BatchEnrollment` |
| Student dashboard dummy | `student-dashboard-dummy.ts` | Student-side fallback when enrollment empty | Outside admin UI but shows enrollment emptiness path |
| Demo user | `deps.py` `_get_or_create_demo_user` | Only if `allow_unauthenticated_demo_user` | Not admin path |

**Clear labeling:** Demo seed is real DB writes (not mock JSON in the admin SPA). Workflow Board and blended catalog KPIs are the main **non-authoritative** admin UX pieces.

---

## 13. Authentication and authorization controls

### 13.1 Backend (primary — keep / prefer)

```text
require_admin:
  JWT → User.role in (ADMIN, SUPER_ADMIN) else 403

require_jobs_admin:
  JWT admin/super_admin OR X-Admin-Key == settings.admin_job_key
  production requires ADMIN_JOB_KEY configured
```

Files: `backend/app/api/deps.py`, config `admin_job_key` / `ADMIN_JOB_KEY`.

### 13.2 Frontend gate (gaps)

| Check | File | Behavior |
|-------|------|----------|
| Role type | `src/lib/auth.ts` | `UserRole = 'student' \| 'admin' \| 'demo'` — **`super_admin` not represented** |
| `/auth/me` map | `fetchCurrentUser` | Only `data.role === 'admin'` → admin; else demo or **student** |
| App render | `App.tsx` | `user.role === 'admin'` → AdminPage |

**Impact:** A DB `super_admin` who logs in may be treated as a **student** in the SPA and never see AdminPage, while their JWT would still pass `require_admin` if used via API tools.

### 13.3 Admin API client auth

Learning/admin calls: `fetchWithAuthApiFallback(..., token)` / multipart with Bearer JWT.  
Jobs calls: `X-Admin-Key` header from `jobspy-api.ts` storage.

### 13.4 Privilege notes

- Admin can create other admins/super_admins via student create/update (`role` field) — powerful, free-text UI.
- Soft-delete cannot remove self.
- Waitlist reject will not deactivate admin/super_admin linked users.
- Schema ensure runs on admin router entry (`ensure_admin_api_schema`).

---

## 14. Missing operations (gap list for Phase 31a planning)

Prioritized for learning operations (not redesigning AdminShell):

1. **Enrollment CRUD** — assign/remove/transfer students to `LearningBatch`; keep `seats_filled` consistent; optional sync of `User.batch_name`.
2. **Class session admin UI** — wire existing session endpoints into Classes (or a sub-pane).
3. **Attendance / project status edits** on enrollment rows (fields exist; no write API).
4. **Mentor assignment** beyond “creator admin”.
5. **Align Workflow Board** with server state (or mark it explicitly client-only / remove from “ops” claims).
6. **Disable or gate demo seed** in non-dev environments so empty prod DBs are not auto-populated.
7. **Frontend `super_admin` support** — auth role mapping + App gate (JWT already OK).
8. **Quiz bank management beyond import** (list/edit/delete) if ops need it.
9. **Prefer JWT for jobs email/ops** instead of expanding `cq_jobs_admin_key` UX (backend already supports JWT).
10. **Batch delete confirmation** and cascade warning in UI.
11. **Hard distinction** in Students directory between “users” vs “students” (list returns all roles today).

---

## 15. What works vs dummy/incomplete (cheat sheet)

| Capability | Works (real) | Dummy / incomplete |
|------------|--------------|--------------------|
| AdminShell + section nav | Yes | — |
| JWT admin metrics/overview/activity/feedback | Yes | Blend may invent catalog counts on failure |
| Student create/update/deactivate | Yes | Soft-delete only; batch string ≠ enrollment |
| Batch create/update/delete/list | Yes | seats_filled largely manual/stale |
| Class insights roster | Yes (from enrollments) | May be demo-seeded first |
| Enrollment manage | — | **Missing API + UI** |
| Class sessions | Backend yes | **No UI** |
| Quiz import | Yes | No catalog admin beyond import |
| Waitlist approve/reject | Yes | — |
| Workflow Board | Visual only | **localStorage + heuristics** |
| Email / JobSpy | Yes with key (JWT also accepted server-side) | Browser key storage |
| `super_admin` in SPA | — | **Collapsed to student** |

---

## 16. Key file index

```
src/App.tsx
src/lib/auth.ts
src/lib/api.ts                          # admin JWT clients + quiz import
src/lib/jobspy-api.ts                   # X-Admin-Key jobs clients
src/components/pages/AdminPage.tsx
src/components/shells/AdminShell.tsx
src/components/admin/navConfig.tsx
src/components/admin/types.ts
src/components/admin/constants.ts
src/components/admin/workflow.ts
src/components/admin/AdminWorkspaceContext.tsx
src/components/admin/hooks/useAdminWorkspace.ts
src/components/admin/utils/dashboardKpiBlend.ts
src/components/admin/views/{Dashboard,Board,Students,Classes,Quizzes,
  EmailStation,JobSpyOps,JobEnrichment,Activity,Feedback,Access}View.tsx

backend/app/main.py
backend/app/api/deps.py
backend/app/api/v1/admin.py
backend/app/api/v1/enrollment.py
backend/app/api/v1/schedule.py
backend/app/api/v1/feedback.py          # admin_router
backend/app/api/v1/auth.py              # waitlist + approval
backend/app/api/jobs.py                 # /api/admin/jobs
backend/app/schemas/admin.py
backend/app/schemas/schedule.py
backend/app/models/models.py            # User, LearningBatch, BatchEnrollment, ClassSession
backend/app/services/quiz_bank_import.py
```

---

## 17. Implications for Phase 31a architecture

1. **Extend AdminPage sections / workspace / Classes+Students panes** — do not replace `AdminShell`.
2. **New learning ops should use JWT `require_admin`** like existing student/batch/quiz routes; destructive bulk import commit and live email send require **`super_admin`** (see freeze docs).
3. Treat **enrollment + session UI** as the largest functional holes; backend sessions already exist. First-release live status is **manual admin control**.
4. Treat **demo seed** and **KPI blend invents** as honesty/ops-risk items to document or gate.
5. Fix **`super_admin` SPA mapping** before relying on that role in production ops.
6. Jobs Email Station may keep key for backward compatibility, but architecture should steer new ops to JWT and avoid new browser-key surfaces.
7. Target ownership freeze (cross-doc): learn-coding-through sole production publisher; jobs-ops manifests/signed payloads only; **no dual writes**; Brevo for roster invites; APPROVED-only student-visible enrichment/quiz packs (legacy `active` packs allowed).

---

*End of audit. No application code was modified; this file is the Agent A write target.*
