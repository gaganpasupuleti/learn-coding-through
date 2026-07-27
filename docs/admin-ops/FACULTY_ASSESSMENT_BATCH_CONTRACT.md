# Faculty Assessment & Batch Contract (Frozen)

**Status:** FROZEN for coordinator approval — Agents B–F must wait before implementing.  
**Branch:** `phase-31b-a-contract-audit` @ `a318c95447aa3fb0200373f47db7a8fd2a3ab4bb` (PR #117 HEAD)  
**Stacked on:** faculty Admin shell (7-nav) — Dashboard · Students · Batches · Jobs Management · Assessments · Mailing · Governance  
**Workbook source:** Embedded sheet contracts from master prompt. Physical file `CodeQuest_Faculty_Quiz_Batch_Upload_Schema.xlsx` is **MISSING locally** and must be added later through the normal repository workflow.  
**Companion docs:** [FACULTY_UPLOAD_SCHEMA.md](./FACULTY_UPLOAD_SCHEMA.md), [FACULTY_OPERATIONS_IMPACT_REVIEW.md](./FACULTY_OPERATIONS_IMPACT_REVIEW.md)

---

## 1. Ownership boundary (non-negotiable)

| Domain | Own / use | Do not touch |
|--------|-----------|--------------|
| Faculty Assessments | `QuizCatalog`, `QuizCatalogQuestion`, `QuizCatalogAttempt` | `QuizPack`, `QuizPackQuestion`, job enrichment quiz generation (`generate_job_family_quiz_packs.py`, enrichment `quiz_pack_id` linking) |
| Faculty Batches / roster | `LearningBatch`, `BatchEnrollment`, `User` | Career roadmap `Quiz` / `QuizQuestion` / stage `Submission` paths unless an explicit later phase says so |
| Faculty tags | New normalized tag tables (see schema delta) | `localStorage` tags; job enrichment skill JSON |
| Jobs Management | Unchanged in this phase | Do not route Assessments through packs |

**Confirm:** Faculty Assessments must **not** modify QuizPack / QuizPackQuestion / job enrichment quiz generation. Job-readiness packs remain a separate product path (Jobs Management / follow-up §§5–7 in `ADMIN_PRODUCT_FOLLOWUP_BRANCHES.md`).

---

## 2. Identifier map (stable faculty keys)

| Faculty key | Backend target | Rules |
|-------------|----------------|-------|
| `quiz_code` | `QuizCatalog.slug` | `[a-z0-9-]+`, unique, immutable after any attempt or assignment exists |
| `question_code` | New `QuizCatalogQuestion.question_code` | Unique within quiz; immutable after attempts reference that question |
| `assignment_code` | New `QuizAssignment.assignment_code` | Globally unique; faculty never sends numeric DB ids for normal upload |
| `batch_code` | New `LearningBatch.batch_code` | Unique, immutable once referenced by enrollment/assignment/import |
| Student natural key | `normalize(email)` + `batch_code` | Idempotent enroll; no password columns ever |

Numeric `existing_*_id` columns are optional resolve aids for UPDATE/ARCHIVE/DELETE/RESTORE when codes alone are ambiguous; faculty uploads must not require them for CREATE.

---

## 3. Contract matrix (workbook → backend)

Status legend: **already supported** · **transformation required** · **schema required** · **API required** · **UI only** · **deferred**

### 3.1 Quiz_Catalog

| Concept | Status | Notes |
|---------|--------|-------|
| `quiz_code` → slug | already supported | Exists as `QuizCatalog.slug`; faculty alias rename is transformation |
| `quiz_title` → title | already supported | |
| `description` | already supported | |
| `difficulty` | already supported | String today (`beginner` default on import) |
| `duration_minutes` ↔ `estimated_time` | transformation required | Store numeric minutes; derive student `estimatedTime` string (`"{n} min"`) |
| `subject`, `topic` | schema required | Not on `QuizCatalog` today |
| `pass_percentage`, `attempts_allowed`, `shuffle_questions` | schema required | Attempt engine shuffles today; no per-quiz allow/limit/pass columns |
| `status` (+ archive/restore) | schema required | No status/`archived_at` today; public catalog lists all rows |
| `action` CREATE/UPDATE/ARCHIVE/DELETE/RESTORE | API required | Only direct `POST /admin/quiz-bank/import` (append questions) exists |
| `existing_quiz_id`, `notes` | API required / UI only | Notes may stay import-row only (no durable column unless Agent B proves need) |
| Preview ≠ commit | API required | Current import commits immediately |
| Safe delete impact | API required | No delete/impact endpoint; ORM cascades questions; attempts FK has no ON DELETE CASCADE |

### 3.2 Quiz_Questions

| Concept | Status | Notes |
|---------|--------|-------|
| Core text fields (title/prompt/explanation/code/language) | already supported | Mapped via quiz-bank import |
| Engine types (mcq…scenario) | already supported | Normalized in `quiz_engine.normalize_question_type` |
| `option_a`…`option_f` → `options_json` | transformation required | Faculty columns → array; never ask faculty for zero-based index |
| `correct_option` A–F → `correct_index` | transformation required | A→0 … F→5 |
| `answer_text` → `answer` | transformation required | Alias only |
| `acceptable_answers`, `expected_output` | already supported | Pipe-split lists today |
| `question_order` → `order` | already supported | |
| `question_code`, `marks`, per-question `topic`/`difficulty` | schema required | Missing |
| Soft delete / RESTORE question | schema required | No soft-delete flag today |
| Dedupe on re-import | API required | Current import **appends** questions; duplicates possible |
| Historical attempt safety on edit/delete | API required | Attempts store question ids + JSON answers |

### 3.3 Quiz_Assignments

| Concept | Status | Notes |
|---------|--------|-------|
| Entire assignment entity | schema required + API required | No assignment table; attempts are slug-initiated only |
| `quiz_code` / `batch_code` resolve | API required | |
| Publish / close / window / attempt limits | schema required + API required | |
| Student visibility = enrolled + PUBLISHED | API required | Student catalog is currently global/public |
| Results by assignment | API required | Admin results follow-up; out of first UI slice unless coordinator expands |

### 3.4 Batch_Catalog

| Concept | Status | Notes |
|---------|--------|-------|
| name/track/days/time_ist/mode/start_date/seats_total | already supported | Admin CRUD exists |
| `batch_code` | schema required | Planned in Phase 31a ERD; not migrated |
| `end_date`, batch `status`/`is_active`, `cohort_name` | schema required | Freeze: add `end_date`, `is_active` (archive), optional `cohort_name` on batch |
| `mentor_email` resolve | transformation required + API required | Model has `mentor_user_id`; API returns `mentor_name` only |
| Bulk preview/commit | API required | Single-row POST/PATCH/DELETE only |
| Hard delete with history | already supported (unsafe) | `DELETE /admin/batches/{id}` cascades enrollments/sessions — policy replaces with archive |

### 3.5 Student_Batch_Upload

| Concept | Status | Notes |
|---------|--------|-------|
| User email/full_name/is_active/cohort_name | already supported | Single-student CRUD; soft-delete = deactivate |
| Free-text `batch_name` on User | already supported (wrong target) | Does **not** create `BatchEnrollment` |
| Enrollment via `batch_code` | schema required (`batch_code`) + API required | Unique `(batch_id, user_id)` exists |
| Enrollment lifecycle status | schema required | Planned; freeze for this phase |
| Persistent tags | schema required + API required | |
| Preview/commit + invites after commit | API required | Mirror job-enrichment preview/commit pattern |
| Password columns | already supported (reject) | Freeze: reject whole file if password-like columns present |

---

## 4. Schema delta (smallest justified set)

Agent B implements only what this freeze lists. Types are indicative.

### 4.1 Extend `learning_batches`

```
batch_code     VARCHAR(64) NULL UNIQUE  -- backfill slug from name, then NOT NULL
end_date       DATE NULL
is_active      BOOLEAN NOT NULL DEFAULT TRUE
cohort_name    VARCHAR(120) NULL
updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

### 4.2 Extend `batch_enrollments`

```
status                 TEXT NOT NULL DEFAULT 'active'
  -- invited | active | paused | withdrawn | completed
source_import_job_id   INT NULL  -- FK admin_import_jobs when present
updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
```

Keep unique `(batch_id, user_id)`.

### 4.3 Extend `quiz_catalog`

```
subject            VARCHAR(120) NULL
topic              VARCHAR(120) NULL
duration_minutes   INT NULL
pass_percentage    INT NOT NULL DEFAULT 70
attempts_allowed   INT NULL          -- NULL = unlimited
shuffle_questions  BOOLEAN NOT NULL DEFAULT TRUE
status             TEXT NOT NULL DEFAULT 'draft'
  -- draft | published | archived
archived_at        TIMESTAMPTZ NULL
updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()  -- if missing in DB
```

Backfill: existing rows → `status=published`, `duration_minutes` parsed from `estimated_time` when possible, else 10.

### 4.4 Extend `quiz_catalog_questions`

```
question_code   VARCHAR(80) NULL
marks           INT NOT NULL DEFAULT 1
topic           VARCHAR(120) NULL
difficulty      VARCHAR(50) NULL
is_active       BOOLEAN NOT NULL DEFAULT TRUE   -- soft delete
updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
UNIQUE (quiz_id, question_code)  -- after backfill
```

Backfill `question_code` as `q-{order}` or `q-{id}`; preserve `options_json` / `correct_index` / answer fields / student engine behavior.

### 4.5 New `quiz_assignments`

```
id                   SERIAL PK
assignment_code      VARCHAR(80) NOT NULL UNIQUE
quiz_id              INT NOT NULL → quiz_catalog.id
batch_id             INT NOT NULL → learning_batches.id
title                VARCHAR(255) NOT NULL
available_from       TIMESTAMPTZ NULL
due_at               TIMESTAMPTZ NULL
attempts_allowed     INT NULL
pass_percentage      INT NULL          -- NULL = inherit quiz
shuffle_questions    BOOLEAN NOT NULL DEFAULT TRUE
shuffle_options      BOOLEAN NOT NULL DEFAULT TRUE
status               TEXT NOT NULL DEFAULT 'draft'
  -- draft | published | closed | archived
instructions         TEXT NULL
created_by_user_id   INT NOT NULL → users.id
created_at / updated_at
UNIQUE (quiz_id, batch_id, assignment_code)  -- assignment_code already unique globally; keep global UK
INDEX (batch_id, status)
INDEX (quiz_id, status)
```

Optional later: `quiz_catalog_attempts.assignment_id` nullable FK — **freeze for Agent B if student start-under-assignment ships in same parent**; otherwise Agent C may add in a follow-up migration only with coordinator approval. Prefer adding nullable `assignment_id` now so attempts can bind without a second freeze.

### 4.6 Student tags

```
student_tags (
  id, slug UNIQUE, label, created_at
)
student_tag_links (
  id, user_id → users.id, tag_id → student_tags.id,
  UNIQUE (user_id, tag_id)
)
```

### 4.7 Reusable import audit

```
admin_import_jobs (
  id, kind,  -- quiz_catalog | quiz_questions | quiz_assignments | batch_catalog | student_batch
  phase,     -- preview | commit
  status, source_filename, checksum,
  preview_token,  -- or content hash
  uploaded_by_user_id,
  inserted_count, updated_count, skipped_count, rejected_count, archived_count, deleted_count,
  preview_job_id NULL,
  error_summary, started_at, completed_at, created_at
)
admin_import_rows (
  id, job_id, row_number, row_status, message, raw_reference, entity_key, created_at
)
```

Preview jobs never write durable domain rows (users, enrollments, quizzes, assignments). Ephemeral preview job/row audit rows are allowed.

### 4.8 Explicit non-schema (this freeze)

- No `QuizPack` / enrichment changes  
- No coding-assignment judge tables  
- No mail campaign tables  
- No courses/modules curriculum graph (unless coordinator expands)  
- No physical workbook binary in this PR  

---

## 5. API contract (for frontend Agents E/F)

Base: JWT admin via `require_admin` unless noted. Paths under `/api/v1/admin/...`. CamelCase JSON in responses to match existing Admin/student clients where practical; snake_case acceptable if consistent with existing admin schemas — **freeze: use snake_case in new admin ops APIs** to match `BatchListResponse` / import result style already used in admin schemas; student-facing catalog may keep camelCase.

### 5.1 Quiz library

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/assessments/quizzes` | List: code, title, subject, topic, difficulty, question_count, assignment_count, status, updated_at |
| GET | `/assessments/quizzes/{quiz_code}` | Detail + questions (admin may see answers) |
| POST | `/assessments/quizzes` | Create |
| PATCH | `/assessments/quizzes/{quiz_code}` | Update (block code change if attempts/assignments) |
| POST | `/assessments/quizzes/{quiz_code}/duplicate` | Copy quiz + questions; new code required |
| POST | `/assessments/quizzes/{quiz_code}/archive` | Soft archive |
| POST | `/assessments/quizzes/{quiz_code}/restore` | Restore archived → draft or previous non-archived status |
| GET | `/assessments/quizzes/{quiz_code}/delete-impact` | Counts + `delete_allowed` + `recommended_action` |
| DELETE | `/assessments/quizzes/{quiz_code}` | Hard delete only when allowed |

**Delete-impact response (freeze):**

```json
{
  "quiz_code": "html-basics",
  "attempt_count": 12,
  "assignment_count": 2,
  "question_count": 10,
  "delete_allowed": false,
  "recommended_action": "archive",
  "blocking_reasons": ["has_attempts", "has_assignments"]
}
```

Hard delete with attempts → **409**. Unused quiz → hard delete allowed for `super_admin` (or admin if zero attempts **and** zero assignments — see permissions).

### 5.2 Questions

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/assessments/quizzes/{quiz_code}/questions` | Create |
| PATCH | `/assessments/questions/{question_id}` | Update |
| POST | `/assessments/questions/{question_id}/duplicate` | Duplicate within quiz |
| DELETE | `/assessments/questions/{question_id}` | Soft-delete if attempts exist; hard if unused |
| PUT | `/assessments/quizzes/{quiz_code}/questions/reorder` | `{ question_codes: string[] }` or ids |

### 5.3 Upload preview / commit (quizzes + questions; assignments optional same shape)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/assessments/upload/template` | Versioned XLSX/CSV matching frozen sheets |
| POST | `/assessments/upload/preview` | Parse, transform A–F, validate, **no domain writes** |
| POST | `/assessments/upload/commit` | Requires matching `preview_token`; transactional |

**Preview response (freeze):**

```json
{
  "preview_token": "…",
  "checksum": "sha256:…",
  "kind": "quiz_questions",
  "forecast": {
    "insert": 10,
    "update": 2,
    "archive": 0,
    "delete": 0,
    "skip": 1,
    "reject": 3
  },
  "impact": { "quizzes_touched": 2, "questions_touched": 15 },
  "rows": [
    {
      "row_number": 2,
      "action": "CREATE",
      "status": "valid",
      "entity_key": "html-basics/q-intro-1",
      "message": null
    }
  ],
  "errors": [{ "row": 5, "detail": "correct_option out of range" }]
}
```

**Commit response (freeze):** same counters as durable outcomes + `import_job_id`.

Legacy `POST /admin/quiz-bank/import` remains until UI cutover; new UI must use preview/commit. Do not expand the legacy path.

### 5.4 Assignments

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/assessments/assignments?quiz_code=&batch_code=` | List |
| POST | `/assessments/assignments` | Create (resolve codes) |
| PATCH | `/assessments/assignments/{assignment_code}` | Update |
| POST | `/assessments/assignments/{assignment_code}/publish` | → published |
| POST | `/assessments/assignments/{assignment_code}/close` | → closed (block new attempts) |

Publish blocked with **409** if quiz has zero active questions.

### 5.5 Student assignment visibility (minimal; Agent C)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/quiz/assigned` | JWT student: published assignments for enrolled batches within window |
| POST | `/api/v1/quiz/catalog/{slug}/attempts/start` | Existing; extend to require assignment when quiz is assignment-only / enforce window + attempt limits |

**Freeze decision:** Keep public `GET /quiz/catalog` for open library quizzes with `status=published` and no batch restriction. Assigned-only visibility is additive via `/quiz/assigned` + start-time checks. Do not silently remove open catalog without a student FE phase.

### 5.6 Batches / students (Agent D)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/batches/template` | Faculty Batch_Catalog template |
| GET | `/batches/export` | Include `batch_code`, ids, enrollment counts |
| POST | `/batches/import/preview` | No writes |
| POST | `/batches/import/commit` | Create/update/archive |
| POST | `/students/import/preview` | No users/enrollments/tags/email |
| POST | `/students/import/commit` | Idempotent email+batch_code; tags; seats sync; invite after commit only |
| POST/PATCH/DELETE | existing `/batches`, `/students` | Keep; add `batch_code` on responses |

**Commit counters (freeze):** `inserted`, `updated`, `skipped`, `rejected`, `archived` (batches), row errors array.

### 5.7 Permissions matrix

| Action | `admin` | `super_admin` |
|--------|---------|---------------|
| Preview any import | ✓ | ✓ |
| Commit non-destructive create/update | ✓ | ✓ |
| Archive / restore quiz or batch | ✓ | ✓ |
| Publish / close assignment | ✓ | ✓ |
| Hard delete unused quiz / unused question | ✓ | ✓ |
| Hard delete quiz/question with attempts | ✗ (409 → archive) | ✗ (409 → archive) |
| Hard delete batch with enrollment/session/assignment history | ✗ (409 → archive) | ✗ (409 → archive) |
| Destructive workbook DELETE rows on commit | ✗ | ✓ (still subject to impact rules) |
| Student import commit | ✗* | ✓ |
| Live invite send after commit | ✗ | ✓ (feature-flag if present) |

\*Freeze aligns with `ADMIN_PRODUCT_FOLLOWUP_BRANCHES.md` §1: student import **commit** is `super_admin`. Preview remains any admin. Coordinator may relax to `admin` later; do not implement relaxation without re-freeze.

No browser `X-Admin-Key` expansion for these routes.

---

## 6. Destructive-action policy

1. **Preview never mutates** durable domain tables.  
2. **Archive preserves history** (attempts, assignments, enrollments).  
3. **Hard delete** only when impact endpoint reports `delete_allowed=true` (zero attempts, zero assignments for quizzes; zero enrollments/sessions/assignments for batches — or batch archive-only forever once referenced).  
4. **Published quiz with attempts** → archive only; workbook DELETE → reject with guidance.  
5. **Question delete** with attempts → soft-deactivate (`is_active=false`); grading must tolerate inactive questions on historical attempts.  
6. **Closed assignment** → no new attempts; existing in-progress attempts may submit until `due_at` or explicit abandon policy (unresolved — see §9).  
7. **Batch seats:** cannot set `seats_total` below active enrollment count.  
8. **Idempotent re-commit:** same file → `skipped`/`unchanged`, never duplicate enrollment or duplicate `question_code`.  
9. **Audit:** every commit creates `admin_import_jobs` (+ rows). Manual CRUD writes `admin_activity_logs` as today.  
10. **QuizPack isolation:** Assessments services must not import or write pack models.

---

## 7. Implementation order (Agents B–F)

| Order | Agent | Deliverable | Gate |
|------:|-------|-------------|------|
| 0 | A (this) | Frozen contract docs | Coordinator approval |
| 1 | B | Migrations: batch_code, quiz extensions, question_code, quiz_assignments, tags, import jobs, attempt.assignment_id nullable | Contract approval |
| 2 | C | Assessment APIs (library, questions, preview/commit, assignments, delete-impact) | B merged to parent |
| 3 | D | Batch/roster/tag import APIs + seats sync | B merged to parent (parallel with C after B) |
| 4 | E | Assessments UI tabs on Admin shell | C APIs green |
| 5 | F | Batches/Students bulk UI | D APIs green |
| 6 | G | Verification / output proof | E+F |

Do not implement B–F until coordinator approves this freeze.

---

## 8. Risks

| ID | Risk | Mitigation |
|----|------|------------|
| R1 | Hard-delete quiz breaks/orphans `quiz_catalog_attempts` (FK without ON DELETE CASCADE) | Impact API + archive-first; migration must define ON DELETE RESTRICT |
| R2 | Public `GET /quiz/catalog/{slug}` leaks answers today | Admin detail may show answers; student start/submit path must remain answer-safe; fix leak is in-scope for Agent C student payload hardening |
| R3 | Legacy quiz-bank import appends duplicates | New preview/commit dedupes on `question_code`; deprecate direct import in UI |
| R4 | `User.batch_name` diverges from enrollments | Student import writes `BatchEnrollment` as source of truth; optional sync of display `batch_name` |
| R5 | Open catalog vs assigned-only confusion | Additive `/quiz/assigned`; document status rules |
| R6 | Missing physical workbook drift | Docs are source of truth until XLSX checked in; Agent G compares when file appears |
| R7 | Seat count drift | Commit paths recompute `seats_filled` from active enrollments |
| R8 | Stacked PR base drift from PR #117 | Rebase child branches only via coordinator |

---

## 9. Unresolved decisions (need coordinator)

1. **In-progress attempts after assignment close / past `due_at`:** force-abandon vs allow submit?  
2. **Open catalog:** remain world-readable for `published` quizzes, or JWT-only after this phase?  
3. **Student import commit role:** keep `super_admin`-only (frozen above) or allow `admin`?  
4. **`assignment_id` on attempts in Agent B vs later:** recommend **include nullable now**.  
5. **Question RESTORE:** soft-delete only, or also support workbook RESTORE action in v1?  
6. **`notes` / `faculty_email` durability:** import-row only vs columns on assignment?  
7. **Physical workbook check-in path/owner** when file is available.  
8. **Whether assigned quizzes disappear from open catalog list** when only used via assignments.

Until resolved, implementers must follow the **Freeze defaults** marked in §§5–6 and not invent alternate behavior.

---

## 10. Freeze defaults (binding until coordinator overrides)

- Assessments → QuizCatalog stack only.  
- `quiz_code` = slug; `batch_code` unique on `learning_batches`.  
- Preview ≠ commit; preview token/hash required on commit.  
- Archive over hard delete when history exists.  
- Student import commit = `super_admin`; assessment preview = `admin`.  
- Additive student assigned list; do not rip out open catalog in this phase.  
- Nullable `quiz_catalog_attempts.assignment_id` in Agent B.  
- Physical XLSX missing → contract docs are authoritative.

**Coordinator approval required before Agents B–F proceed.**
