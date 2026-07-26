# Workflows, Risks, and Test Matrix

**Branch:** `phase-31a-admin-ops-architecture`  
**Primary SHA:** `4f64764e732b2adcd1cd05302ff95e4e27bad4e8`  
**Jobs-ops SHA:** `3ac1e3dce733288a548e68ff7df3b75b4bdf6c97` (`C:\Users\Admin\Downloads\codequest-jobs-ops`)  
**Scope:** Planning only — no app code, migrations, or production DB access.

This document defines the five admin/ops workflows, records current-code mismatches, applies the mandatory architecture decisions unless evidence proves them unsafe, and provides an output-based test matrix.

---

## 0. Mandatory architecture decisions (applied)

| Decision | Applied as |
|----------|------------|
| `learn-coding-through` is sole production publisher | All commit/approve/send operations land in main app DB via main app APIs |
| `codequest-jobs-ops` is ops producer, not a second student platform | Sister repo produces **versioned manifests or signed API payloads**; students never read it |
| Repos communicate via versioned manifest or signed API | **No dual writes** to production Postgres |
| Must not independently write the same production DB | **Current mismatch:** sister `codequest_sync.py` / pipeline write `CODEQUEST_DATABASE_URL` tables directly — contract rewrite removes this |
| Preserve scraped-job / enrichment separation | `scraped_jobs` stay raw; `job_enrichments` overlay |
| Only APPROVED enrichment & quiz packs student-visible | Overlays/packs require approval; existing `active` packs may remain as **legacy**; **new publication requires approval** |
| Preserve existing AdminShell | Workflows mount as AdminShell views, not a new shell |
| Replace dummy Live Classes with enrolled-batch data | Remove dummy blend for enrolled students once sessions exist |
| Live class status (v1) | **Manually controlled by admin** (no cron auto-promote in first release) |
| Replace localStorage HackerRank with persistent backend submissions | Internal judge module; no external HackerRank |
| Coding judge languages (v1) | **Python** and **JavaScript** only |
| Generated quiz packs need versioning + approval before student publication | Ops may draft packs; main app publishes only after approve |
| Bulk import preview and commit are separate | Upload never mutates roster until explicit commit; **commit requires `super_admin`** |
| Re-run must not duplicate students/enrollments | Idempotent key = normalized email + batch code |
| Roster invites | **Brevo** is the initial student invite provider |
| Live email send | Requires **`super_admin`** |
| Email templates produce HTML + plain text | One renderer for preview and send |
| JWT admin is primary; do not expand browser-stored admin-key | Email Station / JobSpy key usage shrinks, not grows |

---

## 1. Bulk student Excel workflow

### 1.1 Goal

Admin enrolls a cohort from a spreadsheet without typing passwords, with a previewable, idempotent commit and a downloadable error report.

### 1.2 Spreadsheet contract

| Column | Required | Notes |
|--------|----------|-------|
| `email` | Yes | Normalized: trim + lowercase; RFC-ish format check |
| `full_name` | Yes | Trim; non-empty after trim |
| `batch_code` | Yes | Resolves to exactly one `LearningBatch` (or future `batch_code` unique key) |
| `college` | No | Maps to enrollment / profile college field |
| `graduation_year` | No | Integer year or empty |
| `selected_role_id` | No | Must exist in role taxonomy if present |
| `student_tags` | No | Pipe- or semicolon-delimited tag codes |
| `send_invite` | No | `true`/`false`/`yes`/`no`; default false |

**Forbidden columns:** `password`, `password_hash`, `temp_password`, or any plaintext credential. Parser **rejects the whole file** if a password-like header is present.

### 1.3 Target flow

```
Upload → Parse → Preview → Row validation → Duplicate detection
      → Commit (explicit) → Create/update student → Batch enrollment
      → Invitation result → Downloadable error report
```

| Step | Behavior | Mutates DB? |
|------|----------|-------------|
| Upload | Store raw file + content hash; create import job `PENDING` | Staging only |
| Parse | Sheet → row DTOs; column alias map | Staging only |
| Preview | Return validated rows with status per row | No |
| Row validation | Required fields, email format, batch_code exists, role/tags valid | No |
| Duplicate detection | Against `users.email` (normalized) and prior rows in same file; flag update vs create | No |
| Commit | JWT **`super_admin`**; process only `VALID` / `UPDATE` rows (policy: skip `ERROR`) | Yes |
| Create/update student | Create inactive/invited student **without** password from Excel; update name/college/role/tags if exists | Yes |
| Batch enrollment | Upsert `(batch_id, user_id)` — unique constraint already exists | Yes |
| Invitation | If `send_invite`, enqueue invite token email via **Brevo** (set-password link); record per-row invite status | Yes (invite tokens + mail events) |
| Error report | CSV/XLSX of all rows with `status`, `action`, `error_codes`, `user_id` if any | Read |

### 1.4 Idempotency

- **Natural key:** `normalize(email)` + `normalize(batch_code)`.
- Re-commit of the same file (same content hash) or same keys:
  - Does **not** create a second user.
  - Does **not** create a second `batch_enrollments` row.
  - May refresh profile fields and re-queue invite only if prior invite failed / not sent.
- Same email, **different** batch_code → enroll into additional batch (allowed) without duplicating the user.

### 1.5 Current mismatches (evidence)

| Gap | Evidence |
|-----|----------|
| No Excel bulk import API/UI | Admin `POST /students` is single-user create; quiz Excel import exists (`quiz_bank_import.py`) but not students |
| Password required on create | `create_student` hashes `payload.password` — Excel must **not** supply this; invite/set-password path needed |
| No `batch_code` on batches | `LearningBatch` has `name`/`track`/schedule strings, not a stable `batch_code` |
| No student tags model | Tags not present for targeting or import |
| No invite-from-import | Auth has waitlist/approval messaging; no bulk invite + set-password from import job |

### 1.6 Architecture notes

- Preview and commit are **separate** operations (mandatory).
- Passwords: generate invite token server-side; student sets password. Never accept Excel passwords.
- Import job + row-result tables (Agent C) own audit; AdminShell “Bulk Student Import” + “Import History” own UX.

---

## 2. Class workflow

### 2.1 Goal

From curriculum structure to a student joining a live session and later watching a recording — only for enrolled batch members.

### 2.2 Target flow

```
Course → Module → Batch → Timetable → Class session
      → Student schedule → Live join → Completion → Recording
```

| Step | Owner | Notes |
|------|-------|-------|
| Course | Main app | Container for modules (schema extension) |
| Module | Main app | Ordered units under a course; tags attach here and/or session |
| Batch | Existing `LearningBatch` | Add stable `batch_code`; enrollments gate visibility |
| Timetable | New recurring rows | Generate concrete `class_sessions` for a date range |
| Class session | Extend `ClassSession` | Add `meeting_url`, `recording_url`, materials refs, module/tag FKs |
| Student schedule | `/api/v1/schedule/*` | Only sessions for enrolled `batch_id`s |
| Live join | Student UI | Join enabled only when session is **live** (see decision below) |
| Completion | Admin (manual) | Transition `live` → `completed` |
| Recording | Admin after class | Set `recording_url`; student sees when `completed` |

### 2.3 Decision: frontend `live` vs DB status (explicit)

**Mismatch today**

- DB enum `ClassSessionStatus`: `scheduled` | `completed` | `cancelled` only (`models.py`).
- Student `LiveClassesPage` treats `session.status === 'live'` as the only Join-enabled state; otherwise Join is disabled.
- Upcoming API filters `status == SCHEDULED` only — so a real API session never returns `live`.
- UI also blends `DUMMY_UPCOMING_SESSIONS` when empty / for demo users.

**Decision (safe; mandatory “replace dummy with real data”)**

1. **Extend persisted status** to include `live` (and keep `scheduled`, `completed`, `cancelled`).
2. **First release:** live class status is **manually controlled by admin** (go-live / complete). Do **not** invent Join enablement solely in the browser from wall-clock. Cron/window auto-promote is deferred.
3. API responses return the **DB status string** unchanged; frontend maps:
   - `live` → Join enabled
   - `scheduled` → Join disabled (“Join when class is live”)
   - `completed` → show recording if present
   - `cancelled` → no Join
4. Schedule UI track id `'live'` (`ScheduleTrackId`) remains a **calendar track label**, not a DB status. Do not conflate track id with `ClassSession.status`.
5. Dummy blend is removed for students with real enrollments + sessions; fixture seed may still use demo sessions with real statuses.

### 2.4 Visibility rule

A class appears on a student’s schedule **iff** there is a `batch_enrollments` row for that student and the session’s `batch_id`. Tags/modules filter admin views; they do not bypass enrollment.

### 2.5 Current mismatches (evidence)

| Gap | Evidence |
|-----|----------|
| No `live` status | `ClassSessionStatus` enum |
| Join never enables from API | `LiveClassesPage` vs `schedule.py` upcoming filter |
| No meeting/recording fields | `ClassSession` columns: title/topic/date/times/status only |
| No course/module/timetable | Not in models |
| Admin “Classes” is batch CRUD | `ClassesView.tsx` manages batches, not session lifecycle |
| Dummy schedule | `blendStudentScheduleDummyIfNeeded` / `DUMMY_UPCOMING_SESSIONS` |

---

## 3. HackerRank-style workflow (internal module)

### 3.1 Goal

Internal coding-challenge judge (not external HackerRank): sample run for feedback, hidden tests for score, persisted proof for admin.

### 3.2 Target flow

```
Challenge library → Test cases → Batch assignment
      → Student Run → Sample output → Submit → Hidden tests
      → Score → Persisted submission → Admin result view
```

| Step | Contract |
|------|----------|
| Challenge library | Admin CRUD: title, prompt, language (**Python** / **JavaScript** v1), difficulty, time limit, starter code |
| Test cases | `visibility = sample \| hidden`; stdin/expected stdout (or structured compare); weight |
| Batch assignment | Link challenge ↔ batch (+ optional window); only enrolled students see it |
| Run | `POST` execution API with **sample** tests only; return stdout/stderr/timing; **not** completion |
| Submit | Server re-runs **hidden** tests via same executor; compute score; persist |
| Score | Weighted pass ratio; status `passed`/`failed`/`error`/`timeout` |
| Persisted submission | Source, language, score, per-test results (hide hidden expected from student), timestamps |
| Admin result view | Per assignment / per student matrix; exportable |

### 3.3 Execution contract (mandatory)

- **Must** use real backend execution (existing pattern: `backend/app/api/v1/execute.py` + `backend/executors/*`).
- Run and Submit both call the executor; Submit adds judge orchestration and persistence.
- **Unacceptable as completion proof:**
  - Browser `localStorage` flags
  - Client-only keyword / `mustInclude` checks
  - “Ran locally” toasts without server judge

### 3.4 Current mismatches (evidence)

| Gap | Evidence |
|-----|----------|
| Demo panel only | `HackerRankPanel.tsx` + `assignment-demo-data` |
| localStorage submissions | `SUBMIT_KEY = 'cq-hackerrank-submissions'` |
| Keyword “judge” | `source.includes(challenge.mustInclude)` |
| Run is local toast | `handleRun` does not call execute API |
| No challenge/test/assignment schema | Existing `Submission` model is quiz/exercise-oriented, not coding-judge cases |
| Executor exists but unwired to assignments | `/api/v1/execute` health/metrics present |

### 3.5 Security notes (risk-linked)

- Hidden tests never shipped to the browser before submit grading.
- Timeouts and language allow-list enforced server-side (executor already caps timeout). **v1 allow-list: Python and JavaScript only.**
- Rate-limit Run/Submit per user.

---

## 4. Jobs workflow

### 4.1 Goal

Produce student-visible, approved, enrichments-backed jobs with readiness quizzes — with full lineage on every generated output.

### 4.2 Target flow

```
Scrape → Deduplicate → Link validation → JD fetch
      → Role mapping → Level mapping → Skill extraction
      → Enrichment review → Approval → Quiz-pack mapping
      → Student job detail → Readiness attempt
```

| Step | Producer (target) | Consumer / SoT |
|------|-------------------|----------------|
| Scrape | `codequest-jobs-ops` scrapers | Emits versioned job manifest (not silent prod dual-write) |
| Deduplicate | Ops + main ingest | Key: `(source, job_url)` / stable `CQJ-*` job_id |
| Link validation | Ops or main `job_link_checker` | Writes `link_status` via main ingest API |
| JD fetch | Ops | Status + summary payload in enrichment draft |
| Role / level mapping | Ops rules (`enrichment.py` rules-v1) + taxonomy aligned to `job_role_seed.py` | Draft enrichment rows |
| Skill extraction | Ops lexicon / rules | JSON skill arrays (no forced normalize) |
| Enrichment review | Main AdminShell | Human edits; `manual_review_needed` |
| Approval | Main app JWT admin | Only `APPROVED` enrichment overlays are student-visible |
| Quiz-pack mapping | Ops generates draft packs; main versions + approves | Student sees only APPROVED pack versions; existing `active` packs may remain as **legacy**; **new publication requires approval** |
| Student job detail | Main Job Board | Join `scraped_jobs` + approved `job_enrichments` |
| Readiness attempt | Main app | Persist attempts/answers (catalog-attempt pattern exists for other quizzes; pack attempts are a gap) |

### 4.3 Required lineage on every generated output

Every pipeline artifact (manifest, CSV, enrichment draft, quiz-pack draft, ingest receipt) **must** include:

| Field | Purpose |
|-------|---------|
| `pipeline_run_id` | Correlate scrape → quizzes |
| `source_repository_sha` | Jobs-ops (and/or main) commit that produced rules |
| `rules_or_generator_version` | e.g. `rules-v1`, quiz generator semver |
| `input_hash` | Hash of inputs (URLs list, family filter, prior enrichment set) |
| `created_at` | UTC timestamp |
| `row_counts` | found / saved / skipped / rejected / updated |
| `rejected_row_reasons` | Aggregated codes + sample rows |

**Current gap:** `job_scrape_runs` audits counts/errors but lacks SHA, rules version, and input hash. Sister pipeline prints summaries; no uniform lineage schema. Quiz packs lack approval/version fields (`active` only).

### 4.4 Repository boundary (conflict callout)

| Current (evidence) | Target (mandatory) |
|--------------------|--------------------|
| Sister `sync_contract.md`: “writes the same Postgres tables” | Sister is producer only |
| `codequest_sync.py` dual-writes `scraped_jobs` + `job_scrape_runs` via `CODEQUEST_DATABASE_URL` | Ingest via versioned manifest or signed API into main |
| Sister `enrichment.py` / `quiz_packs.py` write enrichments & packs in shared DB | Draft artifacts → main review/approve |

**Evidence does not make dual-write “safe”** — it makes the mandatory decision *more* urgent. Dual-write remains the largest ops risk until the contract lands.

### 4.5 Preserve separation

- Never mutate scrape title/company/url for “enrichment.”
- Student board reads enrichment overlay only when `approved_status` allows publication.
- Generated quiz packs: draft → version → approve → link from enrichment → student attempt.

---

## 5. Mailing workflow

### 5.1 Goal

Campaign mail with audience targeting, identical preview/delivery HTML, and delivery history — without expanding admin-key browser auth.

### 5.2 Target flow

```
Template → Audience selection → Preview → Test send
        → Dry run → Live send → Recipient delivery history
```

| Step | Behavior |
|------|----------|
| Template | Stored template with variables; renders **HTML + plain text** |
| Audience | Resolve recipient set (see targeting) |
| Preview | Same backend renderer as send; returns html + text + subject |
| Test send | Single address; still uses production renderer |
| Dry run | Resolve audience + render; **send count = 0**; return would-send list size |
| Live send | JWT **`super_admin`** + feature flag; enqueue/send; write recipient events |
| Delivery history | Per campaign: queued / sent / failed / bounced (as transport allows) |

### 5.3 Targeting

| Mode | Resolution |
|------|------------|
| Selected students | Explicit user IDs / emails |
| Batch | All active student enrollments for `batch_id` / `batch_code` |
| Student tags | Users carrying any/all selected tags |
| Role family | `selected_role_id` ∈ family (via `job_roles.role_family` or learning role map) |
| All active students | `role=student` and `is_active=true` |

### 5.4 Renderer rule (mandatory)

- **One** backend render function for preview and send.
- Preview HTML **must** byte-equal (or normalized-equal) delivered HTML for the same template version + variable payload.
- Templates always emit HTML + plain-text alternatives (multipart).

### 5.5 Current mismatches (evidence)

| Gap | Evidence |
|-----|----------|
| Job digest only | `job_email.build_digest` + `/api/admin/jobs/email-preview` / send modes `test`/`dry_run`/`live` |
| Preview ≈ send for digests | Same `build_digest` used — **pattern to reuse** for general portal |
| Audience = selected emails / all students | `EmailStationView` loads students via JWT then send path still tied to JobSpy admin key UX |
| Browser admin key | `getJobSpyAdminKey` / `X-Admin-Key` — do not expand; migrate sends to JWT |
| No template library / campaigns / delivery events | Digest is ad-hoc subject/intro, not templated campaigns |
| No batch/tag/role-family targeting | UI checkbox list only |
| Plain text | Digest builds HTML; ensure multipart text part is first-class in V2 |

### 5.6 Auth decision

Primary: JWT `require_admin` for preview/test/dry_run. **Live send requires `super_admin`.** Keep `X-Admin-Key` only for non-browser ops scripts if still required; Email Station must not teach admins to paste keys into localStorage long-term. Roster student invites use **Brevo**.

---

## 6. Cross-workflow state machines (summary)

```mermaid
flowchart LR
  subgraph bulk [Bulk import]
    U[Upload] --> P[Preview]
    P --> C[Commit]
    C --> I[Invite]
  end
  subgraph class [Class]
    T[Timetable] --> S[scheduled]
    S --> L[live]
    L --> D[completed]
    D --> R[recording]
  end
  subgraph judge [Coding judge]
    Run[Run samples] --> Sub[Submit hidden]
    Sub --> Pers[Persisted score]
  end
  subgraph jobs [Jobs]
    Sc[Scrape artifact] --> En[Enrichment draft]
    En --> Ap[Approve]
    Ap --> Stu[Student visible]
    Stu --> Att[Readiness attempt]
  end
  subgraph mail [Mail]
    Tpl[Template] --> Prev[Preview]
    Prev --> Dry[Dry run]
    Dry --> LiveSend[Live send]
  end
```

---

## 7. Risk register

| ID | Area | Risk | Severity | Likelihood | Mitigation |
|----|------|------|----------|------------|------------|
| R1 | Jobs | Sister repo dual-writes production/shared Postgres | Critical | High (current design) | Versioned manifest / signed ingest API; revoke direct `CODEQUEST_DATABASE_URL` writes from ops for prod |
| R2 | Jobs | Taxonomy drift (`role_taxonomy.py` vs `job_role_seed.py`) | High | Medium | Single seed export; CI diff; lineage records SHA |
| R3 | Bulk | Duplicate students/enrollments on re-import | High | High if naive | Idempotent email+batch_code; unique enrollment already helps |
| R4 | Bulk | Password leakage via Excel | Critical | Medium if allowed | Reject password columns; invite-only |
| R5 | Bulk | Wrong batch_code mass-enrolls cohort | High | Medium | Preview with batch name confirmation; dry-run counts |
| R6 | Class | Frontend waits for `live` that DB never emits | High | Certain today | Add `live` status + transition API; remove dummy blend for real enrollments |
| R7 | Class | Join links exposed to non-enrolled users | High | Medium if miswired | Enrollment check on join URL endpoint |
| R8 | Class | Timezone / IST vs UTC Join window errors | Medium | High | Persist status transitions; store timezone explicitly |
| R9 | Judge | localStorage / keyword “passed” treated as progress | High | Certain today | Backend judge only; ignore client flags |
| R10 | Judge | Hidden tests leaked to client | High | Medium | Sample-only on Run; grade on server |
| R11 | Judge | Executor abuse / resource exhaustion | High | Medium | Auth, rate limits, timeouts (existing caps) |
| R12 | Jobs | Unapproved enrichments / quiz packs shown to students | High | Medium | Gate on `approved_status` + pack version approve |
| R13 | Jobs | Missing lineage → unreproducible “bad” quiz packs | Medium | High today | Mandatory output fields on all artifacts |
| R14 | Mail | Preview HTML ≠ sent HTML | High | Medium if dual renderers | Single renderer function |
| R15 | Mail | Accidental live send to all students | Critical | Medium | Dry run mandatory UI step; feature flag; confirmation count |
| R16 | Mail | Admin-key in browser localStorage | High | Current Email Station | JWT-only path for portal |
| R17 | Auth | Expanding admin-key surface across new ops | High | Medium | Constitution: JWT primary |
| R18 | Schema | Parallel “second platform” tables in ops DB diverge | Medium | High if dual SoT | Ops local DB = scratch; main SoT for student-facing |
| R19 | Data | Dummy Live Classes / demo HackerRank confuse UAT | Medium | Certain | Feature flags; empty states; fixture-only seeds |
| R20 | Process | Implementing before contract (jobs) causes rewrite | High | Medium | Jobs ops contract branch before enrichment UI polish |

---

## 8. Test matrix (output-based proof)

Proof means **observable artifacts**, not “page loaded.”

### 8.1 Bulk student Excel

| # | Scenario | Required output proof |
|---|----------|---------------------|
| B1 | Happy path 3 new rows | Import job `COMMITTED`; 3 users; 3 enrollments; report 3× `created` |
| B2 | Re-upload same file | 0 new users; 0 new enrollments; report `unchanged`/`updated`; same user IDs |
| B3 | Existing email, new batch | 1 user; +1 enrollment; no second user |
| B4 | Invalid email / missing batch_code | Row `ERROR`; commit skips; error report downloadable |
| B5 | Password column present | Upload/parse rejected; no staging commit |
| B6 | `send_invite=true` | Invite event `queued/sent`; login requires set-password; no Excel password |
| B7 | Preview ≠ commit | After preview only: user count unchanged |

### 8.2 Class workflow

| # | Scenario | Required output proof |
|---|----------|---------------------|
| C1 | Timetable generates sessions | N `class_sessions` for batch; status `scheduled` |
| C2 | Enrolled student schedule | Session appears in `/schedule/calendar` and Live Classes |
| C3 | Non-enrolled student | Session absent |
| C4 | Transition to `live` | API returns `status=live`; Join enabled; meeting URL resolvable |
| C5 | Complete + recording | `status=completed`; recording URL visible; Join disabled |
| C6 | Cancelled | Join disabled; not in upcoming |
| C7 | No dummy blend | Enrolled student with empty real schedule sees empty state, not demo titles |

### 8.3 HackerRank-style judge

| # | Scenario | Required output proof |
|---|----------|---------------------|
| H1 | Run sample | Executor response with stdout; **no** submission row marked passed |
| H2 | Submit pass | DB submission: score, hidden results summary, `passed` |
| H3 | Submit fail | `failed`; student cannot flip via localStorage |
| H4 | Clear localStorage | Admin result unchanged (server truth) |
| H5 | Keyword-only code | Fails hidden tests even if `mustInclude` string present |
| H6 | Admin view | Shows persisted source + score for batch assignment |
| H7 | Other batch | Student cannot access assignment |

### 8.4 Jobs workflow

| # | Scenario | Required output proof |
|---|----------|---------------------|
| J1 | Scrape artifact | Manifest with all lineage fields + row counts |
| J2 | Dedupe | Second scrape: `skipped_duplicates` > 0; no duplicate `(source,job_url)` |
| J3 | Link validation | `link_status` transitions recorded with run id |
| J4 | Enrichment draft | Draft rows not student-visible until approve |
| J5 | Approve | Student detail shows role/skills only after approve |
| J6 | Quiz pack version | Draft pack invisible; after approve, readiness start works |
| J7 | Readiness attempt | Persisted attempt + answers + score in main DB |
| J8 | Rejected rows | `rejected_row_reasons` non-empty when invalid mappings |
| J9 | Contract | Ops run without direct prod table write (or feature-flagged legacy path documented as debt) |

### 8.5 Mailing workflow

| # | Scenario | Required output proof |
|---|----------|---------------------|
| M1 | Preview | html + text + subject from renderer |
| M2 | Preview == send body | Hash(preview.html) == Hash(sent.html) for same payload |
| M3 | Test send | One recipient event; transport mock/assert |
| M4 | Dry run | `sent=0`; audience count matches selection |
| M5 | Live send batch audience | Only that batch’s active students receive |
| M6 | Tag / role-family targeting | Recipient set matches query fixture |
| M7 | Delivery history | Campaign shows per-recipient statuses |
| M8 | JWT only | Portal works without `X-Admin-Key` in browser |

---

## 9. What remains untested today

Honest inventory against `4f64764e` / jobs-ops `3ac1e3dc`:

| Area | Exists / partial | Untested or missing as product workflow |
|------|------------------|----------------------------------------|
| Bulk Excel students | — | Entire workflow (no import job, no invite-from-Excel, no error report) |
| Single student CRUD | Admin API + UI | Password-from-admin path exists; not invite-based rostering |
| Batch enrollments | Model + admin class detail | No Excel-driven idempotent enroll |
| Class sessions | Table + schedule read APIs + seeds | No `live`, meeting/recording, timetable, enrollment-gated Join e2e |
| Live Classes UI | Page + dummy blend | Join path never proven with real `live` status |
| Coding executor | `/api/v1/execute` + unit/health metrics | Not wired to assignment judge or persisted scoring |
| HackerRank panel | Demo UI | localStorage/keyword only — **not** valid proof |
| Job scrape (main) | JobSpy admin + `job_scrape_runs` | Lineage fields incomplete |
| Job scrape (ops) | Full sister pipeline | Dual-write to shared DB; no signed manifest contract tests |
| Link checker | Main service + ops step | Cross-repo ownership / single writer not enforced in tests |
| Enrichment import | Schema + import services/docs | Approval UX + student gate need end-to-end proof |
| Quiz packs | Tables + generators | Versioning/approval before publication untested |
| Job readiness attempts | Catalog quiz attempts exist elsewhere | Pack-linked readiness attempts not productized |
| Job digest mail | Preview/test/dry_run/live tests (`test_job_email_flow.py`) | General mailing portal, tags/batch targeting, delivery history, JWT-only portal |
| Admin-key vs JWT | Dual auth in jobs deps | Shrinkage of browser key not tested as acceptance |

---

## 10. Implementation sequencing hints (for coordinator)

Safe parallelization after schema/API contracts exist:

| Track | Depends on |
|-------|------------|
| Bulk student + batch_code | Schema: import jobs, batch_code, tags, invite tokens |
| Class scheduling + `live` status | Schema: session fields; enrollment already exists |
| Jobs ops contract | **Blocks** safe enrichment/quiz automation in prod |
| JD enrichment review UI | Ingest + approval APIs in main |
| Job readiness attempts | Approved packs + attempt tables |
| Coding assignment judge | Challenge schema + execute judge API |
| Mailing portal V2 | Templates/campaigns; can reuse digest renderer pattern |
| AdminShell wiring | Per-domain APIs stable |
| Student frontend integration | After APIs return real statuses (no dummy) |

---

## 11. Decisions — decided vs still open

### 11.1 Decided (Phase 31A approved defaults)

1. Invite email provider for roster invites: **Brevo**.
2. `scheduled → live` (first release): **manually controlled by admin** (cron/auto deferred).
3. Coding languages v1 allow-list: **Python** and **JavaScript**.
4. Student-visible enrichment overlays and quiz packs: **APPROVED only** (existing `active` packs may remain as legacy; new publication requires approval).
5. Live email send and destructive bulk import commit: require **`super_admin`**.
6. No dual writes to production Postgres; jobs-ops emits manifests/signed payloads only.

### 11.2 Still open (do not block planning)

1. Cutover date to disable sister dual-write once ingest API ships.
2. Whether quiz-pack “workbench” coding questions use the same judge as HackerRank-style assignments.
3. Import of deactivated users: skip vs reactivate.
4. Workflow Board: persist server-side vs demote to client-only tool.

---

## 12. Document status

| Question | Answer |
|----------|--------|
| What currently works? | Admin student/batch CRUD; schedule read for `scheduled` sessions; job scrape/enrichment foundations; job digest preview/dry_run/live; code executor service |
| What is dummy/incomplete? | Live Classes blend + `live` Join; HackerRank localStorage; jobs dual-write; no bulk Excel; no general mailing portal |
| Plan ready for implementation review? | **Yes** — workflows, risks, and output proofs are specified; schema/API details deferred to sibling admin-ops docs |

**Path written:** `docs/admin-ops/WORKFLOWS_RISKS_AND_TEST_MATRIX.md`
