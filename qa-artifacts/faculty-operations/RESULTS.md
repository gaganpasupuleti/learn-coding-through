# Faculty Assessment & Batch Operations — Verification Results (Agent G)

**When:** 2026-07-27  
**Worktree:** `learn-coding-through-phase-31b-g`  
**Branch:** `phase-31b-g-verification` (synced from parent `phase-31b-faculty-assessment-batch-operations`)  
**Verified HEAD:** `6db3ee83` (`feat(admin-ui): faculty assessments library and upload` = A+B+C+D+E+F)  
**Stack base:** `phase-31-ui-a-admin-shell-dashboard-sync` @ `a318c954` (PR #117)  
**Ports used:** backend `127.0.0.1:8010`, isolated sqlite `qa-artifacts/faculty-operations/e2e.db` (removed after run)  
**Ports avoided:** `5000` / `8000` / `3000` (owned by Resume R4 / other local work)

## Verdict

| Gate | Result |
|------|--------|
| Focused backend faculty tests | **PASS** — 13 passed |
| Focused frontend admin tests | **PASS** — 15 passed (4 files) |
| Alembic head | **PASS** — `20260727_25 (head)` |
| Frontend production build | **PASS** — `npm run build` exit 0 |
| Live HTTP E2E on :8010 | **PASS** — 28/28 checks |
| Browser UI smoke on :5174 | **NOT RUN** (API+unit proof covered contract; UI wiring confirmed by QuizzesView → AssessmentsWorkspace) |
| Ready to merge | **NO** (stacked draft; awaits #117 + local/PR review) |

## E integrate note

Cherry-pick of `dd772144` onto `1c56dc51` applied **cleanly** (no conflicts).  
- Assessments: E UI (`AssessmentsWorkspace` via `QuizzesView`)  
- Batches/Students: F UI retained (`ClassesView`, `StudentsView`)

## Proof matrix

### Backend unit / API tests (`pytest`)

```
tests/test_faculty_assessment_apis.py
tests/test_faculty_batch_roster_import.py
tests/test_faculty_assessment_batch_schema.py
→ 13 passed
```

Covers: quiz CRUD/archive/restore/duplicate, delete-impact + 409 with attempts, upload preview/commit idempotent, assignment publish/close + student assigned, student catalog answer hiding, template endpoint, password-column reject, batch preview/commit, student tags + enroll idempotent, migration upgrade/backfill/downgrade.

Artifact: `backend-tests.log`

### Frontend unit tests (`vitest`)

```
src/components/admin/assessments/assessmentsModel.test.ts   (5)
src/components/admin/batches/facultyRosterApi.test.ts       (3)
src/components/admin/batches/batchWorkspaceModel.test.ts    (4)
src/components/admin/students/facultyStudentImport.test.ts  (3)
→ 15 passed
```

Artifact: `frontend-tests.log`

### Migration head

```
20260727_25 (head)
```

File: `backend/alembic/versions/20260727_25_faculty_assessment_batch_schema.py`  
Artifact: `alembic-heads.log`

### Production build

`npm run build` → exit 0 (`tsc -b --noCheck && vite build`, ~5m).  
Artifact: `frontend-build.log`

### Live HTTP E2E (`run_live_e2e.py` → :8010)

| Check | Result |
|-------|--------|
| Quiz create + question create | PASS |
| Delete impact allowed (unused) | PASS |
| Hard delete → **409** when attempts exist | PASS |
| Upload preview forecast insert=1, **no domain write** | PASS |
| Upload commit insert=1 | PASS |
| Upload commit **rerun idempotent** (same import_job_id) | PASS |
| Batch preview no write + commit insert=1 | PASS |
| Student preview no write | PASS |
| Student commit requires **super_admin** (admin → 403) | PASS |
| Student commit insert + tags (2) + enrollment | PASS |
| Student commit **rerun skip** | PASS |
| Assignment publish; visible to enrolled student | PASS |
| Assignment **hidden** to non-enrolled student | PASS |
| TEST31B data cleanup | PASS |

Artifact: `live-e2e.json` (28 passed, 0 failed), `live-e2e.log`, runner `run_live_e2e.py`

## Untested / residual risk

1. **Browser UI** on Vite `:5174` — not smoked (Assessments tabs, upload dialogs, batch/student panels in Chromium).  
2. **Physical XLSX workbook** `CodeQuest_Faculty_Quiz_Batch_Upload_Schema.xlsx` still **MISSING** locally (CSV/API paths verified; template endpoint returns generated XLSX).  
3. **Postgres/Railway** migration apply not run here (sqlite + alembic unit migration test only).  
4. Mail invite side-effects for `send_invite=true` not exercised.  
5. Destructive batch DELETE gates exercised in unit tests; not re-hit on live :8010 beyond create/commit path.

## Ready flags

| Audience | Ready? |
|----------|--------|
| Local review | **YES** |
| PR review | **YES** (draft, stacked on #117) |
| Merge | **NO** |
