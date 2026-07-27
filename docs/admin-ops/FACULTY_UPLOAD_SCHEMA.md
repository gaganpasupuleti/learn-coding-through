# Faculty Upload Schema (Frozen Field Dictionary)

**Status:** FROZEN with [FACULTY_ASSESSMENT_BATCH_CONTRACT.md](./FACULTY_ASSESSMENT_BATCH_CONTRACT.md)  
**Physical workbook:** `CodeQuest_Faculty_Quiz_Batch_Upload_Schema.xlsx` — **MISSING locally**. Sheets below are reconstructed from the approved master-prompt contract. Check in the binary later without changing meaning of these fields.  
**Inspected backend baseline:** PR #117 HEAD `a318c954…` — `QuizCatalog*`, `LearningBatch`, `BatchEnrollment`, `User`, `quiz_bank_import.py`, Admin students/batches APIs.

Status legend (every field):

| Status | Meaning |
|--------|---------|
| already supported | Durable field or equivalent exists and can be used with little/no change |
| transformation required | Exists in a different shape; parser/API must convert |
| schema required | Needs migration before commit can persist |
| API required | Schema may exist or be planned; no preview/commit/CRUD path yet |
| UI only | Display/export/helper; not a durable domain column |
| deferred | Out of Phase 31b freeze; do not implement without re-freeze |

---

## Sheet inventory

| Sheet | Rows mean | Primary actions |
|-------|-----------|-----------------|
| START_HERE | Instructions | UI only / deferred binary |
| Quiz_Catalog | One quiz | CREATE, UPDATE, ARCHIVE, DELETE, RESTORE |
| Quiz_Questions | One question | CREATE, UPDATE, DELETE, RESTORE (if soft-delete) |
| Quiz_Assignments | One quiz ↔ one batch | CREATE, UPDATE, publish via `publish_status`, close via status |
| Batch_Catalog | One batch | CREATE, UPDATE, ARCHIVE (DELETE discouraged) |
| Student_Batch_Upload | One user↔batch enrollment | CREATE/UPDATE enrollment (+ user upsert) |
| FIELD_DICTIONARY / LISTS | Reference | UI only — mirror this doc + allow-lists below |

File types for v1 preview/commit: **`.xlsx` preferred**, `.csv` accepted for single-sheet exports. Multi-sheet workbook commits should upload XLSX with named sheets matching below.

---

## 1. Quiz_Catalog

| Field | Required | Status | Backend mapping / rule |
|-------|----------|--------|------------------------|
| action | yes | API required | CREATE \| UPDATE \| ARCHIVE \| DELETE \| RESTORE |
| quiz_code | yes | already supported + transformation required | → `QuizCatalog.slug`; `[a-z0-9-]+`; unique; immutable after attempts/assignments |
| quiz_title | yes on CREATE | already supported | → `title` |
| description | yes on CREATE | already supported | → `description` |
| subject | no | schema required | new column |
| topic | no | schema required | new column |
| difficulty | yes on CREATE | already supported | string; seed/import default `beginner` |
| duration_minutes | yes on CREATE | transformation required | int → also drive `estimated_time` `"N min"` for student API compat |
| pass_percentage | no (default 70) | schema required | int 0–100 |
| attempts_allowed | no | schema required | null = unlimited |
| shuffle_questions | no (default true) | schema required | bool; engine already shuffles on start |
| status | no on CREATE (default draft) | schema required | draft \| published \| archived |
| existing_quiz_id | conditional | API required | required for UPDATE/ARCHIVE/DELETE/RESTORE when code alone insufficient |
| notes | no | UI only / deferred | import-row message only unless later column approved |

**Validation rules**

1. DELETE must be preceded by delete-impact; published+attempts → reject hard delete.  
2. ARCHIVE preserves attempts/assignments/questions.  
3. RESTORE only from `archived`.  
4. Do not change `quiz_code` when attempt_count > 0 or assignment_count > 0.

---

## 2. Quiz_Questions

| Field | Required | Status | Backend mapping / rule |
|-------|----------|--------|------------------------|
| action | yes | API required | CREATE \| UPDATE \| DELETE \| RESTORE |
| quiz_code | yes | already supported | resolve parent quiz |
| question_code | yes | schema required | unique per quiz |
| question_order | yes | already supported | → `order` (≥ 1) |
| question_type | yes | already supported | see allow-list; normalized in engine |
| question_title | yes | already supported | → `title` |
| question_text | yes | already supported | → `prompt`; preserve line breaks |
| option_a … option_f | conditional | transformation required | → `options_json` array (omit empties) |
| correct_option | conditional | transformation required | A–F → `correct_index` 0–5; faculty never enters index |
| answer_text | conditional | transformation required | → `answer` |
| acceptable_answers | conditional | already supported | pipe-separated → JSON array |
| expected_output | conditional | already supported | code-output required |
| explanation | yes | already supported | |
| marks | no (default 1) | schema required | |
| code_snippet | no | already supported | |
| language | no | already supported | |
| topic | no | schema required | per-question |
| difficulty | no | schema required | per-question |
| existing_question_id | conditional | API required | UPDATE/DELETE aid |

**Question types (allow-list)**

`multiple-choice` · `true-false` · `fill-blank` · `code-output` · `code-completion` · `sql-query` · `python-debug` · `scenario`  

Aliases accepted on ingest (already in engine): `mcq`, `true_false`, `fill_blank`, `code_output`, `sql_query`, `python_debug`, etc.

**Type rules**

| Type | Options | Correct | Text answer |
|------|---------|---------|-------------|
| multiple-choice / true-false / scenario (choice) | ≥ 2 of A–F | `correct_option` required | — |
| fill-blank / code-completion / sql-query / python-debug | — | — | `answer_text` or `acceptable_answers` |
| code-output | — | — | `expected_output` required |
| scenario (text) | none | — | `answer_text` or `acceptable_answers` |

**Legacy bridge:** Current Admin template uses pipe `options` + zero-based `correct_index`. New faculty template **must not** ask for `correct_index`. Parser may still accept legacy columns as transformation for one release.

---

## 3. Quiz_Assignments

| Field | Required | Status | Backend mapping / rule |
|-------|----------|--------|------------------------|
| action | yes | schema required + API required | CREATE \| UPDATE \| ARCHIVE/DELETE per policy |
| assignment_code | yes | schema required | unique stable code |
| quiz_code | yes | API required | server resolve → `quiz_id` |
| batch_code | yes | schema required + API required | server resolve → `batch_id`; one code per cell |
| assignment_title | yes on CREATE | schema required | → `title` |
| available_from | no | schema required | timestamptz; must be < `due_at` when both set |
| due_at | no | schema required | |
| attempts_allowed | no | schema required | |
| pass_percentage | no | schema required | null = inherit quiz |
| shuffle_questions | no | schema required | |
| shuffle_options | no | schema required | |
| publish_status | yes on publish path | schema required | maps to assignment `status`: draft \| published \| closed \| archived |
| existing_assignment_id | conditional | API required | |
| faculty_email | no | transformation required | resolve `created_by` / owner; default = uploading admin |
| instructions | no | schema required | |
| notes | no | UI only | import-row only |

**Visibility rules**

1. Only `published` assignments appear on student assigned list.  
2. Student must have active `BatchEnrollment` for `batch_id`.  
3. Non-enrolled → not visible / cannot start.  
4. `closed` → no new attempts (in-progress policy: see contract unresolved #1).

---

## 4. Batch_Catalog

| Field | Required | Status | Backend mapping / rule |
|-------|----------|--------|------------------------|
| action | yes | API required | CREATE \| UPDATE \| ARCHIVE |
| batch_code | yes | schema required | unique; immutable once referenced |
| batch_name | yes on CREATE | already supported | → `name` |
| track | yes on CREATE | already supported | |
| days | yes on CREATE | already supported | schedule string |
| time_ist | yes on CREATE | already supported | |
| mode | yes on CREATE | already supported | `online` \| `hybrid` |
| mentor_email | no | transformation required + API required | → `mentor_user_id` (active admin/faculty) |
| start_date | yes on CREATE | already supported | ISO date |
| end_date | no | schema required | must be ≥ start_date when set |
| seats_total | yes on CREATE | already supported | ≥ active enrollment count on UPDATE |
| status | no | schema required / transformation required | maps to `is_active` (+ optional label) |
| existing_batch_id | conditional | already supported | numeric id exists |
| cohort_name | no | schema required | batch-level cohort label |
| notes | no | UI only | |

**Policy:** Prefer ARCHIVE over hard DELETE when any enrollment, session, or assignment references the batch. Existing `DELETE /admin/batches/{id}` is unsafe relative to this freeze and must be gated/replaced in Agent D.

---

## 5. Student_Batch_Upload

| Field | Required | Status | Backend mapping / rule |
|-------|----------|--------|------------------------|
| action | yes | API required | CREATE \| UPDATE \| (withdraw deferred) |
| email | yes | already supported | normalize lower(trim); unique user key |
| full_name | yes on CREATE | already supported | |
| batch_code | yes | schema required + API required | resolve batch; enroll |
| cohort_name | no | already supported | → `User.cohort_name` (and/or batch cohort) |
| enrollment_role | no (default student) | already supported | `student` \| `faculty` enum |
| college_info | no | already supported | on `BatchEnrollment` |
| year_or_grad | no | already supported | on `BatchEnrollment` |
| selected_role_code | no | transformation required | map to `User.selected_role_id` via `roles` / career role slug if available; else reject row |
| student_tags | no | schema required + API required | pipe or comma list → persistent tags |
| send_invite | no | API required | only after successful commit; super_admin |
| is_active | no | already supported | |
| existing_user_id | conditional | already supported | |
| existing_enrollment_id | conditional | API required | |
| notes | no | UI only | |
| row_reference | no | UI only | echo in error report |

**Idempotency:** `normalized_email + batch_code` → create user / enroll / `unchanged`.  
**Forbidden:** password, password_hash, or any credential column → reject entire file.  
**Preview:** no users, enrollments, tags, or email.  
**Commit counters:** inserted, updated, skipped, rejected + row errors.

---

## 6. Allow-lists (LISTS sheet)

| List | Values |
|------|--------|
| quiz actions | CREATE, UPDATE, ARCHIVE, DELETE, RESTORE |
| question actions | CREATE, UPDATE, DELETE, RESTORE |
| assignment publish_status | draft, published, closed, archived |
| batch mode | online, hybrid |
| enrollment_role | student, faculty |
| difficulty (suggested) | beginner, intermediate, advanced |
| question_type | multiple-choice, true-false, fill-blank, code-output, code-completion, sql-query, python-debug, scenario |
| correct_option | A, B, C, D, E, F |

---

## 7. Template versioning

| Item | Freeze |
|------|--------|
| Template id | `codequest-faculty-upload-v1` |
| Served by | `GET /api/v1/admin/assessments/upload/template` (+ batch/student template endpoints) |
| Compatibility | v1 parser accepts legacy quiz-bank pipe/`correct_index` columns as transformation |
| Binary workbook | Add `CodeQuest_Faculty_Quiz_Batch_Upload_Schema.xlsx` under `docs/admin-ops/` or `qa-artifacts/admin/` when available — columns must match this dictionary |

---

## 8. Mapping summary vs current direct quiz-bank import

| Legacy column (`KNOWN_COLUMNS`) | Faculty column | Status |
|---------------------------------|----------------|--------|
| quiz_slug | quiz_code | transformation required |
| order | question_order | transformation required |
| title / prompt / explanation | question_title / question_text / explanation | already supported |
| options (pipe) | option_a…f | transformation required |
| correct_index | correct_option A–F | transformation required |
| answer | answer_text | transformation required |
| acceptable_answers / expected_output / code_snippet / language | same | already supported |
| _(missing)_ | question_code, marks, topic, difficulty, action | schema required + API required |

Current `POST /api/v1/admin/quiz-bank/import` is **not** the faculty contract endpoint; it remains a legacy escape hatch until preview/commit ships.
