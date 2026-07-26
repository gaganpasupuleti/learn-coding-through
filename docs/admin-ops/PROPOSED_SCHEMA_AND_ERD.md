# Phase 31a — Proposed Schema & ERD (Admin Ops)

**Branch:** `phase-31a-admin-ops-architecture` @ `4f64764e732b2adcd1cd05302ff95e4e27bad4e8`  
**Scope:** Design docs only — no migrations, no app code, no deps, no production DB writes.  
**Source of truth for existing models:** `backend/app/models/models.py`  
**Jobs sister tables (read-only reference):** `codequest-jobs-ops` local `naukri_scraper` only. Production rows enter main via **versioned manifest / signed ingest** (today’s shared-DB sync contract is debt to rewrite — **no dual writes** to production Postgres).

---

## 1. Mandatory ownership decisions

| Decision | Rule |
|---|---|
| Users / batches / attempts / approval | **Owned by learn-coding-through** (sole production publisher). jobs-ops must **not** write production Postgres; it emits versioned manifests or signed API payloads for main ingest. It must not own students, enrollments, quiz attempts, or admin approval. |
| Scraped job vs enrichment | **Preserve separation.** `scraped_jobs` (+ `job_scrape_runs`) stay raw ingest. `job_enrichments` stays the curated overlay keyed by `job_id`. Do not merge or mutate scrape rows during enrichment. Ops-local `naukri_scraper` remains outside the app schema. Student-visible enrichment overlays require `approved_status=APPROVED`. |
| Quiz packs | Version + publication/approval columns. Existing `active` packs may remain as **legacy**; **all new publication requires approval**. Student-visible packs = APPROVED (or legacy grandfathered) only. |
| Bulk student import | **Preview and commit are separate steps.** Preview writes no durable student/enrollment rows (or only ephemeral preview rows under a `preview` job). Commit is transactional, **idempotent** on normalized email + batch code. Destructive commit requires **`super_admin`**. Roster invites use **Brevo**. |
| Coding judge languages (v1) | Allow-list: **Python** and **JavaScript** only (`coding_assignments.language` / submissions). |
| Live class status (v1) | **Manually controlled by admin** — no cron auto-promote in first release. |
| Admin auth | **JWT admin is primary** (`require_admin` / `UserRole.ADMIN` \| `SUPER_ADMIN`). Schema assumes `created_by_user_id` / `approved_by` FKs to `users.id`; no parallel admin identity store. |
| JSON skill arrays | **Do not normalize** existing `job_enrichments` / `job_roles` JSON skill lists unless a later phase proves a query requirement. Proposed tables may store tags relationally only where tagging is a first-class admin UX. |

---

## 2. Existing tables (reuse / extend)

### Core identity & admin

| Table | Role in admin-ops |
|---|---|
| `users` | Students + admins; unique `email`; role enum already includes admin. |
| `admin_activity_logs` | Keep for coarse audit; finer domain history uses dedicated event tables below. |
| `registration_waitlist` | Unchanged; bulk import is a different intake path. |

### Batches & live classes (extend, do not replace)

| Table | Gap vs admin-ops needs |
|---|---|
| `learning_batches` | Has `name`, schedule strings, seats; **no stable `batch_code`**, no course link. |
| `batch_enrollments` | Unique `(batch_id, user_id)`; has `enrollment_role`; **no enrollment lifecycle status**. |
| `class_sessions` | Date/time + status; **no meeting link, recording, materials**; status enum lacks `live` (frontend expects it). |

### Learning content already present (do not fork casually)

| Table | Notes |
|---|---|
| `roles` / `stages` / `topics` / `lessons` / `exercises` / `quizzes` | Career-roadmap hierarchy. Keep for roadmap progress. |
| `exercises.test_cases` (Text) + `submissions` | Stage-bound practice; not batch-scoped coding homework. |
| `quiz_catalog*` / `project_catalog*` | Standalone catalog; attempts already first-class for catalog quizzes. |

### Jobs (preserve scrape ↔ enrichment boundary)

| Table | Owner / notes |
|---|---|
| `scraped_jobs`, `job_scrape_runs` | Raw board ingest (+ link status). |
| `job_roles`, `job_role_levels` | Taxonomy; JSON skill fields stay as-is. |
| `job_enrichments` | Overlay PK = `job_id`; `approved_status`, `approved_by`, `approved_at` exist but **no review history / pipeline run audit**. |
| `quiz_packs`, `quiz_pack_questions` | Job-readiness content; **no attempt / answer tables yet**. |
| `job_posts`, `job_applications` | Internal portal listings — out of enrichment pipeline scope. |
| `naukri_scraper` (jobs-ops only) | Not an app table; target path lands scrapes in `scraped_jobs` via main ingest (not direct sister writes). |

### Mail today

Job digest / Brevo send paths are **config + in-memory / log** (`job_email`, settings). **No** template, campaign, recipient, or delivery-event tables.

---

## 3. Proposed additions & extensions (smallest safe set)

Legend: **E** = extend existing table · **N** = new table · **K** = keep as-is

### 3.1 Bulk student import

| Change | Kind | Purpose |
|---|---|---|
| `student_import_jobs` | N | One preview/commit unit of work. |
| `student_import_rows` | N | Row-level validation + commit outcome. |

**Statuses — `student_import_jobs.status`:**  
`uploaded` → `previewing` → `preview_ready` → `committing` → `committed` \| `failed` \| `cancelled`

**Statuses — `student_import_rows.row_status`:**  
`pending` \| `valid` \| `warning` \| `error` \| `skipped` \| `created` \| `enrolled` \| `unchanged` \| `failed`

**Idempotency (mandatory):**  
On commit, natural key = **`normalized_email` + `batch_code`** (see §5). Re-running the same CSV against the same batch:

- Existing active enrollment for that user+batch → row `unchanged` (no duplicate enrollment).
- Existing user, not enrolled → enroll only.
- New email → create user (student) + enroll.
- Preview jobs never create users/enrollments; commit may reference `preview_job_id` for audit.

Optional request-level key: `client_request_id` (UUID) unique on job for safe HTTP retries of the same upload.

### 3.2 Batches & enrollments

| Change | Kind | Purpose |
|---|---|---|
| `learning_batches.batch_code` | E | Stable short code for import/API (`CQ-SPRING-26`). Unique, indexed. |
| `learning_batches.course_id` | E | Optional FK → `courses` when curriculum packaging exists. |
| `learning_batches.is_active` | E | Soft archive without deleting history. |
| `batch_enrollments.status` | E | Lifecycle: `invited` \| `active` \| `paused` \| `withdrawn` \| `completed`. Default `active` for backfill. |
| `batch_enrollments.source_import_job_id` | E | Nullable FK → `student_import_jobs` for provenance. |
| `batch_enrollments.updated_at` | E | Required once status mutates. |

Keep unique `(batch_id, user_id)`. Do **not** invent a parallel enrollments table.

### 3.3 Courses, modules, reusable tags

Admin curriculum packaging (distinct from career `roles`/`stages`). Smallest graph:

| Table | Kind | Purpose |
|---|---|---|
| `courses` | N | Named curriculum product (e.g. “Full Stack 16-week”). |
| `course_modules` | N | Ordered modules under a course. |
| `tags` | N | Reusable labels (`slug` unique). |
| `course_tags` | N | M2M course ↔ tag. |
| `module_tags` | N | M2M module ↔ tag. |

**Statuses — `courses.status`:** `draft` \| `published` \| `archived`  
Do not normalize job skill JSON into `tags`. Tags here are admin taxonomy for courses/modules/assignments only.

### 3.4 Batch timetable rows

Recurring weekly slots (template), separate from dated `class_sessions` instances.

| Table | Kind | Purpose |
|---|---|---|
| `batch_timetable_slots` | N | Per-batch weekday + time window (+ optional module link). |

Generating concrete `class_sessions` from slots is an application concern; schema only stores the template.

### 3.5 Class sessions — links, recordings, materials + `live`

| Change | Kind | Purpose |
|---|---|---|
| `ClassSessionStatus.LIVE = "live"` | E | Close frontend/DB mismatch (see §6). |
| `class_sessions.meeting_url` | E | Join link. |
| `class_sessions.recording_url` | E | Post-class recording. |
| `class_sessions.materials_json` | E | Small list of `{title,url,kind}` — avoid a materials table until multi-file UX needs it. |
| `class_sessions.module_id` | E | Optional FK → `course_modules`. |
| `class_sessions.timetable_slot_id` | E | Optional FK → `batch_timetable_slots` for lineage. |
| `class_sessions.updated_at` | E | Status transitions. |

### 3.6 Coding assignments (batch-scoped; do not overload stage `exercises`)

Stage `exercises` / `submissions` stay roadmap-bound. Admin homework needs batch/course scope and structured test cases:

| Table | Kind | Purpose |
|---|---|---|
| `coding_assignments` | N | Prompt, language (`python` \| `javascript` v1), due date, batch and/or module. |
| `coding_assignment_test_cases` | N | Visible/hidden cases with expected output. |
| `coding_assignment_submissions` | N | Per-student attempts + verdict. |

**Statuses — assignment:** `draft` \| `published` \| `closed`  
**Statuses — submission:** reuse semantics of `SubmissionStatus`: `pending` \| `passed` \| `failed` (plus `error` for runner faults).  
Unique attempt policy: allow multiple rows; optional `is_latest` or query `max(submitted_at)` — prefer **no** `is_latest` column; index `(assignment_id, user_id, submitted_at desc)`.

### 3.7 Job enrichment pipeline runs & review history

| Table | Kind | Purpose |
|---|---|---|
| `job_enrichment_pipeline_runs` | N | Audit for import/pipeline steps (preview/commit/sister sync), mirroring `job_scrape_runs` shape. |
| `job_enrichment_review_events` | N | Append-only history of approval decisions (current columns on `job_enrichments` stay the **latest** snapshot). |

**Do not** alter `scraped_jobs` for enrichment.  
**Statuses — pipeline run:** `queued` \| `running` \| `preview_ready` \| `committed` \| `failed` \| `cancelled`  
**Statuses — review event `to_status` / enrichment `approved_status`:** keep existing vocabulary: `PENDING` \| `NEEDS_REVIEW` \| `APPROVED` \| `REJECTED` (as already used in services).

### 3.8 Job-readiness quiz attempts & answers

| Table | Kind | Purpose |
|---|---|---|
| `quiz_pack_attempts` | N | Student attempt against `quiz_packs` (owned by main app). |
| `quiz_pack_attempt_answers` | N | Per-question answers (normalized — required for analytics/review). |

Pattern mirrors `quiz_catalog_attempts` ownership (JWT user, attempt lifecycle) but targets job-readiness packs.  
**Statuses:** `in_progress` \| `submitted` \| `abandoned`

### 3.9 Mail templates, campaigns, recipients, delivery events

| Table | Kind | Purpose |
|---|---|---|
| `mail_templates` | N | Reusable subject/body (HTML + text), keyed by `slug`. |
| `mail_campaigns` | N | One send intent (digest, announcement, import invite). |
| `mail_campaign_recipients` | N | Per-address/user targeting + outcome rollup. |
| `mail_delivery_events` | N | Provider webhooks / send attempts (queued, sent, bounced, …). |

**Statuses — campaign:** `draft` \| `scheduled` \| `sending` \| `sent` \| `cancelled` \| `failed`  
**Statuses — recipient:** `pending` \| `skipped` \| `sent` \| `failed` \| `bounced` \| `complained`  
Idempotency: unique `(campaign_id, normalized_email)` on recipients; delivery events keyed by `(provider, provider_message_id)` when present.

Job digest “live/test/dry_run” modes remain API concerns; persisted campaigns should store `send_mode` for audit.

---

## 4. Column sketches (proposed)

Types are PostgreSQL-oriented; enums may be SQLAlchemy `Enum` or checked strings consistent with existing job enrichment style.

### 4.1 `student_import_jobs`

```
id                    SERIAL PK
client_request_id     UUID NULL UNIQUE          -- HTTP retry key
phase                 TEXT NOT NULL             -- preview | commit
status                TEXT NOT NULL
source_filename       TEXT
row_count             INT NOT NULL DEFAULT 0
valid_count           INT NOT NULL DEFAULT 0
error_count           INT NOT NULL DEFAULT 0
committed_count       INT NOT NULL DEFAULT 0
preview_job_id        INT NULL REFERENCES student_import_jobs(id)
created_by_user_id    INT NOT NULL REFERENCES users(id)
started_at            TIMESTAMPTZ
finished_at           TIMESTAMPTZ
error_summary         TEXT
created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

### 4.2 `student_import_rows`

```
id                    SERIAL PK
job_id                INT NOT NULL REFERENCES student_import_jobs(id) ON DELETE CASCADE
row_number            INT NOT NULL
raw_email             TEXT NOT NULL
normalized_email      TEXT NOT NULL            -- lower(trim(...))
batch_code            TEXT NOT NULL
full_name             TEXT
college_info          TEXT
year_or_grad          TEXT
row_status            TEXT NOT NULL
message               TEXT                      -- validation / commit note
user_id               INT NULL REFERENCES users(id)
enrollment_id         INT NULL REFERENCES batch_enrollments(id)
UNIQUE (job_id, row_number)
INDEX (job_id, row_status)
INDEX (normalized_email, batch_code)            -- commit lookup aid
```

**Commit idempotency index (application-enforced natural key):**  
Look up `users.email = normalized_email` and `learning_batches.batch_code = batch_code`, then upsert enrollment. Optional durable uniqueness for “one import outcome per email+batch per committed job” is already covered by `batch_enrollments (batch_id, user_id)`.

### 4.3 Extensions on `learning_batches` / `batch_enrollments`

```
-- learning_batches
batch_code            VARCHAR(64) NULL UNIQUE   -- backfill then NOT NULL
course_id             INT NULL REFERENCES courses(id)
is_active             BOOLEAN NOT NULL DEFAULT TRUE

-- batch_enrollments
status                TEXT NOT NULL DEFAULT 'active'
source_import_job_id  INT NULL REFERENCES student_import_jobs(id)
updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
INDEX (batch_id, status)
```

### 4.4 Courses / modules / tags

```
courses (
  id, slug UNIQUE, title, description,
  status, created_by_user_id → users,
  created_at, updated_at
)

course_modules (
  id, course_id → courses,
  order_number, title, description,
  UNIQUE (course_id, order_number)
)

tags (
  id, slug UNIQUE, label, created_at
)

course_tags (course_id, tag_id) PK (course_id, tag_id)
module_tags (module_id, tag_id) PK (module_id, tag_id)
```

### 4.5 `batch_timetable_slots`

```
id                    SERIAL PK
batch_id              INT NOT NULL REFERENCES learning_batches(id)
weekday               SMALLINT NOT NULL        -- 0=Mon … 6=Sun (document convention)
start_time            TIME NOT NULL
end_time              TIME NOT NULL
label                 TEXT                      -- e.g. "Live coding"
module_id             INT NULL REFERENCES course_modules(id)
is_active             BOOLEAN NOT NULL DEFAULT TRUE
UNIQUE (batch_id, weekday, start_time, end_time)
```

### 4.6 `class_sessions` extensions

```
meeting_url           VARCHAR(2048) NULL
recording_url         VARCHAR(2048) NULL
materials_json        JSON NULL
module_id             INT NULL REFERENCES course_modules(id)
timetable_slot_id     INT NULL REFERENCES batch_timetable_slots(id)
updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
-- status enum gains: live
```

### 4.7 Coding assignments

```
coding_assignments (
  id,
  batch_id → learning_batches NULL,          -- at least one of batch_id / module_id required in app
  module_id → course_modules NULL,
  title, prompt, language,
  status, due_at,
  created_by_user_id → users,
  created_at, updated_at
)

coding_assignment_test_cases (
  id, assignment_id → coding_assignments,
  sort_order, name,
  input_text, expected_output,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  weight NUMERIC(5,2) NOT NULL DEFAULT 1
)

coding_assignment_submissions (
  id,
  assignment_id → coding_assignments,
  user_id → users,
  code_text, language,
  status,                       -- pending|passed|failed|error
  score NUMERIC(5,2),
  stdout_text, stderr_text,
  passed_count, failed_count,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
INDEX (assignment_id, user_id, submitted_at DESC)
```

### 4.8 Enrichment pipeline & review history

```
job_enrichment_pipeline_runs (
  id,
  run_type TEXT NOT NULL,                 -- manual_import | sister_sync | reprocess
  phase TEXT NOT NULL,                    -- preview | commit
  status TEXT NOT NULL,
  source_filename TEXT,
  total_rows INT NOT NULL DEFAULT 0,
  saved_count INT NOT NULL DEFAULT 0,
  error_count INT NOT NULL DEFAULT 0,
  errors_json TEXT,
  triggered_by_user_id INT NULL → users,
  triggered_by_label TEXT,                -- cron / sister tool identity
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ,
  duration_ms INT
)

job_enrichment_review_events (
  id,
  job_id VARCHAR(32) NOT NULL,            -- enrichment PK; soft link (same ponytail as job_enrichments)
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor_user_id INT NULL → users,
  note TEXT,
  pipeline_run_id INT NULL → job_enrichment_pipeline_runs,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
)
INDEX (job_id, created_at DESC)
```

### 4.9 Quiz pack attempts

```
quiz_pack_attempts (
  id UUID PK,
  user_id → users,
  quiz_pack_id → quiz_packs,
  status, score, passed,
  time_taken_seconds,
  question_order_json TEXT NOT NULL,
  created_at, submitted_at
)

quiz_pack_attempt_answers (
  id SERIAL PK,
  attempt_id → quiz_pack_attempts ON DELETE CASCADE,
  question_id → quiz_pack_questions,
  selected_option VARCHAR(1),
  answer_text TEXT,
  is_correct BOOLEAN,
  UNIQUE (attempt_id, question_id)
)
```

### 4.10 Mail

```
mail_templates (
  id, slug UNIQUE, name,
  subject_template, body_html, body_text,
  created_by_user_id → users,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at, updated_at
)

mail_campaigns (
  id, template_id → mail_templates NULL,   -- null if ad-hoc body snapshot
  name, campaign_type,                     -- job_digest | announcement | import_invite | …
  send_mode TEXT NOT NULL,                 -- test | dry_run | live
  status,
  subject_snapshot, body_html_snapshot, body_text_snapshot,
  scheduled_at, started_at, finished_at,
  created_by_user_id → users,
  created_at
)

mail_campaign_recipients (
  id,
  campaign_id → mail_campaigns,
  user_id → users NULL,
  email TEXT NOT NULL,
  normalized_email TEXT NOT NULL,
  status,
  provider_message_id TEXT,
  last_error TEXT,
  UNIQUE (campaign_id, normalized_email)
)

mail_delivery_events (
  id,
  recipient_id → mail_campaign_recipients,
  event_type TEXT NOT NULL,                -- queued|submitted|delivered|bounced|complained|opened|clicked|failed
  provider TEXT,                           -- brevo|smtp|…
  provider_event_id TEXT,
  payload_json JSON,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_event_id)     -- where provider_event_id IS NOT NULL
)
```

---

## 5. Idempotency & keys (summary)

| Domain | Natural / unique key | Retry behavior |
|---|---|---|
| Bulk import job | `client_request_id` (optional UUID) | Same upload retry → same job row. |
| Bulk import commit | **`normalized_email` + `batch_code`** | Re-commit → enroll once; row marked `unchanged` / `enrolled`. |
| Batch enrollment | `(batch_id, user_id)` existing | Never duplicate. |
| Batch code | `learning_batches.batch_code` UNIQUE | Import joins on code, not display name. |
| Scraped job | `(source, job_url)` / `job_id` existing | Unchanged. |
| Enrichment | `job_enrichments.job_id` | Upsert overlay; review events append-only. |
| Pipeline run | Surrogate `id`; sister may pass external run label in `triggered_by_label` | Audit only. |
| Quiz pack attempt | Surrogate UUID; one in-progress per `(user_id, quiz_pack_id)` enforced in app | Submit once → `submitted`. |
| Mail recipient | `(campaign_id, normalized_email)` | No double-send for same campaign address. |
| Mail provider event | `(provider, provider_event_id)` | Webhook retries safe. |

**Email normalization:** `lower(trim(email))`; reject empty. Document Unicode NFKC as a later hardening step if needed (ponytail: ASCII emails first).

---

## 6. Live class status mismatch — resolution

**Symptom:** `LiveClassesPage` enables Join only when `session.status === 'live'`.  
**DB today:** `ClassSessionStatus` = `scheduled` \| `completed` \| `cancelled` — **no `live`**.  
Seeds/API therefore cannot satisfy the UI contract; Join stays disabled for real rows.

**Proposed resolution (schema + thin API rules):**

1. **Extend enum** with `live` (`ClassSessionStatus.LIVE = "live"`), values stored lowercase to match frontend strings.
2. **Canonical transitions:**  
   `scheduled` → `live` → `completed`  
   any non-terminal → `cancelled`
3. **Who sets `live` (first release — approved default):**  
   - **Manually controlled by admin** via go-live / complete (or PATCH status) APIs. Persist the status so admin lists and student UI share one value.  
   - **Do not** invent Join enablement solely in the browser from wall-clock.  
   - Cron / window-based auto-promote is **out of scope for v1** (may be added later without schema change).
4. **Meeting URL:** Join button uses `meeting_url` once status is `live`; empty URL ⇒ disable with clearer copy (implement phase).

No parallel `is_live` boolean — status enum is enough.

---

## 7. Mermaid ER diagram

```mermaid
erDiagram
  users ||--o{ admin_activity_logs : acts
  users ||--o{ batch_enrollments : enrolled
  users ||--o{ student_import_jobs : uploads
  users ||--o{ coding_assignment_submissions : submits
  users ||--o{ quiz_pack_attempts : attempts
  users ||--o{ mail_campaigns : creates

  learning_batches ||--o{ batch_enrollments : has
  learning_batches ||--o{ class_sessions : schedules
  learning_batches ||--o{ batch_timetable_slots : timetable
  learning_batches ||--o{ coding_assignments : assigns
  learning_batches }o--o| courses : uses

  courses ||--o{ course_modules : contains
  courses ||--o{ course_tags : tagged
  course_modules ||--o{ module_tags : tagged
  tags ||--o{ course_tags : tags
  tags ||--o{ module_tags : tags

  batch_timetable_slots ||--o{ class_sessions : materializes
  course_modules ||--o{ class_sessions : topic
  course_modules ||--o{ coding_assignments : homework

  student_import_jobs ||--o{ student_import_rows : rows
  student_import_jobs ||--o{ batch_enrollments : sourced

  coding_assignments ||--o{ coding_assignment_test_cases : cases
  coding_assignments ||--o{ coding_assignment_submissions : submissions

  scraped_jobs ||--o| job_enrichments : overlay
  job_roles ||--o{ job_role_levels : levels
  job_roles ||--o{ job_enrichments : maps
  job_role_levels ||--o{ job_enrichments : bands
  quiz_packs ||--o{ quiz_pack_questions : questions
  quiz_packs ||--o{ quiz_pack_attempts : taken
  job_enrichments }o--o| quiz_packs : linked
  job_enrichments ||--o{ job_enrichment_review_events : history
  job_enrichment_pipeline_runs ||--o{ job_enrichment_review_events : during

  quiz_pack_attempts ||--o{ quiz_pack_attempt_answers : answers
  quiz_pack_questions ||--o{ quiz_pack_attempt_answers : graded

  mail_templates ||--o{ mail_campaigns : uses
  mail_campaigns ||--o{ mail_campaign_recipients : targets
  mail_campaign_recipients ||--o{ mail_delivery_events : events

  users {
    int id PK
    string email UK
    string role
  }

  learning_batches {
    int id PK
    string batch_code UK
    int course_id FK
    bool is_active
  }

  batch_enrollments {
    int id PK
    int batch_id FK
    int user_id FK
    string status
    int source_import_job_id FK
  }

  student_import_jobs {
    int id PK
    string phase
    string status
    uuid client_request_id UK
  }

  student_import_rows {
    int id PK
    int job_id FK
    string normalized_email
    string batch_code
    string row_status
  }

  courses {
    int id PK
    string slug UK
    string status
  }

  course_modules {
    int id PK
    int course_id FK
    int order_number
  }

  tags {
    int id PK
    string slug UK
  }

  batch_timetable_slots {
    int id PK
    int batch_id FK
    int weekday
    time start_time
    time end_time
  }

  class_sessions {
    int id PK
    int batch_id FK
    string status
    string meeting_url
    string recording_url
  }

  coding_assignments {
    int id PK
    int batch_id FK
    string status
  }

  coding_assignment_test_cases {
    int id PK
    int assignment_id FK
    bool is_hidden
  }

  coding_assignment_submissions {
    int id PK
    int assignment_id FK
    int user_id FK
    string status
  }

  scraped_jobs {
    string id PK
    string job_id UK
  }

  job_enrichments {
    string job_id PK
    string approved_status
  }

  job_enrichment_pipeline_runs {
    int id PK
    string phase
    string status
  }

  job_enrichment_review_events {
    int id PK
    string job_id
    string to_status
  }

  quiz_packs {
    string quiz_pack_id PK
  }

  quiz_pack_attempts {
    string id PK
    int user_id FK
    string quiz_pack_id FK
    string status
  }

  quiz_pack_attempt_answers {
    int id PK
    string attempt_id FK
    int question_id FK
  }

  mail_templates {
    int id PK
    string slug UK
  }

  mail_campaigns {
    int id PK
    string send_mode
    string status
  }

  mail_campaign_recipients {
    int id PK
    int campaign_id FK
    string normalized_email
    string status
  }

  mail_delivery_events {
    int id PK
    int recipient_id FK
    string event_type
  }
```

---

## 8. Explicit non-goals (this design)

- No migration files or Alembic revisions in this phase.
- No merging `naukri_scraper` into app models.
- No replacement of `exercises` / `submissions` for roadmap practice.
- No normalization of `required_skills` / other enrichment JSON arrays into `tags`.
- No second auth identity table; JWT admin on `users` remains primary.
- No production DB connection for design validation.

---

## 9. Implementation order (suggested for a later phase)

1. `learning_batches.batch_code` + `batch_enrollments.status` (unblocks import).  
2. `student_import_jobs` / `student_import_rows` (preview vs commit).  
3. `ClassSessionStatus.live` + meeting/recording/materials columns.  
4. Courses/modules/tags + timetable slots.  
5. Coding assignments stack.  
6. Enrichment pipeline runs + review events.  
7. Quiz pack attempts/answers.  
8. Mail template/campaign/recipient/event tables (wire Brevo webhooks last).

Each step should ship with the smallest runnable check that fails if uniqueness / status transitions regress.
