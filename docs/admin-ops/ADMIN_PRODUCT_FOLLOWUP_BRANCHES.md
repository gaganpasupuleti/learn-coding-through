# Admin Product — Backend-Gated Follow-Up Branches

**Status:** Planning / branch briefs (no implementation in this doc)  
**Parent:** `phase-31-ui-a-admin-shell-dashboard-sync` (Phase 31 faculty admin product)  
**Authority:** Aligns with `ADMIN_INFORMATION_ARCHITECTURE.md`, `PROPOSED_SCHEMA_AND_ERD.md`, `WORKFLOWS_RISKS_AND_TEST_MATRIX.md`, and `qa-artifacts/admin-product/CAPABILITY_MATRIX.md`.  
**Rule:** Do **not** ship fake preview, dummy scores, or fabricated assignment UI. Each follow-up lands only after schema + API + permissions exist; frontend mounts into the listed parent destination.

Visible faculty nav today (7 items): Dashboard · Students · Batches · Jobs Management · Assessments · Mailing · Governance.

---

## How to read each brief

| Field | Meaning |
|-------|---------|
| **Required schema** | Tables/columns/enums that must exist (or be extended) before UI. |
| **API** | Minimum durable contracts (preview ≠ commit where bulk writes apply). |
| **Permissions** | JWT admin baseline; stricter roles called out. |
| **Frontend parent destination** | Existing AdminShell section/tab — no new chrome shell. |
| **Output-based proof** | Observable evidence the feature works end-to-end (not “page renders”). |

Suggested branch naming: `phase-31-followup-<slug>` from the parent admin product branch after PR #117 lands, unless a later phase doc overrides.

---

## 1. Bulk student preview/commit import

**Slug:** `bulk-student-import`  
**Why gated:** No `import-preview` / `import-commit` routes today; single-student `POST /students` only. Job enrichment is the pattern to mirror.

| Field | Spec |
|-------|------|
| **Required schema** | `student_import_jobs`, `student_import_rows`; `learning_batches.batch_code` (unique); optional `batch_enrollments.source_import_job_id`. Idempotency natural key: `normalized_email` + `batch_code`. |
| **API** | `POST /api/v1/admin/students/import-preview` (parse + validate, **no** durable user/enrollment writes); `POST /api/v1/admin/students/import-commit` (transactional create/update + enroll); downloadable row error report. Reject password columns. |
| **Permissions** | Preview: JWT `require_admin`. Commit: JWT **`super_admin`**. No browser `X-Admin-Key`. |
| **Frontend parent destination** | **Students** — in-page tab/panel “Bulk import” (not a top-level nav item). |
| **Output-based proof** | Preview returns valid/error counts with sample rows and zero new `users` / `batch_enrollments`. Commit of 3 valid rows creates 3 users + 3 enrollments; re-commit same file → `unchanged` / zero duplicate enrollments; password column → rejected with no staging commit. |

---

## 2. Persistent groups and tags

**Slug:** `groups-and-tags`  
**Why gated:** No admin courses/tags/groups APIs; only free-text `User.cohort_name` / `User.batch_name` and batch `track` strings.

| Field | Spec |
|-------|------|
| **Required schema** | `tags` (`slug` unique); membership join(s) for students and/or groups — e.g. `user_tags` and/or durable `student_groups` + `student_group_members`; reuse planned `courses` / `course_tags` / `module_tags` only if curriculum packaging ships in the same slice (do not invent a second tag vocabulary). |
| **API** | CRUD for tags (and groups if modeled); assign/remove tag or group membership for students; list/filter students by tag/group. |
| **Permissions** | JWT `require_admin` for CRUD and membership writes. |
| **Frontend parent destination** | **Students** (secondary tab) and/or **Batches** detail filters; later optional **Courses & Tags** only if course packaging lands. Do not add a nav pill until APIs exist. |
| **Output-based proof** | Create tag `spring-26` → assign to student → `GET` students filtered by tag returns that student after refresh; delete membership removes them from filter; restart server — membership persists (not `localStorage`). |

---

## 3. Batch enrollment bulk assignment

**Slug:** `batch-enrollment-bulk`  
**Why gated:** `BatchEnrollment` + insights roster are read-only from Admin; setting `batch_name` on a user does **not** create enrollment or update `seats_filled`.

| Field | Spec |
|-------|------|
| **Required schema** | Existing `batch_enrollments` unique `(batch_id, user_id)`; extend `status` (`invited` \| `active` \| `paused` \| `withdrawn` \| `completed`) + `updated_at`; keep seats sync consistent with enrollment writes. |
| **API** | Admin enrollment write: bulk enroll / unenroll / status change for a batch (by student ids or emails); optional single-student enroll on student detail. No silent dual-write via free-text batch fields. |
| **Permissions** | JWT `require_admin`; destructive mass unenroll may require `super_admin` confirmation. |
| **Frontend parent destination** | **Batches** detail pane (primary) + **Students** detail “Enrollments” action. |
| **Output-based proof** | Select N students → enroll into batch → insights roster count and `seats_filled` match N; student `GET /enrollment/me` lists that batch; re-enroll same set → no duplicate rows; unenroll → roster and student schedule lose the batch. |

---

## 4. Real class scheduling and live-state

**Slug:** `class-scheduling-live`  
**Why gated:** Backend session CRUD exists; Admin has **no** session UI. DB status lacks `live` while student Live Classes expects it; empty schedules blend dummy sessions.

| Field | Spec |
|-------|------|
| **Required schema** | Extend `ClassSessionStatus` with `live`; add `meeting_url`, `recording_url`, `materials_json`, `updated_at` (and optional timetable/module FKs per ERD). Optional `batch_timetable_slots` for recurring templates. |
| **API** | Wire Admin clients to existing `…/batches/{id}/sessions` + session PATCH/DELETE; status transition API (`scheduled` → `live` → `completed`); student `GET /schedule/upcoming` returns `live` when set; join URL gated by enrollment. |
| **Permissions** | Admin session CRUD: JWT `require_admin`. Student join/schedule: enrolled JWT student only. |
| **Frontend parent destination** | **Batches** — in-page “Schedule” tab first; promote to top-level **Classes & Schedule** only after Admin can manage sessions **and** enrolled students see non-dummy data. |
| **Output-based proof** | Admin creates session for batch → enrolled student sees it on Live Classes / schedule **without** dummy blend; mark `live` → Join enabled with real `meeting_url`; non-enrolled student does not receive join URL; `completed` + `recording_url` visible post-class. |

---

## 5. Assessment assignment and attempts

**Slug:** `assessment-assignment`  
**Why gated:** Quiz bank direct import works; no admin API assigns quizzes/packs to batches, groups, or students. Catalog attempts are learner-initiated by slug only.

| Field | Spec |
|-------|------|
| **Required schema** | Assignment link table (e.g. quiz/pack ↔ batch and/or student/group + window); for job-readiness packs: `quiz_pack_attempts` / `quiz_pack_attempt_answers` (or catalog-equivalent admin-visible attempt ownership). Publication/approval columns for packs as already planned. |
| **API** | Admin assign / unassign / list assignments; student list of assigned assessments; start/submit attempt under assignment window. |
| **Permissions** | Assign/publish: JWT `require_admin` (publish may be `super_admin` if approval workflow enforced). Attempt: enrolled/assigned student JWT. |
| **Frontend parent destination** | **Assessments** — tab “Assign” (library remains primary). Do not fake assignment counts. |
| **Output-based proof** | Assign quiz/pack to batch → only enrolled students see it in student catalog/assigned list; unenrolled student cannot start; submit attempt creates durable attempt row linked to assignment. |

---

## 6. Assessment results

**Slug:** `assessment-results`  
**Why gated:** No admin results/list or cohort scoring API. UI must not show dummy scores.

| Field | Spec |
|-------|------|
| **Required schema** | Depends on §5 attempt tables; indexes for `(assignment_id \| quiz_id, user_id, submitted_at)`; optional score/summary columns if not derived. |
| **API** | Admin `GET` results by assessment/batch (attempt list, score, status, submitted_at); CSV export optional. No fabricated aggregates when zero attempts. |
| **Permissions** | JWT `require_admin` for results read/export. |
| **Frontend parent destination** | **Assessments** — tab “Results” on library/detail. |
| **Output-based proof** | After known student submits, admin results list shows that student with correct score/status; empty cohort shows honest empty state (0 attempts), not placeholder percentages. |

---

## 7. Jobs manifest ingest and approval

**Slug:** `jobs-manifest-ingest`  
**Why gated:** Product rule is versioned manifest / signed ingest into main — **no** sister-repo dual-write to production Postgres. Enrichment CSV preview/commit exists; durable pipeline/approval history and manifest ingest are incomplete.

| Field | Spec |
|-------|------|
| **Required schema** | Keep `scraped_jobs` vs `job_enrichments` separation; add `job_enrichment_pipeline_runs` + `job_enrichment_review_events`; ingest receipt / manifest version fields as needed. Student-visible enrichment only when `approved_status=APPROVED`. |
| **API** | Ingest versioned job manifest (signed or JWT service path) → raw scrape rows; enrichment preview/commit remains; explicit approve/reject with append-only review events; no `CODEQUEST_DATABASE_URL` writes from jobs-ops in prod. |
| **Permissions** | Ingest: service credential or JWT admin ops path (document; not browser key expansion). Review/approve: JWT `require_admin` (reject/approve publish may be `super_admin`). |
| **Frontend parent destination** | **Jobs Management** — tabs for Pipeline / Import / Review (already the merged host). |
| **Output-based proof** | Manifest ingest creates N `scraped_jobs` with receipt id; enrichment commit does not mutate scrape rows; approve → student-visible overlay; reject → not visible; pipeline run + review events queryable after refresh. |

---

## 8. Import history

**Slug:** `import-history`  
**Why gated:** Enrichment and quiz import return one-shot responses; no durable import-jobs history API/UI for students/jobs/quizzes.

| Field | Spec |
|-------|------|
| **Required schema** | Reuse `student_import_jobs` (+ rows); jobs pipeline runs (§7); quiz import audit table or shared `admin_import_jobs` discriminator (`kind`: student \| enrichment \| quiz_bank \| …) with source filename, counts, actor, timestamps, status. |
| **API** | `GET` import jobs (filter by kind/status/date); `GET` job detail + row outcomes; link back to commit/preview ids. |
| **Permissions** | JWT `require_admin` read; commit actors already constrained per domain. |
| **Frontend parent destination** | **Governance** footer/tab “Import history”, with deep-links from Students / Jobs Management / Assessments after each commit. Not a top-level nav item at first. |
| **Output-based proof** | After student import commit and enrichment commit, history lists both with correct counts/actor; opening a job shows same row outcomes as the commit response; page reload still shows history. |

---

## 9. Batch/group mailing targeting

**Slug:** `mailing-batch-group-targeting`  
**Why gated:** Mailing today is digest + selected emails / all-students style; no batch/tag/group audience resolution. Key UX remains — do not expand browser admin keys.

| Field | Spec |
|-------|------|
| **Required schema** | Depends on §2 tags/groups + real `batch_enrollments`; mail tables as planned: `mail_templates`, `mail_campaigns`, `mail_campaign_recipients`, `mail_delivery_events` (or extend digest path with persisted audience snapshot). |
| **API** | Audience resolve: selected students \| batch (`batch_id` / `batch_code`) \| tags (any/all) \| active students; preview + dry_run + live send using **one** renderer; recipient events persisted. |
| **Permissions** | Preview / test / dry_run: JWT `require_admin`. Live send: JWT **`super_admin`** + feature flag. Prefer JWT over `X-Admin-Key` for browser Admin. |
| **Frontend parent destination** | **Mailing** — audience picker modes (batch / tags / groups) alongside existing digest flow. |
| **Output-based proof** | Target batch with K active enrollments → dry_run would-send count = K; exclude withdrawn; preview HTML equals live HTML for same template+vars; live send writes K recipient rows; tag audience changes when membership changes. |

---

## Cross-cutting constraints (all follow-ups)

1. **Preserve AdminShell** — new work is sections/tabs inside existing chrome.  
2. **JWT admin primary** — do not expand browser `X-Admin-Key` / `ADMIN_JOB_KEY` UX.  
3. **Bulk writes = preview then commit** — preview never mutates durable domain rows.  
4. **Honest empty states** — hide or disable UI that would invent scores, enrollments, or live classes.  
5. **Output proof over screenshots** — each PR must list the proof steps above and pass them against a real backend.  
6. **No dual-write** — jobs-ops must not write production Postgres; ingest via versioned manifest / signed API into main.

---

## Suggested launch order

| Order | Follow-up | Unblocks |
|------:|-----------|----------|
| 1 | Batch enrollment bulk assignment (§3) | Honest roster, seats, schedule gating |
| 2 | Bulk student preview/commit import (§1) | Cohort onboard at scale |
| 3 | Persistent groups and tags (§2) | Filtering + mailing audiences |
| 4 | Real class scheduling and live-state (§4) | Non-dummy Live Classes |
| 5 | Assessment assignment and attempts (§5) | Faculty assign path |
| 6 | Assessment results (§6) | Cohort scoring |
| 7 | Jobs manifest ingest and approval (§7) | Safe jobs pipeline |
| 8 | Import history (§8) | Audit across domains |
| 9 | Batch/group mailing targeting (§9) | Needs §2 + §3 |

Order is guidance; §7 can proceed in parallel with learning-ops slices when staffing allows.
