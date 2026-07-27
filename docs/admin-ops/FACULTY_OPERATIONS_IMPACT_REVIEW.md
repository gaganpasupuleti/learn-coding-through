# Faculty Operations — Impact Review

**Status:** Read-only audit for coordinator (pairs with frozen contract)  
**Worktree:** `learn-coding-through-phase-31b-a` @ `a318c95447aa3fb0200373f47db7a8fd2a3ab4bb`  
**Scope:** Impact of Faculty Assessments + Batch/Student upload on existing Code Quest surfaces. No application code in this branch.

---

## 1. Systems inspected

| Area | Location | Finding |
|------|----------|---------|
| Catalog models | `backend/app/models/models.py` | `QuizCatalog`, `QuizCatalogQuestion`, `QuizCatalogAttempt` are standalone learning content — correct Assessments target |
| Job packs | same + `generate_job_family_quiz_packs.py` | Separate `QuizPack` / `QuizPackQuestion`; linked from `job_enrichments.quiz_pack_id` |
| Quiz bank import | `quiz_bank_import.py`, `POST /admin/quiz-bank/import` | Writes **QuizCatalog** questions; append-only; no preview; auto-creates thin quiz shell from slug |
| Quiz engine | `quiz_engine.py`, `api/v1/quiz.py` | Start/submit catalog attempts; public catalog list/detail |
| Admin batches/students | `api/v1/admin.py` | CRUD batches; soft-delete students; hard-delete batches; no enrollment write API; no `batch_code` |
| Enrollment read | `api/v1/enrollment.py` | `GET /enrollment/me` lists batch **names** only |
| Admin Assessments UI (PR #117) | `QuizzesView`, `DirectQuizImportPanel`, `quizLibraryModel` | Library from public catalog; status derived from question count only; direct import |
| Phase 31a design | `PROPOSED_SCHEMA_AND_ERD.md`, follow-up briefs | Already planned `batch_code`, import jobs, assignment tables — this freeze specializes Assessments onto catalog (not packs) |

---

## 2. QuizPack / job enrichment isolation (confirmed)

Faculty Assessments **must not** modify:

- `QuizPack` / `QuizPackQuestion` models or tables  
- `backend/scripts/generate_job_family_quiz_packs.py`  
- Job enrichment import/read paths that set or validate `quiz_pack_id`  
- Any Jobs Management UI that curates packs  

**Impact if violated:** Dual quiz libraries, broken enrichment overlays, conflicting “Assessments” semantics.  
**Contract control:** Agents C/E own catalog-only services/UI; pack files are out of ownership.

Job-readiness quiz attempts (`quiz_pack_attempts` in Phase 31a ERD) remain a **separate** follow-up under Jobs — not Faculty Assessments Phase 31b.

---

## 3. Student pages consuming QuizCatalog

| Consumer | Path / entry | How it uses catalog |
|----------|--------------|---------------------|
| Student Quiz page | `App.tsx` → `studentPage === 'quiz'` → `QuizPage.tsx` | `fetchCatalogQuizzes` / `fetchCatalogQuiz` / start+submit attempts via `src/lib/api.ts` |
| Assignments page embed | `AssignmentsPage.tsx` → `QuizPage` | Same catalog attempt flow for selected quiz ids |
| Career Mapper embed | `CareerMapperPage.tsx` → `QuizPage` | Same |
| Progress helper | `backend/app/api/v1/progress.py` | Looks up `QuizCatalog` by slug when recording progress-adjacent quiz state |
| Public catalog API | `GET /api/v1/quiz/catalog`, `GET /api/v1/quiz/catalog/{slug}` | **No auth**; detail currently includes correct answers / explanations |

**Impact of faculty publish/archive**

- Archiving must hide quizzes from student open catalog (filter `status=published` + `is_active` questions).  
- Changing question text after attempts alters historical review UX unless attempts snapshot content (today they store answers + wrong_answers JSON, not full question freeze).  
- Assignment-gated quizzes need additive `/quiz/assigned` so enrolled students see work without making every catalog quiz global.

**Do not** casually rewrite `QuizPage` engine logic in Admin UI branches — wire new assigned list + status filters with minimal student FE changes (likely Agent G / later student integration).

---

## 4. Quiz attempts & deletion risks

### 4.1 Current attempt model

`QuizCatalogAttempt` stores: user, `quiz_id`, `quiz_slug`, score, pass, shuffle orders, answers JSON, wrong_answers JSON, status (`in_progress` / submitted), timestamps.  
FK to `quiz_catalog.id` **without** `ON DELETE CASCADE` (Alembic `20260530_15`).  
ORM: `QuizCatalog.questions` uses `cascade="all, delete-orphan"` — deleting a quiz deletes questions in-session, but attempts may **block** DB delete or leave integrity errors.

### 4.2 Risk matrix

| Action today | Risk | Frozen mitigation |
|--------------|------|-------------------|
| No admin quiz delete API | Low accidental delete | Add delete-impact + archive-first |
| Legacy import appends questions | Duplicate questions, inflated counts | Dedupe on `question_code`; preview/commit |
| Public catalog returns answers | Cheating / spoilers | Agent C: student payloads without answers; admin detail may include keys |
| Hard delete batch | Cascades enrollments + sessions (`delete-orphan`) | Archive batches with history; gate DELETE |
| Soft-delete student (`is_active=False`) | Attempts remain; good | Keep; do not hard-delete users from faculty upload |
| Edit question after attempts | Grades already stored; review text may drift | Soft-delete preferred; warn on UPDATE when attempt_count > 0 |
| Start attempt ignores assignments | Any published slug is attemptable | Enforce window/enrollment when `assignment_id` required |
| Shuffle always on | Ignores future per-quiz flag | Honor `shuffle_questions` / assignment overrides when columns exist |

### 4.3 Recommended DB delete rules (Agent B)

- `quiz_catalog_attempts.quiz_id` → `ON DELETE RESTRICT`  
- `quiz_assignments.quiz_id` / `batch_id` → `ON DELETE RESTRICT`  
- Soft-archive columns on quizzes/batches; hard delete only when RESTRICT allows  

---

## 5. Admin shell (PR #117) impact

| Nav item | Today | After Phase 31b (contract) |
|----------|-------|----------------------------|
| Assessments | Library + direct quiz-bank import | Library CRUD, preview/commit upload, assign, archive/restore; **no fake scores** |
| Students | Single CRUD + free-text batch_name | Bulk preview/commit enroll; persistent tags; still soft-delete |
| Batches | CRUD + insights + sessions API (no full UI) | `batch_code` visible; bulk catalog upload; archive policy |
| Jobs Management | Enrichment / packs | **Unchanged** by Assessments work |
| Mailing / Governance | Digest / logs | Import history deep-links later (import jobs table enables it) |

Honest empty states remain mandatory: assignment counts and results tabs must not invent data before APIs exist.

---

## 6. Dual-write / identity hazards

| Hazard | Detail |
|--------|--------|
| `User.batch_name` vs `BatchEnrollment` | Faculty upload must treat enrollment rows as source of truth; optional display sync only |
| Quiz slug vs title | Import today titles from slugified code — faculty Catalog sheet must set real titles on CREATE |
| Mentor | Stored as `mentor_user_id`; faculty supplies email — resolve carefully (admin users only until faculty role exists beyond enrollment_role) |
| `EnrollmentRole.FACULTY` | Exists on enrollments; `UserRole` has no faculty — mentor/faculty email resolution uses admin/super_admin users unless product adds role later (**unresolved**) |

---

## 7. API response contracts for frontend agents (summary)

Full tables live in the frozen contract §5. Frontend must depend on:

1. **Library list** — includes `quiz_code`, counts, `status`, `updated_at` (not estimated-time-as-updated hack forever).  
2. **Delete impact** — before enabling destructive UI.  
3. **Preview forecast + row errors + preview_token** — commit disabled until token present.  
4. **Commit counters** — inserted/updated/skipped/rejected/archived (+ deleted when allowed).  
5. **Assignment list** — resolve by quiz_code / batch_code; publish/close actions.  
6. **Batch export** — `batch_code` + `existing_batch_id` for round-trip edits.  
7. **Student import** — never accept passwords; show skipped duplicates as success-with-skip.

---

## 8. Permissions impact

Today: `require_admin` = `admin` \| `super_admin`; no dedicated `require_super_admin` helper (Agents C/D should add a small dep helper).  
Jobs routes may still use `X-Admin-Key` — **do not** extend that to faculty assessment/batch imports.

Frozen elevation:

- Preview: admin  
- Student import commit + destructive workbook DELETE + live invite: super_admin  
- Archive/restore/publish: admin  

---

## 9. Implementation blast radius (files Agents B–F will likely touch)

| Agent | Likely touch set | Must not touch |
|-------|------------------|----------------|
| B | `models.py`, Alembic, schema tests | Frontend, Resume Lab, QuizPack generators |
| C | `api/v1/admin*.py` assessment routes, quiz schemas/services, quiz.py student assigned | Batch roster ownership files, pack files |
| D | admin batch/student import services | Assessment service files owned by C |
| E | `src/components/admin/assessments/*`, QuizzesView | Batches/Students views, backend |
| F | Students/Batches admin views | Assessments folder, backend |
| G | qa-artifacts / smoke docs | Feature code unless fixing proof harness |

Primary dirty checkout must remain untouched; work only in phase-31b worktrees.

---

## 10. Residual unknowns

1. Physical workbook column order / LIST sheet exact enums — docs authoritative until binary lands.  
2. Whether faculty “mentor” can be a non-admin user.  
3. Student FE schedule for `/quiz/assigned` (may ship after Admin APIs).  
4. Pass percentage on catalog attempts today uses engine defaults — confirm grading reads new quiz/assignment columns.  
5. Progress API coupling to catalog ids vs legacy `Submission.quiz_id` — verify no mistaken FK reuse when adding assignment results.

---

## 11. Coordinator gate

Agents **B–F must wait** for explicit coordinator approval of:

- [FACULTY_ASSESSMENT_BATCH_CONTRACT.md](./FACULTY_ASSESSMENT_BATCH_CONTRACT.md)  
- [FACULTY_UPLOAD_SCHEMA.md](./FACULTY_UPLOAD_SCHEMA.md)  
- this impact review  

Until then: no migrations, no APIs, no Admin Assessments/Batches bulk UI implementation on child branches beyond this audit.
