# Admin Product Capability Matrix

**Stage:** 1 — Read-only capability audit  
**Worktree:** `learn-coding-through-phase-31-ui-a`  
**Branch:** `phase-31-ui-a-admin-shell-dashboard-sync`  
**HEAD:** `ca9901f35ef89876c43756f176f06319d1f18aa1` (matches expected)  
**PR:** [#117](https://github.com/gaganpasupuleti/learn-coding-through/pull/117) — `feat(admin-ui): align admin workspace with CodeQuest dashboard`  
**Inspected:** 2026-07-26  
**Constraint:** Read-only for application code; this file is the only write.

---

## 1. Executive summary

### Verdict

Admin today is a **working JWT learning-ops shell** (students, batches, waitlist, activity, feedback, quiz direct-import) plus a **jobs/mailing ops cluster** that still centers on browser `X-Admin-Key` / JobSpy naming. Several product areas in planning docs (bulk student import, groups/tags, quiz assignment/results, import history, enrollment CRUD, session UI) are **missing or client-only**.

### Recommended final visible nav (evidence-based)

| # | Nav label | Recommendation | Why |
|---|-----------|----------------|-----|
| 1 | **Dashboard** | Keep | Real overview/metrics/KPIs; some KPI blend invents catalog counts on failure |
| 2 | **Students** | Keep | Real JWT CRUD; absorb Workflow Board as in-page triage (not top-level) |
| 3 | **Batches** | Keep (rename from Classes) | ClassesView is **batch CRUD + insights**, not sessions |
| 4 | **Jobs Management** | Keep (merge JobSpy Ops + Job Enrichment) | Both work via `/api/admin/jobs/*`; purge “JobSpy” label |
| 5 | **Assessments** | Keep (rename Quizzes) | Quiz bank **direct import works**; assignment/results absent |
| 6 | **Mailing** | Keep (rename Email Station) | Digest preview/test/dry-run/live work; key UX remains |
| 7 | **Governance** | Keep (merge Access + Activity + Feedback) | Waitlist + activity logs + feedback review are real |

### Classes & Schedule as 8th nav item?

**Recommend: HIDE (do not ship as 8th top-level item yet).**

| Criterion | Evidence |
|-----------|----------|
| Admin UI can create/manage real sessions? | **No** — session CRUD exists on backend (`POST/GET …/batches/{id}/sessions`, `PATCH/DELETE …/sessions/{id}`) but **zero frontend clients** in `src/lib/api.ts` / admin views |
| Student schedule consumes them correctly? | **Partial / unsafe for product claim** — `GET /api/v1/schedule/upcoming` reads `ClassSession` for enrolled batches, but Live Classes blends **dummy sessions** when API empty (`LiveClassesPage` + `student-dashboard-dummy`) |
| ClassesView today | **Primarily batches** (list/create/edit/delete + insights roster), not schedule |

Ship Classes & Schedule only after: Admin session UI + enrollment writes + dummy blend gated/removed for enrolled students with real sessions.

### PR #117 current navigation (visible now)

From `navConfig.ts` / `adminNavGroups.ts` / `AdminPage.tsx` (sidebar groups):

| Group | Visible items |
|-------|---------------|
| Overview | Dashboard, Workflow Board |
| Learning Ops / Learning Operations | Students, Classes |
| Jobs / Jobs and Assessments | JobSpy Ops, Job Enrichment, Quizzes |
| Communication | Email Station |
| Governance | Activity, Feedback, Access Control |

**11 top-level sections**, in-memory section state (not URL routes).

---

## 2. Coordinator flags (must-read)

### Bulk student ops APIs: exist vs missing

| Capability | Exists? | Evidence |
|------------|---------|----------|
| Single student create/update/soft-delete | **Yes** | `POST/PATCH/DELETE /api/v1/admin/students[/{id}]` + StudentsView |
| `POST …/students/import-preview` | **Missing** | Not in `backend/app/api/v1/admin.py`; planned in IA only |
| `POST …/students/import-commit` | **Missing** | Same |
| Import job history (`GET …/import-jobs`) | **Missing** | No routes in `backend/app/api` |
| Manual bulk enrollment / assignment API | **Missing** | `BatchEnrollment` model + demo seed + insights **read**; no admin enrollment write routes |
| Manual bulk assignment UI | **Missing** | Not present in admin views |

**Job enrichment** is the only bulk import with true preview→commit (`/api/admin/jobs/enrichment/import-preview` + `import-commit`).

### ClassesView: batches vs sessions?

**Primarily batches.** Left pane = LearningBatch list; center = create/edit batch form; detail = `GET …/batches/{id}/insights` (roster/pies). No session list, create, or status controls in UI despite backend session APIs.

### Quiz import: preview or direct-only?

**Direct-only.** `QuizzesView` → `importAdminQuizBank` → `POST /api/v1/admin/quiz-bank/import` (multipart). Inserts valid rows immediately; returns `inserted` / `rejected` / row errors. No dry-run preview endpoint or UI.

### Groups / tags persist?

**No.** No admin Courses/Tags/Groups section, no `/api/v1/admin/courses` or `/tags` routes. Free-text `User.cohort_name` / `User.batch_name` and batch `track` strings exist, but there is no durable tag vocabulary or group membership product surface.

### Internal names to purge from student-facing product nav

| Internal name | Where today | Product destination label |
|---------------|-------------|---------------------------|
| **JobSpy Ops** / `jobspy-ops` / `jobspy-api.ts` | Nav, view, client module | **Jobs Management** (pipeline ops) |
| **Email Station** | Nav label | **Mailing** |
| **ADMIN_JOB_KEY** / browser key form | JobSpy Ops, Enrichment, Email | Prefer JWT admin; do not expand key UX |
| **Workflow Board** as top-level | Nav | Fold under Students (or hide) |
| **Classes** (when meaning batches) | Nav | **Batches** |
| Learning-ops **demo seed** auto-create | Triggered by batch/KPI GETs | Gate in non-dev; never market as product data |

---

## 3. Classification legend

| Class | Meaning |
|-------|---------|
| **WORKING NOW** | End-to-end usable for the stated admin task against real APIs |
| **PARTIAL** | UI and/or API exist but incomplete, heuristic, key-gated, or not authoritative |
| **BACKEND MISSING** | Product need has no (or inadequate) admin write/read API |
| **INTERNAL OPS ONLY** | Useful for operators; keep under Jobs/Governance, not student product marketing |
| **DUPLICATE** | Overlaps another surface; merge or demote |
| **SHOULD BE HIDDEN** | Visible today but should not be a primary nav claim until dependencies land |

---

## 4. Capability matrix

| Area | Class | User task | Current frontend | Current backend | Actual working output | Missing dependency | Visible now | Final destination | Recommendation |
|------|-------|-----------|------------------|-----------------|----------------------|--------------------|-------------|-------------------|----------------|
| **Dashboard** | PARTIAL | See platform health and next ops priority | `DashboardView` + slicers/charts/KPIs via workspace | `GET /overview`, `/metrics`, `/kpis/monthly`, `/role-split-insights`, `/activity`, `/user-activity`, students/batches | Real counts when APIs succeed; ops model highlights waitlist/batch gaps | Honest empty states (stop inventing catalog KPIs on blend); optional deep-links | **yes** | Dashboard | Keep top-level; fix blend honesty in later polish |
| **Workflow Board** | PARTIAL → SHOULD BE HIDDEN (as top-level) | Triage students by stage | `BoardView` drag-drop columns | None for stages | Stages in `localStorage` (`admin-student-workflow-stages`); heuristic from `batch_name`/`cohort_name`/XP/`is_active` — **not** `BatchEnrollment` | Server-backed stages or explicit “client-only” demotion; enrollment truth | **yes** | Students (in-page tab) | Demote from nav; do not treat as ops source of truth |
| **Students** | WORKING NOW (with gaps) | Directory, create/edit/deactivate, set cohort/batch strings | `StudentsView` | `GET/POST/PATCH/DELETE /api/v1/admin/students` | Real user CRUD (soft-delete); list returns **all roles**, not students-only | Enrollment FK assignment; password reset; `super_admin` SPA mapping | **yes** | Students | Keep; tighten student-only filter + enrollment assignment later |
| **Batches** | WORKING NOW | Maintain learning cohorts (meta + seats) | Inside `ClassesView` (labeled Classes) | `GET/POST/PATCH/DELETE /batches`, insights | Real batch CRUD; mentor = creating admin; delete cascades enrollments/sessions (weak UI warning) | Mentor reassignment UI; seats_filled sync via enrollment writes | **yes** (as Classes) | Batches | Rename nav; split from sessions |
| **Groups and tags** | BACKEND MISSING | Curate groups/tags for filtering cohorts/content | None | None (no admin courses/tags APIs) | N/A | Full CRUD APIs + UI | **no** | Students or Batches (secondary) / later Courses & Tags | Do not add nav until APIs exist |
| **Classes and Schedule** | PARTIAL (API) / SHOULD BE HIDDEN (product nav) | Schedule real sessions for batches | **No admin session UI**; student `LiveClassesPage` reads schedule + dummy blend | Admin session CRUD **exists**; student `GET /schedule/upcoming\|calendar\|deadlines` | Backend can persist sessions; Admin cannot manage them; students often see dummy | Admin session UI clients; enrollment writes; disable dummy when real data present | **no** (sessions); Classes shows batches only | Classes & Schedule (8th **only after** criteria) | **Hide** until Admin can manage sessions AND student schedule is non-dummy for enrolled cohorts |
| **JobSpy Ops** | INTERNAL OPS ONLY / PARTIAL (product) | Scrape/refresh/cleanup/export job board | `JobSpyOpsView` + browser key | `/api/admin/jobs/{scrape,stats,refresh,cleanup-links,export}` via `require_jobs_admin` (JWT **or** key) | Real ops when key/JWT works | JWT-first client (stop expanding key form); rename away from JobSpy | **yes** | Jobs Management | Merge into Jobs Management; purge JobSpy naming |
| **Job Enrichment** | WORKING NOW (ops) / PARTIAL (auth UX) | Preview+commit enrichment CSV; review summary | `JobEnrichmentView` preview/commit guard | `…/enrichment/summary`, `import-preview`, `import-commit`, review/list | **Best bulk pattern in repo**; writes `job_enrichments` | JWT-first; approve/publish queue for student-visible packs | **yes** | Jobs Management (tab) | Keep capability; fold under Jobs Management |
| **Quiz upload** | WORKING NOW | Import quiz bank file into catalog | `QuizzesView` file upload | `POST /api/v1/admin/quiz-bank/import` (JWT) | Inserts valid rows; rejects invalid with errors | Preview/commit split; pack list/edit UI | **yes** (Quizzes) | Assessments | Keep; add preview/commit before calling it “safe bulk” |
| **Quiz assignment** | BACKEND MISSING | Assign packs/quizzes to batches/students | None in Admin | Student catalog attempt APIs only (`/api/v1/quiz/catalog/...`); no admin assign | Students can start/submit catalog quizzes if they know slug; admins cannot assign | Admin assign/publish APIs + UI | **no** | Assessments | Build later under Assessments; hide claim for now |
| **Quiz results** | BACKEND MISSING (admin) | See cohort/attempt results | None in Admin | Attempt submit exists for students; no admin results dashboard routes found | No admin results pane | Admin results/list APIs + UI | **no** | Assessments | Build later; not visible |
| **Mailing** | WORKING NOW (ops) / PARTIAL (auth UX) | Preview/test/dry-run/live job digests | `EmailStationView`; JWT roster + key for mail | `POST …/email-preview`, `…/send-digest` (+ `JOB_MAIL_ENABLED`) | Digest ops work with key; recipient pick from students | JWT-first; Brevo roster invites (planned, not this UI) | **yes** (Email Station) | Mailing | Rename; keep under Communication |
| **Activity** | WORKING NOW | Audit admin/platform actions | `ActivityView` | `GET /api/v1/admin/activity` | Real activity log list | Search/filter depth optional | **yes** | Governance | Merge under Governance |
| **Feedback** | WORKING NOW | Review student feedback | `FeedbackView` | `GET/PATCH /api/v1/admin/feedback` | List + review/notes | — | **yes** | Governance | Merge under Governance |
| **Access Control** | PARTIAL | Approve waitlist; see request activity | `AccessView` waitlist + user-activity | Waitlist GET/PATCH; `GET /user-activity` | Real gate for registration cap / `is_active` | True RBAC UI; `super_admin` SPA role (`auth.ts` collapses non-`admin` → student) | **yes** | Governance | Keep waitlist; do not overclaim “roles matrix” |
| **Bulk student import** | BACKEND MISSING | CSV/XLSX cohort onboard with preview→commit | None | None | N/A | `import-preview` + `import-commit` (+ history); JWT; commit likely `super_admin` | **no** | Students (tab) | Build before exposing; mirror enrichment pattern |
| **Manual bulk assignment** | BACKEND MISSING | Enroll many students into a batch / assign work | None (Students `batch_name` string only) | No enrollment write APIs; no assignment admin APIs | Setting `batch_name` does **not** create `BatchEnrollment` or update `seats_filled` | Enrollment CRUD (+ optional assignment APIs) | **no** | Students / Batches | Highest learning-ops gap after sessions UI |
| **Import history** | BACKEND MISSING | See past bulk imports (students/jobs/quizzes) | None | No import-jobs history API; enrichment/quiz return one-shot result only | Ephemeral toast/summary in UI | Shared import-jobs store + GET API + UI | **no** | Governance or Jobs/Assessments footer | Greenfield; not a nav item yet |

---

## 5. Auth & chrome notes (cross-cutting)

| Topic | Status | Impact |
|-------|--------|--------|
| JWT `require_admin` for learning APIs | Working | Primary path for students/batches/quiz/feedback/activity |
| Jobs `require_jobs_admin` (JWT **or** key) | Working server-side; FE prefers key | Phase rule: do not expand browser key UX |
| SPA `super_admin` mapping | Broken | `UserRole` lacks `super_admin`; mapped to student → never sees AdminPage |
| AdminShell + sidebar groups (PR #117) | Working | Preserve shell; restructure via section keys/labels/tabs, not new chrome |
| Demo seed on empty batches | Risky | KPI/batch GETs can invent cohorts — gate for production honesty |

---

## 6. API inventory snapshot (wiring)

### JWT admin (`/api/v1/admin/*`) — wired in UI

Students CRUD · metrics · monthly KPIs · activity · batches CRUD · batch insights · role-split · waitlist · user-activity · overview · quiz-bank import · feedback list/review

### JWT admin — backend only (not wired)

`POST/GET /batches/{id}/sessions` · `PATCH/DELETE /sessions/{id}`

### Student (consumption, not admin)

`GET /enrollment/me` · `GET /schedule/upcoming|deadlines|calendar` · quiz catalog attempts

### Jobs admin (`/api/admin/jobs/*`) — key-heavy UI

scrape · stats · refresh · cleanup-links · export · email-preview · send-digest · enrichment summary/review/list/detail · enrichment import-preview/commit

### Explicitly absent

Student import-preview/commit · enrollment admin CRUD · courses/tags · quiz assign/results admin · import-jobs history · admin assignment CRUD

---

## 7. Recommended agent launch order (for coordinator)

Ready for Agents A–F once this matrix is accepted:

| Agent focus (suggested) | Depends on |
|-------------------------|------------|
| A — Nav IA rename/merge (Dashboard, Students, Batches, Jobs Management, Assessments, Mailing, Governance) | This matrix |
| B — Students: enrollment writes + demote Workflow Board | Enrollment API design |
| C — Sessions UI + Live Classes dummy gate | Session clients + enrollment |
| D — Assessments: quiz preview/commit + later assign/results | Quiz import service split |
| E — Jobs Management: JWT-first, purge JobSpy labels, fold enrichment | Existing jobs APIs |
| F — Bulk student import preview/commit + import history | New APIs; mirror enrichment |

**Do not** launch Classes & Schedule as visible 8th nav in Agent A; park behind Agent C completion criteria.

---

## 8. Evidence index (primary paths)

```
src/components/pages/AdminPage.tsx
src/components/shells/AdminShell.tsx
src/components/admin/navConfig.ts
src/components/admin/sectionMeta.tsx
src/components/admin/shell/adminNavGroups.ts
src/components/admin/hooks/useAdminWorkspace.ts
src/components/admin/workflow.ts
src/components/admin/views/*View.tsx
src/lib/api.ts
src/lib/jobspy-api.ts
src/lib/auth.ts
src/components/pages/LiveClassesPage.tsx
backend/app/api/v1/admin.py
backend/app/api/v1/schedule.py
backend/app/api/v1/enrollment.py
backend/app/api/v1/feedback.py
backend/app/api/jobs.py
docs/admin-ops/CURRENT_ADMIN_AND_LEARNING_OPS_AUDIT.md
docs/admin-ops/ADMIN_INFORMATION_ARCHITECTURE.md
```

---

## 9. Stage 1 handoff

| Item | Status |
|------|--------|
| HEAD matches expected `ca9901f3…` | **Yes** |
| App source modified | **No** |
| Artifact path | `qa-artifacts/admin-product/CAPABILITY_MATRIX.md` |
| Ready for coordinator review to launch Agents A–F | **Yes** — with Classes & Schedule held back as 8th until session UI + non-dummy student consumption |
