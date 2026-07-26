# Phase 31A — Master Implementation Plan (Admin / Ops Architecture)

**Status:** Planning synthesis — docs only. No app code, migrations, deps, commits, or production DB access in this phase.  
**Branch:** `phase-31a-admin-ops-architecture`  
**Base SHA (learn-coding-through `origin/main`):** `4f64764e732b2adcd1cd05302ff95e4e27bad4e8`  
**Jobs-ops path:** `C:\Users\Admin\Downloads\codequest-jobs-ops`  
**Jobs-ops SHA:** `3ac1e3dce733288a548e68ff7df3b75b4bdf6c97`  
**Written:** 2026-07-26  
**Chrome constraint:** Preserve existing `AdminShell`; JWT admin primary; do not expand browser-stored admin-key usage.

### Sibling inputs (already written — do not re-audit)

| Doc | Role |
|-----|------|
| [CURRENT_ADMIN_AND_LEARNING_OPS_AUDIT.md](./CURRENT_ADMIN_AND_LEARNING_OPS_AUDIT.md) | Agent A — what admin/learning ops work today |
| [JOBS_REPOSITORY_BOUNDARY_AND_PIPELINE.md](./JOBS_REPOSITORY_BOUNDARY_AND_PIPELINE.md) | Agent B — repo ownership + dual-write conflict |
| [PROPOSED_SCHEMA_AND_ERD.md](./PROPOSED_SCHEMA_AND_ERD.md) | Agent C — schema additions + ERD |
| [ADMIN_INFORMATION_ARCHITECTURE.md](./ADMIN_INFORMATION_ARCHITECTURE.md) | Agent D — 15 admin areas under AdminShell |
| [WORKFLOWS_RISKS_AND_TEST_MATRIX.md](./WORKFLOWS_RISKS_AND_TEST_MATRIX.md) | Agent E — workflows, risks R1–R20, output proofs |

---

## 1. Current-state summary

### 1.1 What works (real, JWT or dual-auth)

| Capability | Evidence |
|------------|----------|
| AdminShell + section pill nav + workspace load | `AdminPage` / `AdminShell` / `useAdminWorkspace` |
| JWT student CRUD (soft-delete) | `GET/POST/PATCH/DELETE /api/v1/admin/students` |
| JWT batch CRUD + class insights | `/api/v1/admin/batches*` |
| Class-session CRUD **backend** | `/batches/{id}/sessions`, `/sessions/{id}` — **no admin UI** |
| Quiz bank one-shot import (JWT) | `POST /api/v1/admin/quiz-bank/import` |
| Registration waitlist approve/reject | AccessView + waitlist APIs |
| Metrics / overview / activity / feedback | Admin dashboard APIs |
| JobSpy scrape/refresh/cleanup/export | `/api/admin/jobs/*` via `require_jobs_admin` |
| Enrichment CSV import-preview + import-commit | JobEnrichmentView pattern (correct bulk shape) |
| Job digest email preview / test / dry_run / live | EmailStationView + `job_email` |
| Student Job Board (active scrapes) | `GET /api/jobs*` — gated by `link_status`, not enrichment approval |
| Code executor service | `/api/v1/execute` + `backend/executors/*` (unwired to assignments) |
| Student schedule reads | `/api/v1/schedule/*` for enrolled batches (`scheduled` only) |

### 1.2 What is dummy, client-only, or incomplete

| Gap | Reality today |
|-----|---------------|
| Batch enrollments | Model + demo seed + insights read; **no admin enrollment CRUD** |
| Class sessions in Admin UI | Backend complete; **zero frontend clients** |
| Live Classes Join | UI requires `status === 'live'`; DB has no `live`; dummy blend fills empty schedules |
| Workflow Board | `localStorage` stages + free-text `batch_name` heuristics |
| Learning-ops demo seed | Auto-creates 2 batches + enroll enrollments when batches empty |
| Dashboard KPI blend | May invent catalog quiz/project counts client-side |
| `User.batch_name` | Denormalized string — **not** `BatchEnrollment` |
| `super_admin` SPA | Auth maps non-`admin` → student; App gate is `role === 'admin'` only |
| Jobs / Email Station auth UX | Browser `X-Admin-Key` preferred though JWT already accepted |
| Enrichment approval | Fields exist; **no approve/reject HTTP**; student board ignores `approved_status` |
| Quiz packs | `active` boolean only; generators set active immediately; no version/approval |
| jobs-ops dual-write | Writes same Postgres as main via `CODEQUEST_DATABASE_URL` |
| Coding assignments / HackerRank panel | Demo data + `localStorage` submissions + keyword “judge” |
| Bulk student Excel | Does not exist |
| Mail templates / campaigns / delivery events | Digest-only; no persisted campaign model |
| Pipeline manifests | Not emitted by jobs-ops; incomplete lineage on scrape runs |

### 1.3 Critical audit findings (must drive sequencing)

From Agent A: enrollments lack admin CRUD; class-session APIs exist with no UI; workflow board localStorage; demo seed; JWT preferred but jobs/email use X-Admin-Key; `super_admin` SPA collapse.  
From Agent B: jobs-ops dual-writes same Postgres; duplicate engines; `approved_status` unused as student gate; quiz packs activate without approval; no pipeline manifests.  
From Agent C: proposed tables for import/courses/timetable/coding/pipeline/mail; add `live` status.  
From Agent D: 15 admin areas IA under existing AdminShell.  
From Agent E: R1 dual-write; R3–R4 bulk import; R6 live status; R9 HackerRank localStorage; R15–R16 mail/admin-key.

---

## 2. Confirmed gaps

Prioritized for Phase 31 follow-ons (architecture freeze — not redesign AdminShell).

### P0 — blocks trustworthy ops

1. **Enrollment CRUD** (API + UI) + keep `seats_filled` consistent; stop treating `User.batch_name` as enrollment.  
2. **Class session admin UI** on existing endpoints + add `live` / meeting / recording fields.  
3. **Retire Live Classes dummy blend** for enrolled students with real sessions.  
4. **jobs-ops dual-write → versioned manifest / signed ingest** (R1).  
5. **Enrichment approve/reject API + gate student-visible overlays** on `APPROVED`.  
6. **Quiz pack version + publication/approval** before student readiness.  
7. **Bulk student import** preview/commit, idempotent on normalized email + `batch_code`.  
8. **JWT-first jobs/enrichment/email** — freeze/remove expansion of browser admin-key UX.  
9. **Replace HackerRank localStorage** with persistent backend judge submissions.  
10. **`super_admin` SPA mapping** so JWT-capable admins see AdminPage.

### P1 — product completeness

11. Courses / modules / tags + timetable slots.  
12. Coding assignment + challenge library schema and admin UI.  
13. Job readiness quiz attempt persistence (`quiz_pack_attempts`).  
14. Mailing Portal V2 (templates, campaigns, targeting, delivery events, one renderer).  
15. Import / pipeline history UI.  
16. Gate or disable learning-ops demo seed outside dev.  
17. Align Workflow Board with server enrollment state (or mark client-only).

### P2 — hygiene

18. Batch delete cascade warning; mentor reassignment UI.  
19. Quiz bank list/edit beyond import; preview/commit for quiz bank.  
20. Unify `ingest_profile` vocabulary (profile keys vs family slugs).  
21. Deduplicate enrichment/quiz rule engines across repos (single versioned package).

---

## 3. Repository responsibility matrix

Legend: **Own** = create/evolve · **Consume** = read or ingest only · **Forbidden**.

| Responsibility | learn-coding-through | codequest-jobs-ops |
|----------------|----------------------|--------------------|
| Alembic schema / migrations | **Own** | Forbidden |
| Users, batches, enrollments, attempts, approval | **Own** | Forbidden |
| Admin UI (AdminShell) + student product UI | **Own** | Forbidden |
| Student Job Board APIs | **Own** | Forbidden |
| JobSpy Ops / Enrichment / Mailing admin surfaces | **Own** | Forbidden |
| Publish enrichments & quiz packs to students | **Own** | Forbidden to publish |
| Taxonomy ID SoT (`job_role_seed`, `docs/jobs/*`) | **Own** | Consume / mirror |
| Scrape / normalize / link-check at scale | Prefer retire after cutover | **Own** |
| Enrichment generation (rules-vN) | Import/approve only | **Own** generation |
| Quiz pack content generation | Import/approve only | **Own** generation |
| Versioned pipeline manifests + artifacts | Validate & store | **Emit** every run |
| Production DB writes for jobs rows | **Own** via signed ingest | **Forbidden** direct |
| Local scraper scratch DB (`naukri_scraper`) | N/A | **Own** (non-student) |
| Internal `job_posts` portal | **Own** | Out of scope |

**Communication contract (mandatory):** versioned manifest and/or signed ingest API owned by learn-coding-through — **not** independent writes to the same production Postgres.  
Current sister `sync_contract.md` documents shared-DB writes; that is **debt to rewrite**, not architecture to preserve. See [JOBS_REPOSITORY_BOUNDARY_AND_PIPELINE.md](./JOBS_REPOSITORY_BOUNDARY_AND_PIPELINE.md) §7.

---

## 4. Approved target architecture

### 4.1 Mandatory decisions (applied; no override)

Evidence does **not** justify overriding these — dual-write and missing gates make them more urgent.  
**Approved defaults (Phase 31A freeze):**

| Decision | Application |
|----------|-------------|
| learn-coding-through is SoT / sole production publisher | Users, batches, attempts, approval, admin UI, student Job Board; **only** main publishes to production Postgres and students |
| codequest-jobs-ops is ops producer | Scrape → enrich → quiz artifacts as **versioned manifests or signed API payloads**; never a second student platform |
| No dual writes to production Postgres | jobs-ops **must not** write production Postgres; ingest lands staged then admin-approved |
| Preserve scrape ↔ enrichment | `scraped_jobs` immutable by enrichment; overlays in `job_enrichments` |
| Preserve AdminShell | New areas = new `AdminSection` keys / in-page tabs |
| Real Live Classes data | Enrolled-batch `ClassSession` rows; retire dummy for real enrollments |
| Live class status (v1) | **Manually controlled by admin** (`scheduled → live → completed`); no cron auto-promote in first release |
| Persistent coding submissions | Backend judge + DB rows; ignore client localStorage |
| Coding judge languages (v1) | Allow-list: **Python** and **JavaScript** only |
| Student-visible enrichment & quiz packs | Only **APPROVED** enrichment overlays and quiz-pack records are student-visible |
| Quiz pack legacy vs new | Existing `active` packs may remain as **legacy** content; **all new publication requires approval** |
| Bulk import preview ≠ commit | Idempotent commit on normalized email + `batch_code` |
| Roster invites | **Brevo** is the initial student invite provider |
| Destructive bulk import + live mail | Require **`super_admin`** (preview/dry_run/test may stay `admin`) |
| Mail: HTML + plain text | One backend renderer for preview and send |
| JWT admin primary | Do not expand browser-stored admin-key usage |

### 4.2 Target jobs pipeline

```text
[codequest-jobs-ops]
  scrape → normalize → link check → enrich (rules-vN) → quiz gen (gen-vN)
  → VERSIONED MANIFEST + artifacts (CSV/JSON)
           │ signed HTTPS / CI artifact
           ▼
[learn-coding-through ingest API]
  validate schema + taxonomy + hashes → stage (not student-visible)
  admin preview / approve
       ├─ scraped_jobs upsert
       ├─ job_enrichments upsert (approval required for student overlay)
       └─ quiz_packs versioned; publish only when APPROVED
           ▼
[Student Job Board + readiness]
  active scrapes + APPROVED enrichment overlay + approved pack attempts
```

### 4.3 Target learning / class pipeline

```text
Course → Module → Batch (batch_code) → Timetable slots
      → ClassSession (scheduled → live → completed)
      → BatchEnrollment gates student schedule / Join / recording
```

### 4.4 Target coding judge pipeline

```text
Challenge library → test cases (sample|hidden) → batch assignment
  → Run (sample only) → Submit (hidden judge) → persisted submission → admin matrix
```

### 4.5 Auth stance

- Learning ops: JWT `require_admin` (`admin` | `super_admin`).  
- Jobs APIs: prefer JWT; keep `X-Admin-Key` for **CLI/cron only**; AdminShell product flows must not teach key paste into localStorage.  
- Fix SPA: map `super_admin` → admin workspace.

---

## 5. Schema additions

Full sketches and ERD: [PROPOSED_SCHEMA_AND_ERD.md](./PROPOSED_SCHEMA_AND_ERD.md). Summary of the smallest safe set:

### 5.1 Extend existing

| Change | Why |
|--------|-----|
| `learning_batches.batch_code` (unique) | Import/API join key |
| `learning_batches.course_id`, `is_active` | Curriculum link + soft archive |
| `batch_enrollments.status`, `source_import_job_id`, `updated_at` | Lifecycle + provenance |
| `ClassSessionStatus.live` + `meeting_url`, `recording_url`, `materials_json`, `module_id`, `timetable_slot_id`, `updated_at` | Fix Join contract (R6) |
| `quiz_packs`: version + publication/approval columns (beyond `active`) | Gate student publication |
| Enrichment: keep `approved_status`; add review history table | Approve audit |

### 5.2 New tables

| Domain | Tables |
|--------|--------|
| Bulk import | `student_import_jobs`, `student_import_rows` |
| Curriculum | `courses`, `course_modules`, `tags`, `course_tags`, `module_tags` |
| Timetable | `batch_timetable_slots` |
| Coding | `coding_assignments`, `coding_assignment_test_cases`, `coding_assignment_submissions` |
| Jobs pipeline | `job_enrichment_pipeline_runs`, `job_enrichment_review_events` |
| Readiness | `quiz_pack_attempts`, `quiz_pack_attempt_answers` |
| Mail | `mail_templates`, `mail_campaigns`, `mail_campaign_recipients`, `mail_delivery_events` |
| Ingest (contract) | Persist pipeline run registry / ingest receipts (may reuse pipeline_runs shape) |

### 5.3 Suggested migration order (implementation phases)

1. `batch_code` + enrollment status (unblocks import).  
2. Import jobs/rows.  
3. `live` + session link columns.  
4. Courses/modules/tags + timetable.  
5. Coding assignment stack.  
6. Enrichment pipeline runs + review events + quiz pack version/publish.  
7. Quiz pack attempts.  
8. Mail tables (webhooks last).

Each step ships with the smallest runnable check that fails if uniqueness/status transitions regress.

---

## 6. API inventory

Auth default: JWT `require_admin` unless noted. Prefer JWT for all AdminShell calls.

### 6.1 Existing — keep / wire

| Surface | Status | Action |
|---------|--------|--------|
| `/api/v1/admin/students*` | Wired | Keep; filter students vs all users later |
| `/api/v1/admin/batches*` + insights | Wired | Keep; add `batch_code` fields |
| `/api/v1/admin/batches/{id}/sessions` + `/sessions/{id}` | Backend only | **Wire Admin UI** |
| `/api/v1/schedule/*` | Student | Extend status transitions; enrollment gate Join |
| `/api/v1/enrollment/me` | Student | Keep |
| `/api/v1/admin/quiz-bank/import` | One-shot | Split to preview/commit |
| `/api/admin/jobs/*` scrape/stats/refresh/cleanup/export | Key-heavy UX | JWT-first client |
| `/api/admin/jobs/enrichment/*` preview/commit/list/review | Partial | Add approve/reject; JWT-first |
| `/api/admin/jobs/email-preview`, `send-digest` | Digest only | Foundation for V2 |
| `/api/v1/execute` | Unwired to assignments | Reuse for judge |

### 6.2 Required new / extended APIs (by domain)

#### Bulk import & enrollments

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/admin/students/import-preview` | Validate Excel; no durable roster writes |
| POST | `/api/v1/admin/students/import-commit` | Idempotent create/enroll; confirm phrase |
| GET | `/api/v1/admin/import-jobs` (+ `/{id}`, `/{id}/errors`) | History + error report |
| POST/PATCH/DELETE | `/api/v1/admin/batches/{id}/enrollments` | Enrollment CRUD |
| PATCH | `/api/v1/admin/enrollments/{id}` | Attendance/project/status |

#### Classes & schedule

| Method | Path | Purpose |
|--------|------|---------|
| Existing session CRUD | (wire UI) | Create/list/update/delete |
| POST | `/api/v1/admin/sessions/{id}/go-live` (or PATCH status) | `scheduled → live` |
| POST | `/api/v1/admin/sessions/{id}/complete` | `live → completed` + recording |
| GET/POST | `/api/v1/admin/batches/{id}/timetable-slots` | Recurring template |
| POST | `/api/v1/admin/batches/{id}/timetable/materialize` | Generate dated sessions |

#### Courses & tags

| Method | Path | Purpose |
|--------|------|---------|
| CRUD | `/api/v1/admin/courses`, `/modules`, `/tags` | Curriculum packaging |
| POST | attach/detach tags | M2M |

#### Coding judge

| Method | Path | Purpose |
|--------|------|---------|
| CRUD | `/api/v1/admin/coding-assignments`, test cases | Library + batch assign |
| POST | `/api/v1/coding-assignments/{id}/run` | Sample tests only (student JWT) |
| POST | `/api/v1/coding-assignments/{id}/submit` | Hidden judge + persist |
| GET | `/api/v1/admin/coding-assignments/{id}/results` | Admin matrix |

#### Jobs contract & enrichment

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/admin/jobs/ingest` (or `/pipeline/ingest`) | Signed manifest + artifacts |
| GET | `/api/v1/admin/jobs/pipeline-runs` | Registry |
| POST | `/api/admin/jobs/enrichment/{job_id}/approve` | Publish overlay |
| POST | `/api/admin/jobs/enrichment/{job_id}/reject` | Reject + review event |
| CRUD publish | `/api/v1/admin/quiz-packs` preview/commit/approve | Versioned packs |

#### Quiz pack attempts

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/v1/quiz-packs/{id}/attempts` | Start |
| PATCH/POST | `…/attempts/{id}/submit` | Persist answers + score |
| GET | `/api/v1/admin/quiz-packs/{id}/attempts` | Admin review |

#### Mailing Portal V2

| Method | Path | Purpose |
|--------|------|---------|
| CRUD | `/api/v1/admin/mail/templates` | HTML + text |
| POST | `/api/v1/admin/mail/preview` | Same renderer as send |
| POST | `/api/v1/admin/mail/campaigns` + dry_run / test / live | Campaign lifecycle |
| GET | `/api/v1/admin/mail/campaigns/{id}/recipients` | Delivery history |

---

## 7. Admin page inventory

IA detail: [ADMIN_INFORMATION_ARCHITECTURE.md](./ADMIN_INFORMATION_ARCHITECTURE.md). All areas mount **inside AdminShell** (no second chrome).

| # | Area | Existence | Primary nav placement |
|---|------|-----------|------------------------|
| 1 | Dashboard | Partial | `dashboard` |
| 2 | Students (+ workflow board tab) | Partial | `students` / board as sub |
| 3 | Bulk Student Import | Greenfield | Under Students or Import |
| 4 | Batches | Partial | Split from today’s `classes` |
| 5 | Courses and Tags | Greenfield | New section |
| 6 | Classes and Schedule | Partial API / thin UI | Wire sessions; adjacent to Batches |
| 7 | Assignments | Greenfield | New section |
| 8 | Coding Challenge Library | Greenfield | New section |
| 9 | Jobs Pipeline | Partial (key UX) | `jobspy-ops` → JWT-first |
| 10 | JD Enrichment Review | Partial | `job-enrichment` + approve |
| 11 | Job Families and Levels | Greenfield UI | New section |
| 12 | Quiz Packs | Partial (one-shot import) | `quizzes` → preview/commit/list |
| 13 | Mailing Portal | Partial (digest) | `email-station` → V2 |
| 14 | Import and Pipeline History | Greenfield | New section |
| 15 | Activity and Access Control | Partial (split) | Consolidate tabs |

**Cross-cutting UX:** List → Detail → Create/edit → Preview → Commit/publish; empty/loading/error/success states per IA §4.  
**Bulk import standard:** copy JD Enrichment confirm + `previewedSinceCommit` guard for students, quiz packs, challenges.

---

## 8. Dependency graph

```mermaid
flowchart TB
  subgraph foundation [Foundation — must land first]
    S0[Schema: batch_code + enrollment status]
    S1[Enrollment CRUD APIs]
    AUTH[super_admin SPA + JWT-first jobs clients]
  end

  subgraph parallel_a [Parallel track A — Learning]
    IMP[Bulk student import]
    CLS[Class sessions UI + live status]
    CRS[Courses tags timetable]
  end

  subgraph parallel_b [Parallel track B — Jobs contract]
    CONTRACT[Jobs ops contract + ingest API]
    ENR[JD enrichment approve + review events]
    QP[Quiz pack version + approve]
    ATT[Quiz pack attempts]
  end

  subgraph parallel_c [Parallel track C — after domain APIs]
    JUDGE[Coding assignment judge]
    MAIL[Mailing Portal V2]
    FE_ADMIN[Domain admin frontend wiring]
    FE_STU[Student frontend integration]
  end

  S0 --> S1
  S0 --> IMP
  S1 --> CLS
  CLS --> CRS
  AUTH --> CONTRACT
  AUTH --> MAIL
  CONTRACT --> ENR
  CONTRACT --> QP
  ENR --> ATT
  QP --> ATT
  S0 --> JUDGE
  CLS --> FE_STU
  IMP --> FE_ADMIN
  ENR --> FE_ADMIN
  JUDGE --> FE_STU
  ATT --> FE_STU
  MAIL --> FE_ADMIN
```

**Hard waits**

| Work | Must wait for |
|------|----------------|
| Safe prod enrichment/quiz automation | Jobs ops contract (ingest) |
| Student Live Classes without dummy | Session fields + `live` + enrollment + admin session UI |
| Bulk import commit | `batch_code` + import tables + Brevo invite path |
| Readiness attempts | Approved pack versions + attempt tables |
| Admin domain wiring | Stable APIs per domain (may stub UI against mocks only in prototype — Phase 31 prefers real APIs) |
| Student frontend integration | Real statuses returned (no dummy-as-product) |

**Safe parallel after foundation**

- Bulk import ↔ Class scheduling (share `batch_code` / enrollments).  
- Jobs contract work ↔ Learning class work (different schemas).  
- Coding judge schema ↔ Mail templates (independent).  
- Admin UI wiring for domain A while domain B APIs stabilize (once contracts frozen in this plan).

---

## 9. Scoped branch sequence

One clear purpose per branch under the phase-31 program. Naming: `phase-31{letter}-{slug}`.

| Branch | Purpose | Depends on | Parallel with |
|--------|---------|------------|---------------|
| `phase-31a-admin-ops-architecture` | **This docs freeze** | — | Done when reviewed |
| `phase-31b-schema-foundation` | Alembic: `batch_code`, enrollment status, import tables, `live` + session link columns | 31a approval | — |
| `phase-31c-enrollment-crud` | Admin enrollment APIs + Classes/Students UI; seats_filled; optional `batch_name` sync | 31b | 31d after 31b |
| `phase-31d-bulk-student-batch-import` | Excel preview/commit, idempotent email+batch_code, error report, invite hooks | 31b (+ 31c preferred) | 31e if enrollments readable |
| `phase-31e-class-scheduling-and-tags` | Session admin UI, go-live/complete, meeting/recording; timetable; courses/tags minimal | 31b | 31d |
| `phase-31f-jobs-operations-contract` | Ingest API + manifest schema; rewrite jobs-ops sync_contract; gate `CODEQUEST_DATABASE_URL` | 31a | Learning branches |
| `phase-31g-jd-enrichment-review` | Approve/reject APIs + review events; JWT-first Enrichment UI; student gate on APPROVED | 31f | 31h after pack schema |
| `phase-31h-quiz-pack-versioning` | Pack version/publication; preview/commit import; ops drafts only | 31f | 31g |
| `phase-31i-job-readiness-quiz-attempts` | Persist pack attempts/answers; student + admin views | 31g + 31h | — |
| `phase-31j-coding-assignment-judge` | Assignment schema, Run/Submit via executor, replace localStorage panel | 31b | Mail / jobs UI |
| `phase-31k-mailing-portal-v2` | Templates, campaigns, targeting, one renderer, delivery history, JWT-only portal | Auth JWT-first | Judge / enrichment UI |
| `phase-31l-domain-admin-frontend-wiring` | Nav sections, Import History, Job Families UI, consolidate Activity/Access; Workflow Board honesty | Domain APIs from above | Incremental per domain |
| `phase-31m-student-frontend-integration` | Live Classes real data; job enrichment overlay; readiness quiz; assignment judge UX; retire dummy paths | 31e, 31g, 31i, 31j | After APIs green |
| `phase-31n-demo-seed-and-auth-hygiene` | Gate demo seed; KPI blend honesty; `super_admin` SPA (can pull earlier if small) | Prefer early: may merge as 31b hotfix | Anytime small |

**Minimum set requested (mapped)**

| Requested theme | Branch |
|-----------------|--------|
| Bulk student and batch import | `phase-31d-bulk-student-batch-import` |
| Class scheduling and tags | `phase-31e-class-scheduling-and-tags` |
| Jobs operations contract | `phase-31f-jobs-operations-contract` |
| JD enrichment review | `phase-31g-jd-enrichment-review` |
| Job readiness quiz attempts | `phase-31i-job-readiness-quiz-attempts` |
| Coding assignment judge | `phase-31j-coding-assignment-judge` |
| Mailing portal V2 | `phase-31k-mailing-portal-v2` |
| Domain-specific admin frontend wiring | `phase-31l-domain-admin-frontend-wiring` |
| Student frontend integration | `phase-31m-student-frontend-integration` |

---

## 10. Files likely affected by each future branch

Paths are indicative (main app unless noted). Prefer smallest scoped PRs.

| Branch | Likely files |
|--------|--------------|
| **31b schema** | `backend/alembic/versions/*`, `backend/app/models/models.py`, `backend/app/schemas/admin.py`, `backend/app/schemas/schedule.py` |
| **31c enrollment** | `backend/app/api/v1/admin.py`, `src/lib/api.ts`, `StudentsView.tsx`, `ClassesView.tsx`, `useAdminWorkspace.ts` |
| **31d bulk import** | New `student_import*` service, admin routes, `QuizzesView`-style upload view under Students, import history helpers, invite/auth touch if invites |
| **31e classes/tags** | `ClassesView` / new Schedule view, `navConfig.tsx`, `types.ts`, session client helpers, `schedule.py`, Live Classes dummy helpers (`student-dashboard-dummy` / blend), course/tag models |
| **31f jobs contract** | `backend/app/api/jobs.py` (ingest), new ingest service, `docs/jobs/*` + admin-ops contract; **jobs-ops:** `sync_contract.md`, `codequest_sync.py`, `run_jobs_pipeline.py`, `db.py` (gate dual-write) |
| **31g enrichment** | `jobs.py` approve/reject, `job_enrichment_*` services, `JobEnrichmentView.tsx`, `jobspy-api.ts` → JWT, student Job Board overlay |
| **31h quiz packs** | quiz pack models/APIs, `QuizzesView.tsx`, generators import path, `docs/jobs/QUIZ_PACK_IMPORT_SCHEMA.md` |
| **31i attempts** | new attempt models/APIs, student readiness UI, admin results |
| **31j judge** | coding assignment models/APIs, `execute.py` orchestration, replace `HackerRankPanel.tsx` / `assignment-demo-data`, admin results view |
| **31k mail** | mail models/APIs, `EmailStationView.tsx` → JWT, `job_email` renderer reuse, Brevo webhook handlers |
| **31l admin wiring** | `navConfig.tsx`, `AdminPage.tsx`, `sectionMeta.tsx`, new views, Import History, Job Families, Activity/Access tabs, Workflow Board labeling |
| **31m student FE** | `LiveClassesPage`, Job Board detail, assignments page, schedule blend removal |
| **31n hygiene** | `admin.py` demo seed gates, `auth.ts` / `App.tsx` super_admin, `dashboardKpiBlend.ts` |

**Must-not-touch (unless a branch explicitly owns it):** protected practice engine execution cores (SQL/code/typing/Power BI logic), production DB from jobs-ops, parallel AdminShell redesign, paid AI APIs.

---

## 11. Risk register

Full matrix: [WORKFLOWS_RISKS_AND_TEST_MATRIX.md](./WORKFLOWS_RISKS_AND_TEST_MATRIX.md) §7. Planning freeze highlights:

| ID | Severity | Risk | Mitigation in plan |
|----|----------|------|--------------------|
| **R1** | Critical | jobs-ops dual-writes shared Postgres | 31f contract first; revoke prod direct writes |
| **R3** | High | Duplicate students/enrollments on re-import | Idempotent email+batch_code; unique enrollment |
| **R4** | Critical | Password leakage via Excel | Reject password columns; invite-only |
| **R6** | High | Frontend waits for `live` DB never emits | Enum + transition API; persist status |
| **R9** | High | localStorage/keyword “passed” as progress | Backend judge only |
| **R15** | Critical | Accidental live mail to all students | Dry run + confirm count + feature flag |
| **R16** | High | Admin-key in browser | JWT-only portal; freeze key UI |
| R2 | High | Taxonomy drift across repos | Single seed SoT; CI diff; lineage SHA |
| R5 | High | Wrong batch_code mass-enroll | Preview with batch name confirm |
| R7 | High | Join links to non-enrolled | Enrollment check on join |
| R10–R11 | High | Hidden test leak / executor abuse | Sample-only Run; rate limits |
| R12 | High | Unapproved enrichments/packs to students | Approval gates |
| R14 | High | Preview HTML ≠ sent HTML | Single renderer |
| R20 | High | Implement before jobs contract → rewrite | 31f before prod automation polish |

---

## 12. Data migration concerns

| Concern | Approach |
|---------|----------|
| Existing batches lack `batch_code` | Backfill unique codes from slugified `name` (+ suffix); then NOT NULL |
| Enrollments missing for students with only `User.batch_name` | Optional one-time reconcilation script (opt-in); do not silent-auto-enroll in prod |
| Demo-seeded cohorts in non-dev DBs | Detect + document; gate seed; do not delete without ops approval |
| Enrichments already PENDING/APPROVED mixed | Keep statuses; new approve API + review events; student-visible overlays require `APPROVED` only |
| Quiz packs already `active=TRUE` | May remain as **legacy** student content; introduce version/publication for new packs — **all new publication requires approval** |
| Sister dual-written rows | Inventory by `ingest_profile` / scrape runs; after cutover, only main ingest writes; no mass delete of scrapes |
| Soft-deleted users vs import | Import must not revive deactivated users without explicit policy (open decision) |
| Mail history | No legacy campaign table — start clean; digest logs remain logs |
| Timezone for sessions | Document IST policy at implement time; store times consistently before enabling auto live |

---

## 13. Rollback approach

| Layer | Rollback |
|-------|----------|
| Feature flags | Gate: demo seed, student enrichment overlay, live mail, ingest endpoint, judge submit |
| Schema | Expand-only migrations preferred; new tables droppable; enum `live` keep (harmless if unused) |
| API | Version ingest as `v1`; keep legacy scrape admin paths until cutover complete |
| jobs-ops | Dual-write behind `--unsafe-direct-db` default **off**; rollback = re-enable only on staging |
| Admin UI | Section keys additive; hide unfinished sections via nav flag |
| Student UI | Keep dummy blend behind “demo user only” until real path proven; instant rollback = re-enable blend flag |
| Data | Import commit transactional; reject partial commits; enrichment approve append-only (revert = new reject event) |
| Auth | JWT path additive; do not remove key auth for CLI until ops scripts migrated |

**Never:** force-push main; dual-write and ingest writing concurrently to prod without single-operator lock.

---

## 14. Output-based testing requirements

Proof = observable artifacts (Agent E matrix). Each implementation branch must list which IDs it closes.

### Bulk (B1–B7)

Happy path 3 users/enrollments; re-upload unchanged; existing email new batch; invalid rows skipped; password column rejected; invite without Excel password; preview does not mutate.

### Class (C1–C7)

Timetable → sessions; enrolled sees; non-enrolled absent; `live` enables Join; completed shows recording; cancelled hidden; **no dummy titles** for enrolled empty schedule.

### Judge (H1–H7)

Run ≠ passed submission; submit pass/fail in DB; localStorage clear irrelevant; keyword-only fails; admin sees source+score; other batch denied.

### Jobs (J1–J9)

Manifest lineage; dedupe; link status with run id; draft not visible; approve reveals; pack version gate; persisted readiness attempt; rejected reasons; **no direct prod write** (or documented debt flag).

### Mail (M1–M8)

Preview html+text; hash(preview)==hash(sent); test/dry/live behaviors; batch/tag targeting; delivery history; **JWT only**.

### Branch acceptance rule

A branch is not “done” until its mapped proof IDs pass in CI or a documented manual smoke with artifacts (import report, DB rows, manifest JSON, mail recipient events).

---

## 15. Decisions — decided vs still open

### 15.1 Decided in Phase 31A freeze (approved defaults)

| # | Decision | Resolution |
|---|----------|------------|
| D1 | Invite email provider for roster invites | **Brevo** (reuse existing job-mail provider path) |
| D2 | `scheduled → live` control (first release) | **Manually controlled by admin** (go-live / complete actions). Cron/auto-window deferred. |
| D3 | Coding languages v1 allow-list | **Python** and **JavaScript** only |
| D4 | Enrichment / quiz-pack student visibility | Only **APPROVED** enrichment overlays and quiz-pack records are student-visible. Scraped listings may remain scrape-first (`link_status`); overlays/packs require approval. |
| D5 | Live email send + destructive bulk import commit | Require **`super_admin`** |
| D6 | Existing `active` quiz packs | May remain as **legacy** content; **all new publication requires approval** |
| D7 | Production DB writes | learn-coding-through is sole publisher; jobs-ops emits manifests/signed payloads only — **no dual writes** |

### 15.2 Still open (do not block architecture freeze)

| # | Decision | Blocks |
|---|----------|--------|
| 1 | Cutover date to disable sister dual-write | 31f → prod |
| 2 | Whether quiz-pack “workbench” coding questions use the same judge as assignments | 31h / 31j |
| 3 | Import of deactivated users: skip vs reactivate | 31d |
| 4 | Workflow Board: persist server-side vs demote to client-only tool | 31l |

---

## Answers to the 15 proof questions

| # | Question | Answer |
|---|----------|--------|
| 1 | What currently works? | AdminShell; JWT student/batch CRUD; waitlist; quiz one-shot import; class-session **APIs**; JobSpy/enrichment import/digest (key or JWT); student Job Board on active scrapes; schedule reads for `scheduled`; code executor service. |
| 2 | What is dummy or incomplete? | Enrollment CRUD; session UI; Live Classes `live` + dummy blend; Workflow Board localStorage; demo seed; KPI invents; HackerRank localStorage; jobs dual-write; enrichment/quiz approval gates; bulk Excel; mail campaigns; pack attempts; `super_admin` SPA. |
| 3 | Which repository owns each responsibility? | Main = SoT users/batches/attempts/approval/admin/student APIs. jobs-ops = scrape/enrich/quiz **generation** + manifests. See §3. |
| 4 | What schema changes are required? | §5 + [PROPOSED_SCHEMA_AND_ERD.md](./PROPOSED_SCHEMA_AND_ERD.md): import tables, batch_code, enrollment status, `live`+links, courses/tags/timetable, coding stack, pipeline/review, pack attempts, mail tables, pack version/publish. |
| 5 | What APIs are required? | §6 — enrollments, import preview/commit, session transitions, ingest+approve, pack publish, attempts, judge run/submit, mail campaigns; wire existing session CRUD. |
| 6 | How does Excel bulk import behave on duplicates and invalid rows? | Preview validates; commit skips `ERROR`; natural key normalized email+batch_code → create / enroll / `unchanged`; password columns reject whole file. See Agent E §1. |
| 7 | How is a student mapped to a batch and its classes? | `batch_enrollments (batch_id, user_id)`; sessions belong to `batch_id`; schedule APIs filter by enrollment. Import sets enrollment via `batch_code`. |
| 8 | How is a class tagged and shown only to enrolled students? | Tags on course/module/session for admin filter; **visibility = enrollment only** — tags never bypass. |
| 9 | How is code executed and judged? | `/api/v1/execute` for Run (samples) and Submit (hidden); v1 languages **Python + JavaScript**; persist `coding_assignment_submissions`; no localStorage/keyword proof. |
| 10 | How is a job mapped from JD to role, skills and quiz? | Ops rules produce draft enrichment (role/level/skills) + draft quiz pack → main ingest → human approve → link `quiz_pack_id` → student overlay. |
| 11 | How are quiz attempts persisted? | New `quiz_pack_attempts` + `quiz_pack_attempt_answers` in main DB (catalog-attempt pattern); only against approved pack versions. |
| 12 | How are emails previewed, targeted, sent and audited? | One renderer → preview; targeting by students/batch/tags/role-family; test/dry_run/live; campaigns + recipients + delivery events; JWT admin; **live send requires `super_admin`**; roster invites via **Brevo**. |
| 13 | What exact output proves each implementation branch works? | §9 maps branches to Agent E IDs B*/C*/H*/J*/M* in §14. |
| 14 | What remains untested? | Entire bulk Excel; live Join e2e; judge wiring; ingest/manifest; approval→student gate; pack attempts; mailing V2 JWT-only; dual-write removal. Agent E §9. |
| 15 | Is the plan ready for implementation review? | **Yes** — current state, ownership conflicts, schema, APIs, IA, branch sequence, risks, proofs, and approved defaults (§15.1) are documented for review before coding. |

---

## Plan readiness checklist

| Criterion | Met? |
|-----------|------|
| Current vs dummy documented | Yes |
| Conflicting ownership (dual-write) called out | Yes — R1 / Agent B §7 |
| Schema + ERD cross-linked | Yes |
| API + admin page inventories | Yes |
| Branch sequence with parallelization | Yes |
| Output-based tests | Yes |
| Rollback + migration concerns | Yes |
| Approved defaults frozen (§15.1) | Yes |
| Remaining open product decisions listed (§15.2) | Yes |
| App code / migrations in this phase | **No** (correct) |

**Ready for local implementation review:** **Yes** — architecture freeze is complete; remaining §15.2 items gate named implementation branches only, not this docs freeze.

---

*End of MASTER_IMPLEMENTATION_PLAN.md.*
