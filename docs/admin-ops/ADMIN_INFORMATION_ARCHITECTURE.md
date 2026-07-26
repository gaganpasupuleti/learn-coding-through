# Admin Information Architecture (Phase 31A)

**Status:** Planning only (docs). No shell redesign, no app code in this document.  
**Branch:** `phase-31a-admin-ops-architecture` @ `4f64764e`  
**Chrome:** Existing `AdminShell` + `AdminPage` section pill nav (preserve; do not replace with another admin shell).

---

## 1. Purpose

Define product flows and IA for CodeQuest admin operations so later implementation slices can extend the **existing** admin workspace without inventing a second chrome, expanding browser `X-Admin-Key` usage, or shipping bulk writes without preview.

Student outcome this IA supports: admins manage real cohorts, schedules, jobs, quizzes, and access so student surfaces (especially Live Classes) stop depending on dummy/KPI-seed data.

---

## 2. Non-negotiable product rules

| Rule | Implication |
|------|-------------|
| **Preserve AdminShell** | Keep top bar, CodeQuest Admin brand, section pill/select nav, user chip, logout, `AdminHeroBar`, command palette. New areas = new `AdminSection` keys + views inside current shell. |
| **JWT admin authorization primary** | Prefer `Authorization: Bearer` + `require_admin` (`ADMIN` / `SUPER_ADMIN`). Do **not** expand browser storage or UI for `X-Admin-Key` / `ADMIN_JOB_KEY`. Legacy key paths on jobs may remain server-side for ops scripts; new admin product flows use JWT. |
| **Bulk import = preview then commit** | Every bulk write (students, enrichment, quiz packs, challenges, etc.) has a dry-run **preview** step and an explicit **commit** step. Preview never mutates durable data. |
| **Live Classes → enrolled-batch data** | Target: student Live Classes / calendar consume `ClassSession` rows for batches the student is enrolled in (`/api/v1/schedule/upcoming` and related). Admin Classes & Schedule is the source of truth. Dummy/KPI-seed blending (`student-dashboard-dummy`) is a temporary fallback to retire, not a product path. |

---

## 3. Current chrome (grounding)

Inspected in worktree:

| Piece | Path | Role |
|-------|------|------|
| Shell | `src/components/shells/AdminShell.tsx` | Topbar + optional section pill nav |
| Page host | `src/components/pages/AdminPage.tsx` | Wires shell ↔ workspace ↔ views |
| Nav keys | `src/components/admin/navConfig.tsx` | Current section list |
| Section type | `src/components/admin/types.ts` | `AdminSection` union |
| Data hook | `src/components/admin/hooks/useAdminWorkspace.ts` | Loads JWT-backed admin APIs |
| Backend gate | `backend/app/api/deps.py` → `require_admin` | JWT admin role |
| Jobs gate (legacy dual) | `require_jobs_admin` | JWT **or** `X-Admin-Key` — do not expand client key UX |

### 3.1 Current nav → target area mapping

| Current `AdminSection` | Label today | Target IA area | Existence |
|------------------------|-------------|----------------|-----------|
| `dashboard` | Dashboard | Dashboard | Partial |
| `board` | Workflow Board | *(supporting; keep under Students workflow, not a top-level required area)* | Partial |
| `students` | Students | Students | Partial |
| — | — | Bulk Student Import | Greenfield |
| `classes` (batches pane) | Classes | Batches | Partial |
| — | — | Courses and Tags | Greenfield |
| `classes` (sessions missing in UI) | Classes | Classes and Schedule | Partial API / thin UI |
| — | — | Assignments | Greenfield (student demo only) |
| — | — | Coding Challenge Library | Greenfield |
| `jobspy-ops` | JobSpy Ops | Jobs Pipeline | Partial (key-heavy UX) |
| `job-enrichment` | Job Enrichment | JD Enrichment Review | Partial (preview/commit exist; key UX) |
| — | — | Job Families and Levels | Greenfield UI (taxonomy docs exist) |
| `quizzes` | Quizzes | Quiz Packs | Partial (direct import, no preview/commit) |
| `email-station` | Email Station | Mailing Portal | Partial (key-heavy UX) |
| — | — | Import and Pipeline History | Greenfield |
| `activity` + `access` (+ `feedback`) | Activity / Access Control / Feedback | Activity and Access Control | Partial |

**Target nav principle:** Add/rename section pills inside AdminShell only as needed; keep count scannable (group secondary tools under parent areas with in-page tabs rather than unbounded top-level pills). Suggested primary pills (implementation may phase rename):

1. Dashboard  
2. Students *(directory + workflow board + bulk import entry)*  
3. Batches  
4. Classes & Schedule  
5. Courses & Tags  
6. Assignments  
7. Challenges  
8. Jobs Pipeline  
9. JD Enrichment  
10. Job Families  
11. Quiz Packs  
12. Mailing  
13. Import History  
14. Activity & Access  

Exact labels can stay close to today’s names during migration; this list is the IA target, not a visual redesign brief.

---

## 4. Cross-cutting UX patterns

Apply to every area unless noted:

| Pattern | Behavior |
|---------|----------|
| **List** | Filterable table/cards in left/main pane; selection drives detail |
| **Detail** | Read-focused pane or drawer; shows status + last mutation |
| **Create/edit** | Form in shell content (existing 3-pane pattern is fine) |
| **Preview** | Validation result only; row counts, errors, sample rows; no persist |
| **Commit/publish** | Explicit confirmation; writes + admin activity log entry |
| **Empty** | Dashed empty state + primary CTA |
| **Loading** | Disable primary actions; skeleton or pane spinner (existing `isLoading`) |
| **Error** | Inline + toast; keep last good data when safe |
| **Success** | Toast + refresh list/detail; clear preview buffer after commit |

**Permission baseline:** JWT user with `role ∈ {admin, super_admin}` unless an area documents a stricter `super_admin` requirement.

---

## 5. Area catalog

For each area: goal, views/actions, states, API contract, permission, existence.

---

### 5.1 Dashboard

**Existence:** Partial — `DashboardView` + `/api/v1/admin/overview`, `/metrics`, `/kpis/monthly`, slicers, charts.

| Field | Spec |
|-------|------|
| **Primary user goal** | See platform health and jump to the next ops task (students, waitlist, jobs, batches). |
| **List view** | KPI tiles + activity/user-activity charts; slicers by year/quarter/mentor/batch/student. |
| **Detail view** | Drill via slicer scope summary (not a single-entity page). Optional deep-link into Students/Batches/Jobs. |
| **Create/edit** | None (read-only). |
| **Preview** | N/A. |
| **Commit/publish** | N/A. |
| **Empty / loading / error / success** | Empty: zero metrics with “no data in range”. Loading: chart skeletons. Error: banner if overview/metrics fail. Success: soft refresh after command-palette “Refresh Data”. |
| **Required API contract** | `GET /api/v1/admin/overview`, `GET /metrics`, `GET /kpis/monthly`, `GET /activity`, `GET /user-activity`, `GET /role-split-insights`, `GET /batches`, `GET /students` (scoped). JWT. |
| **Permission** | `require_admin`. |

---

### 5.2 Students

**Existence:** Partial — `StudentsView` + CRUD on `/api/v1/admin/students`; Workflow Board (`BoardView`) is a stage overlay (localStorage stages).

| Field | Spec |
|-------|------|
| **Primary user goal** | Find, create, edit, deactivate students; assign batch/cohort context; triage workflow stages. |
| **List view** | Directory search + active filter; workflow board columns (new / enrolled / in_progress / needs_attention). |
| **Detail view** | Selected student: role, batch, XP, active flag, workflow stage. |
| **Create/edit** | Create form + edit selected student (`POST` / `PATCH`). Delete with confirm. |
| **Preview** | Soft preview of batch reassignment impact (seat fill, enrollment role) before save — target; today save is immediate. |
| **Commit/publish** | Persist student fields; log `admin_activity`. Batch enrollment changes should be explicit commits. |
| **Empty / loading / error / success** | Empty: “No students” + Load/Create. Loading: disable Load/Save. Error: toast on API failure. Success: toast + list refresh. |
| **Required API contract** | `GET/POST /api/v1/admin/students`, `GET/PATCH/DELETE /api/v1/admin/students/{id}` (+ future enrollment endpoints if batch assignment leaves student payload). JWT. |
| **Permission** | `require_admin`. |

---

### 5.3 Bulk Student Import

**Existence:** Greenfield — single-student create only today. Must follow preview → commit (mirror JD enrichment pattern, but JWT-only).

| Field | Spec |
|-------|------|
| **Primary user goal** | Onboard a cohort from CSV/XLSX without one-by-one creates; catch bad rows before write. |
| **List view** | Recent import jobs for this area (or link into Import History). |
| **Detail view** | Last preview report: valid/invalid row counts, sample valid rows, per-row errors. |
| **Create/edit** | Upload file + column mapping (email, full_name, batch_id/name, role, temp password policy). |
| **Preview** | `POST …/students/import-preview` — validate only; return row errors; **no DB writes**. |
| **Commit/publish** | `POST …/students/import-commit` with confirm phrase; create users + enrollments; write activity + import history. Block re-commit until fresh preview. |
| **Empty / loading / error / success** | Empty: upload CTA. Loading: preview/commit spinners. Error: auth/validation/server. Success: inserted/skipped/rejected summary. |
| **Required API contract** | `POST /api/v1/admin/students/import-preview`, `POST /api/v1/admin/students/import-commit`, `GET /api/v1/admin/import-jobs?type=students` (shared history). JWT only. |
| **Permission** | Preview: `require_admin`. **Commit (destructive bulk import): `super_admin`.** Roster invites via **Brevo**. |

---

### 5.4 Batches

**Existence:** Partial — batch list/create/edit/delete in `ClassesView`; APIs under `/api/v1/admin/batches`.

| Field | Spec |
|-------|------|
| **Primary user goal** | Maintain learning cohorts (name, track, schedule meta, seats, mode, mentor). |
| **List view** | Batches list with seats filled/total, mode, days/time. |
| **Detail view** | Batch meta + roster via insights; link to Classes & Schedule for sessions. |
| **Create/edit** | Create/edit form (existing fields: name, track, days, time_ist, mode, seats_total, start_date). |
| **Preview** | Optional seat-overfill warning before save when reducing `seats_total`. |
| **Commit/publish** | `POST/PATCH/DELETE` batch; activity log. |
| **Empty / loading / error / success** | Empty: “No batches”. Loading: disable Create/Save/Delete. Error: toast. Success: toast + select new/updated batch. |
| **Required API contract** | `GET/POST /api/v1/admin/batches`, `PATCH/DELETE /api/v1/admin/batches/{id}`, `GET …/batches/{id}/insights`. JWT. |
| **Permission** | `require_admin`. |

---

### 5.5 Courses and Tags

**Existence:** Greenfield as admin product area. Catalog pieces exist elsewhere (roadmap stages, quiz catalog, project catalog) but no unified admin Courses/Tags workspace.

| Field | Spec |
|-------|------|
| **Primary user goal** | Curate course/track labels and tags used to filter batches, assignments, challenges, and quizzes. |
| **List view** | Courses (or tracks) + tag vocabulary. |
| **Detail view** | Course: linked batches, tags, publish state. Tag: usage counts. |
| **Create/edit** | CRUD course + tag; attach tags to courses. |
| **Preview** | Preview tag rename/merge impact (affected entity counts). |
| **Commit/publish** | Publish course/tag changes; soft-delete unused tags. |
| **Empty / loading / error / success** | Empty vocab CTA. Loading on save. Error on conflict (duplicate slug). Success toast. |
| **Required API contract** | Target: `GET/POST /api/v1/admin/courses`, `PATCH/DELETE /api/v1/admin/courses/{id}`, `GET/POST /api/v1/admin/tags`, tag attach/detach endpoints. JWT. |
| **Permission** | `require_admin`. |

---

### 5.6 Classes and Schedule

**Existence:** Partial — backend session CRUD exists (`/api/v1/admin/batches/{id}/sessions`, `/sessions/{id}`); student `GET /api/v1/schedule/upcoming` exists; **admin UI does not manage sessions**; student Live Classes still blends dummy sessions.

| Field | Spec |
|-------|------|
| **Primary user goal** | Schedule real class sessions for enrolled batches so students see live schedule (replace dummy Live Classes). |
| **List view** | Sessions for selected batch (date, time, title, topic, status). Calendar/list toggle optional later. |
| **Detail view** | Session detail + attendance summary hooks (insights already expose attendance pie). |
| **Create/edit** | Create/edit session (title, topic, session_date, start_time, end_time, status). |
| **Preview** | Conflict preview (overlap within batch) before save — target. |
| **Commit/publish** | Persist session; status transitions. **First release:** admin manually sets `scheduled → live → completed` (or cancel). No cron auto-promote in v1. Publishing a session makes it visible to enrolled students via schedule APIs. |
| **Empty / loading / error / success** | Empty: “No sessions for this batch” + Create. Loading: session fetch spinner. Error: 404 batch/session. Success: list refresh; student Live Classes shows row without dummy blend when enrollment+sessions exist. |
| **Required API contract** | Admin: `GET/POST /api/v1/admin/batches/{batch_id}/sessions`, `PATCH/DELETE /api/v1/admin/sessions/{session_id}`. Student read (out of admin UI but IA target): `GET /api/v1/schedule/upcoming`, enrollment APIs. JWT admin for writes. |
| **Permission** | `require_admin` for writes; students read own enrolled-batch sessions only. |

**IA note:** Keep Batches and Classes & Schedule adjacent in nav (or tabs under one “Classes” parent) because current UI already co-locates them; sessions must become first-class, not a future footnote.

---

### 5.7 Assignments

**Existence:** Greenfield for admin — student `AssignmentsPage` uses demo/HackerRank panel data (`assignment-demo-data`), not admin-managed entities.

| Field | Spec |
|-------|------|
| **Primary user goal** | Assign work (quiz, coding, project, external link) to a batch or student set with due dates. |
| **List view** | Assignments by batch/status/due window. |
| **Detail view** | Prompt, due date, linked challenge/quiz, completion counts. |
| **Create/edit** | Create from library item or URL; edit due date / visibility. |
| **Preview** | Preview student-facing card + who would receive it (batch roster count). |
| **Commit/publish** | Publish assignment → visible to enrolled students; unpublish hides. |
| **Empty / loading / error / success** | Empty library CTA. Loading on publish. Error if due date invalid. Success with recipient count. |
| **Required API contract** | Target: `GET/POST /api/v1/admin/assignments`, `GET/PATCH /api/v1/admin/assignments/{id}`, `POST …/publish`, `POST …/unpublish`. JWT. |
| **Permission** | `require_admin`. |

---

### 5.8 Coding Challenge Library

**Existence:** Greenfield as admin library — practice engines exist for students; no admin CRUD section in AdminShell.

| Field | Spec |
|-------|------|
| **Primary user goal** | Maintain reusable coding/SQL challenges that Assignments and practice can reference. |
| **List view** | Challenges by language (**Python** / **JavaScript** v1), difficulty, tag, publish state. |
| **Detail view** | Prompt, starter, tests/expected output, tags, usage. |
| **Create/edit** | Form or JSON/YAML import for challenge definition. |
| **Preview** | Run harness dry-run / schema validate without publishing; for bulk file import use import-preview. |
| **Commit/publish** | Publish to catalog; bulk import-commit for packs of challenges. |
| **Empty / loading / error / success** | Empty catalog CTA. Loading on validate. Error on failing tests. Success publish toast. |
| **Required API contract** | Target: `GET/POST /api/v1/admin/challenges`, `PATCH /api/v1/admin/challenges/{id}`, `POST …/import-preview`, `POST …/import-commit`, `POST …/{id}/publish`. JWT. |
| **Permission** | `require_admin`. |

---

### 5.9 Jobs Pipeline

**Existence:** Partial — `JobSpyOpsView` (scrape, stats, refresh, cleanup, export). Client currently prompts for `X-Admin-Key`; backend also accepts JWT admin via `require_jobs_admin`.

| Field | Spec |
|-------|------|
| **Primary user goal** | Operate job ingest: scrape/refresh, inspect stats, cleanup dead links, export. |
| **List view** | Latest jobs / scrape summary / role breakdown. |
| **Detail view** | Job row detail (title, company, link health, enrichment status). |
| **Create/edit** | Trigger scrape/refresh parameters (sites, terms, limits) — ops actions, not job authoring. |
| **Preview** | Dry-run scrape plan / email digest already has preview sibling in Mailing; cleanup can preview counts. |
| **Commit/publish** | Execute scrape/refresh/cleanup; export download. |
| **Empty / loading / error / success** | Empty board when no jobs. Loading long-running scrape. Error: 403 → prompt JWT admin re-login (not new key UI). Success: summary toast. |
| **Required API contract** | Existing `/api/admin/jobs/scrape|stats|refresh|cleanup-links|export` (+ related). **Product target:** call with JWT admin; stop expanding browser admin-key capture. |
| **Permission** | JWT `require_admin` (preferred). Legacy key remains for non-browser ops only. |

---

### 5.10 JD Enrichment Review

**Existence:** Partial — `JobEnrichmentView` with summary + CSV **import-preview** + **import-commit** (correct bulk pattern). Still keyed off browser admin key UX; review list APIs exist (`/enrichment/review`, `/enrichment/{job_id}`).

| Field | Spec |
|-------|------|
| **Primary user goal** | Review enrichment quality and safely import enrichment CSVs into `job_enrichments`. |
| **List view** | Enrichment review queue + summary stats. |
| **Detail view** | Per-job enrichment fields, role family/level, manual-review flag. |
| **Create/edit** | Manual field edits (target) + CSV upload path (exists). |
| **Preview** | `POST /api/admin/jobs/enrichment/import-preview` — validate only. |
| **Commit/publish** | `POST …/import-commit` with confirm text; refresh summary; clear preview buffer. Student-visible overlays require later **approve** → `APPROVED` only. |
| **Empty / loading / error / success** | Empty: no enrichment rows. Loading: summary/preview/commit. Error: auth/validation. Success: commit result counts. |
| **Required API contract** | `GET …/enrichment/summary`, `GET …/enrichment/review`, `GET …/enrichment`, `GET …/enrichment/{job_id}`, `POST …/import-preview`, `POST …/import-commit`. Prefer JWT; do not add more key UI. Schema docs: `docs/jobs/JOB_ENRICHMENT_IMPORT_SCHEMA.md`. |
| **Permission** | JWT admin preferred (`require_jobs_admin` today). |

---

### 5.11 Job Families and Levels

**Existence:** Greenfield admin UI — taxonomy documented (`docs/jobs/JOB_ROLE_ID_MODEL.md`, `FRESHER_ROLE_FAMILY_CATALOG.md`); classifier/seed exist; no AdminShell section for editing families/levels.

| Field | Spec |
|-------|------|
| **Primary user goal** | Maintain role family + level IDs used by scrape terms, enrichment, and quiz packs. |
| **List view** | Families with level rows (fresher/entry/experienced). |
| **Detail view** | Keywords, JobSpy terms, classifier order, status. |
| **Create/edit** | Add/edit family/level; reorder classifier priority. |
| **Preview** | Preview classifier impact sample (N job titles) before publish. |
| **Commit/publish** | Publish taxonomy version; invalid drafts stay unpublished. |
| **Empty / loading / error / success** | Empty seed CTA. Loading on classify preview. Error on duplicate role IDs. Success publish toast. |
| **Required API contract** | Target: `GET/POST /api/v1/admin/job-families`, `PATCH …/{id}`, `GET/POST …/levels`, `POST …/preview-classify`, `POST …/publish`. JWT. Read-only may reuse existing roles endpoints until write APIs land. |
| **Permission** | `require_admin` (publish may be `super_admin`). |

---

### 5.12 Quiz Packs

**Existence:** Partial — `QuizzesView` uploads to `POST /api/v1/admin/quiz-bank/import` (JWT) in one shot. Pack schema for jobs prep: `docs/jobs/QUIZ_PACK_IMPORT_SCHEMA.md` (design). Needs split into preview/commit and pack listing.

| Field | Spec |
|-------|------|
| **Primary user goal** | Import and manage quiz packs/questions linked to roles/levels without silent bad rows. |
| **List view** | Packs by `quiz_pack_id` / role / week; question counts. |
| **Detail view** | Pack metadata + question sample; rejection history. |
| **Create/edit** | Upload CSV/XLSX; optional single-question edit later. |
| **Preview** | `POST /api/v1/admin/quiz-bank/import-preview` (target) — validate rows only. |
| **Commit/publish** | `POST …/import-commit` (target; replace direct insert). Publish pack visibility to students only when **APPROVED**. Existing `active` packs may remain as **legacy**; **all new publication requires approval**. |
| **Empty / loading / error / success** | Empty import CTA + column help. Loading upload. Error row-level list. Success inserted/rejected summary. |
| **Required API contract** | Today: `POST /api/v1/admin/quiz-bank/import`. Target: preview + commit + `GET /api/v1/admin/quiz-packs`. JWT. |
| **Permission** | `require_admin`. |

---

### 5.13 Mailing Portal

**Existence:** Partial — `EmailStationView` (digest preview + send modes). Uses admin-key UX today; APIs under `/api/admin/jobs/email-preview` and `/send-digest`.

| Field | Spec |
|-------|------|
| **Primary user goal** | Preview and send job digests / ops mail without accidental live sends. |
| **List view** | Recent send attempts (target via Import/Pipeline History or local mail log). |
| **Detail view** | Preview HTML/text, recipient count, job IDs included. |
| **Create/edit** | Select mode (`dry_run` / `test` / `live`), job IDs, audience filters. |
| **Preview** | `POST /api/admin/jobs/email-preview` (required before live). |
| **Commit/publish** | `POST …/send-digest` with mode gate; live requires prior preview in-session. |
| **Empty / loading / error / success** | Empty: no jobs to mail. Loading preview/send. Error: 403 → JWT admin login. Success: digests sent / dry-run OK. |
| **Required API contract** | Existing email-preview + send-digest. Prefer JWT. Do not expand key fields. |
| **Permission** | JWT admin for preview/test/dry_run; **live send requires `super_admin`**. |

---

### 5.14 Import and Pipeline History

**Existence:** Greenfield — enrichment and quiz imports leave little durable UI history; activity log is action-string only.

| Field | Spec |
|-------|------|
| **Primary user goal** | Audit all bulk imports and pipeline runs (students, enrichment, quiz packs, challenges, scrapes). |
| **List view** | Jobs table: type, actor, started/finished, status, counts. |
| **Detail view** | Per-job validation summary, error download, commit payload hash. |
| **Create/edit** | N/A (system-written). Optional “retry preview” deep-link. |
| **Preview** | Re-open stored preview artifact (read-only). |
| **Commit/publish** | N/A from this screen (commits happen in source areas); may expose “mark reviewed”. |
| **Empty / loading / error / success** | Empty: “No imports yet”. Loading list. Error fetch banner. Success N/A. |
| **Required API contract** | Target: `GET /api/v1/admin/import-jobs`, `GET /api/v1/admin/import-jobs/{id}`, `GET …/{id}/errors`. JWT. Pipeline runs may also append scrape/refresh entries. |
| **Permission** | `require_admin`. |

---

### 5.15 Activity and Access Control

**Existence:** Partial — `ActivityView` (admin activity), `AccessView` (waitlist + user activity), `FeedbackView` (student feedback review). Combine under one IA area with tabs.

| Field | Spec |
|-------|------|
| **Primary user goal** | Audit admin actions, control registration waitlist, inspect user activity, triage feedback. |
| **List view** | Tabs: Admin activity · Waitlist · User activity · Feedback. |
| **Detail view** | Activity entry details; waitlist entry; feedback thread/body. |
| **Create/edit** | Waitlist status transitions; feedback review status; no free-form admin role editor in v1 unless already present. |
| **Preview** | Preview waitlist approve impact (capacity vs 1500-user cap messaging already in UI). |
| **Commit/publish** | Patch waitlist status; patch feedback review; all logged. |
| **Empty / loading / error / success** | Empty per tab. Loading shared workspace flag. Error toast. Success status badge update. |
| **Required API contract** | `GET /api/v1/admin/activity`, `GET/PATCH /registration-waitlist`, `GET /user-activity`, `GET/PATCH /api/v1/admin/feedback` (existing feedback routes). JWT. |
| **Permission** | `require_admin`; reject/approve waitlist may be `super_admin` later. |

---

## 6. Existence summary (code inspection)

| Area | UI in AdminShell | Backend today | Verdict |
|------|------------------|---------------|---------|
| Dashboard | Yes | Yes | **Partial** |
| Students | Yes (+ Workflow Board) | Yes CRUD | **Partial** |
| Bulk Student Import | No | No preview/commit | **Greenfield** |
| Batches | Yes (in Classes) | Yes CRUD + insights | **Partial** |
| Courses and Tags | No | No dedicated admin API | **Greenfield** |
| Classes and Schedule | Batch UI only | Session CRUD + student upcoming | **Partial** (wire UI; retire student dummy) |
| Assignments | No | No admin assignment API | **Greenfield** |
| Coding Challenge Library | No | Practice engines only | **Greenfield** |
| Jobs Pipeline | Yes (JobSpy Ops) | Yes (`/api/admin/jobs/*`) | **Partial** (JWT-first cleanup) |
| JD Enrichment Review | Yes | Yes preview/commit + review | **Partial** (JWT-first cleanup) |
| Job Families and Levels | No | Taxonomy/docs + classifier | **Greenfield UI** |
| Quiz Packs | Yes (direct import) | Direct import only | **Partial** (add preview/commit + list) |
| Mailing Portal | Yes (Email Station) | Preview + send | **Partial** (JWT-first cleanup) |
| Import and Pipeline History | No | Scattered logs only | **Greenfield** |
| Activity and Access Control | Yes (split sections) | Yes | **Partial** (consolidate IA) |

---

## 7. Auth migration stance (browser)

1. **Primary:** Admin session JWT already used by `useAdminWorkspace` and quiz bank import.  
2. **Jobs/enrichment/email:** Backend already accepts JWT admin via `require_jobs_admin`. Product work should switch client calls to JWT and **remove or freeze** expansion of `cq_jobs_admin_key` / key input fields.  
3. **Do not** add new pages that teach admins to paste `ADMIN_JOB_KEY` into the browser.  
4. Server-side key auth may remain for CLI/cron; out of AdminShell product scope.

---

## 8. Live Classes data ownership

```
Admin: Classes & Schedule  →  ClassSession rows on LearningBatch
        ↓
Student enrollment (BatchEnrollment)
        ↓
Student: GET /api/v1/schedule/upcoming  →  Live Classes / Calendar
```

**Target:** When a student has enrollment + scheduled sessions, UI must show those rows without KPI-demo dummy blend. Dummy helpers remain only for local demo accounts until explicitly removed in a later slice.

---

## 9. Bulk import standard (all pack importers)

```
Upload → Preview (validate, report, no writes)
      → Operator confirms
      → Commit (writes + import_jobs row + admin_activity)
      → Preview buffer invalidated (no repeat-commit without new preview)
```

Reference implementation to copy: JD Enrichment (`import-preview` / `import-commit` + confirm phrase + `previewedSinceCommit` guard). Quiz bank and student bulk must converge to this shape; do not add new one-shot import endpoints for product UI.

---

## 10. Out of scope for this document

- Redesigning AdminShell visuals or replacing pill nav with a sidebar shell  
- Frontend component implementation  
- Expanding `X-Admin-Key` browser UX  
- Student engine rewrites (SQL/code/typing/Power BI)  
- Push/merge/PR mechanics  

---

## 11. Suggested implementation order (planning hint)

1. Classes & Schedule UI on existing session APIs + student Live Classes dummy retirement  
2. JWT-first Jobs / Enrichment / Mailing (no new key UI)  
3. Quiz Packs preview/commit + Import History foundation  
4. Bulk Student Import  
5. Job Families admin UI  
6. Courses/Tags, Assignments, Coding Challenge Library  

---

*End of ADMIN_INFORMATION_ARCHITECTURE.md*
