# PR #117 — Merge readiness (final)

**Date:** 2026-07-26  
**Worktree:** `learn-coding-through-phase-31-ui-a`  
**Branch:** `phase-31-ui-a-admin-shell-dashboard-sync`  
**Draft PR:** https://github.com/gaganpasupuleti/learn-coding-through/pull/117  
**Stop before merge:** confirmed — this report does **not** authorize merge.

---

## Required verdict fields

| Field | Value |
| --- | --- |
| **latest origin/main SHA** | `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850` |
| **PR HEAD SHA (verified product tip)** | `da150c9904a26bbddb12cb4ae10ba57d96768c36` (matched expected at verification start) |
| **PR HEAD SHA (after this report commit)** | `7f4625f84f04642d31294830f1a03c6fc6c6b1b0` (docs/artifacts only; no product code change) |
| **whether main moved** | **No** — merge-base(`HEAD`, `origin/main`) == `origin/main` (`6e4d2d8d…`). Prior base `6e4d2d8d…` unchanged; no rebase/merge required. |
| **ready for PR review** | **yes** |
| **ready to merge** | **no** (draft; human review + residual items below; stop before merge) |

---

## 1. Merge safety

| Check | Result |
| --- | --- |
| Fetched `origin` | Yes |
| Backend / migrations in PR diff | **None** |
| Unrelated student pages / `src/features/*` | **None** |
| Secrets / `.env` / credentials in PR | **None** |
| Generated `dist/` / `node_modules` in PR | **None** |
| Scope | Frontend Admin shell + docs/qa-artifacts only (97 files vs `origin/main`) |
| Faculty-visible JobSpy / Email Station / Workflow Board as nav | **Absent** (legacy module names may remain in filenames; nav labels are product 7) |
| QA screenshots | Emails masked in harness; no production recipient lists |

**Mail/jobs gates (no FE code change this run):**

- Live digest send is **backend-gated**: `JOB_MAIL_ENABLED` unset → `403` `"Live student digests are disabled…"`. Prefer documentation over UI hide (already gated).
- Test send requires SMTP (`SMTP_HOST`, `SMTP_FROM`) — local `.env` has none → `503`.
- Jobs Management uses browser `X-Admin-Key` / `ADMIN_JOB_KEY` when present; JWT-only jobs ops remains follow-up.

---

## 2. Students write proof

**Safe TEST student** created then deleted (no real active students altered).

### API proof

| Item | Value |
| --- | --- |
| Masked id | `id#87` |
| Field | `cohort_name` |
| Original | `TEST-ORIGINAL-COHORT` |
| Update API | `200` → reload `TEST-UPDATED-COHORT` |
| Restore API | `200` → reload `TEST-ORIGINAL-COHORT` |
| Validation failure | `422` — `full_name` string_too_short (`"String should have at least 2 characters"`) |
| Cleanup | `DELETE` `200` |

### Admin UI proof (preview `:4173` + API `:8000`)

| Item | Value |
| --- | --- |
| Masked id | `id#97` |
| Field | `cohort_name` |
| Original | `TEST-UI-ORIGINAL` |
| UI update | PATCH `200` → reload `TEST-UI-UPDATED` |
| UI restore | PATCH `200` → reload `TEST-UI-ORIGINAL` |
| Validation | Same PATCH contract → `422` string_too_short (UI Save busy during probe; API contract confirmed) |
| Cleanup | `DELETE` `200` |
| Screenshot | `screenshots/students-ui-write-masked.png` |

---

## 3. Assessment import proof

**Backend contract (inspected):** `POST /api/v1/admin/quiz-bank/import` — **direct insert only** (returns `inserted` / `rejected` / row `errors`). **No preview endpoint.** Do not claim preview.

| Step | Result |
| --- | --- |
| Template | `src/components/admin/assessments/templates/quiz-bank-import-template.csv` present; Assessments UI exposes download + direct import |
| Catalog count before → after | `2` → `3` |
| Valid CSV | status `200`, **inserted=2**, **rejected=0** |
| Invalid CSV | status `200`, **inserted=0**, **rejected=2** (row errors returned) |
| Skipped | **Not a response field** (API only `inserted`/`rejected`) |
| Cleanup | No admin delete-quiz API — left slug `test-merge-readiness-*` (TEST-prefixed); documented residual |

---

## 4. Mailing proof

Controlled probes only; **no bulk live send**.

| Mode | Result |
| --- | --- |
| Admin key | Present locally (`ADMIN_JOB_KEY` set; value not printed) |
| Preview | `200` — subject `TEST Merge Readiness Preview`, `jobCount=3`, HTML + plain present |
| Dry-run (active TEST student) | `200` — `mode=dry_run`, recipientCount=`1`, sentCount=`0`, message confirms no emails sent |
| Test-send | `503` — `"SMTP is not configured (SMTP_HOST, SMTP_FROM required)"`; masked recipient `t***@example.com` |
| Live probe | `403` — blocked by `JOB_MAIL_ENABLED` (expected). **No successful live send.** |
| FE change | **None** — backend gate already honest; live button remains but cannot send without env |

---

## 5. Jobs Management proof

| Item | Result |
| --- | --- |
| Auth | Local `ADMIN_JOB_KEY` used for read path only (not committed) |
| Stats | `200` — `totalJobs=2576` (and related counters) |
| One row | `stats.latestJobs[0]` keys include `id`, `title`, `company`, `location` (no scrape) |
| Detail | Enrichment detail `200` for masked id `CQJ-2026…` |
| Review | `enrichment/review` `200`, `rows` present (count large) |
| Mutations | **Not run** (no scrape / production mutate) |
| Internal source names in faculty chrome | Not asserted as product labels; nav shows **Jobs Management** only |
| Follow-up | JWT-only jobs ops (reduce browser key UX) |

---

## 6. Regression

| Check | Result |
| --- | --- |
| Focused Admin vitest | **13 files / 54 tests passed** |
| Production build | **`npm run build` OK** (`tsc -b --noCheck` + `vite build`, ~4m) |
| Live smoke UI | Worktree preview `http://127.0.0.1:4173` (ports 5000/5001 busy elsewhere); API `http://127.0.0.1:8000` healthy |
| Sidebar 7 | Dashboard, Students, Batches, Jobs Management, Assessments, Mailing, Governance — **P** |
| Palette 7 | Same 7 (+ system actions Refresh / DB health) — **P** |
| Removed labels absent | Workflow Board, JobSpy Ops, Job Enrichment, Email Station, Quizzes, etc. — **P** |
| Governance tabs | Activity / Feedback / Access — **P** |
| No DnD | `draggable=0` — **P** |
| Root overflow 1440/1280/1024/768/390 | **All pass** (no horizontal root overflow) |
| Mobile drawer / nav | Smoke clicked all 7 at 390; extras confirmed Students navigation — **P** |
| Sidebar collapse persist | `cq-admin-nav-hidden=1` survives reload — **P** |
| Logout clears session | Account menu → Log out clears `career-portal-token` + user — **P** |

Artifacts: `RESULTS.md`, `smoke-raw.json` (local-only), `REGRESSION_EXTRAS.json` (local-only), screenshots under `screenshots/`.

---

## 7. Database changes and cleanup

| Change | Cleanup |
| --- | --- |
| TEST students created for write/mail proofs | Deleted (`DELETE` 200) including orphaned `test.ui.write.*` / `test.merge.*` |
| Quiz bank import inserted 2 questions under TEST slug | **Residual:** catalog slug `test-merge-readiness-*` retained (no safe delete API) |
| No production mail sent | N/A |
| No jobs scrape/mutate | N/A |

---

## Failures

None blocking product review.

Non-blocking / environment:

1. Local SMTP unset → test-send `503` (expected).
2. `JOB_MAIL_ENABLED` unset → live send `403` (expected / desired).
3. Vite `strictPort:5000` prevented `npm run dev` on free ports; used `vite preview :4173` instead.
4. Admin workspace load is slow (multi-endpoint); UI write proof needed idle waits.

---

## Untested items

- Live mailing with real SMTP provider (intentionally not configured).
- Jobs scrape / cleanup / enrichment commit (always out of scope for this merge check).
- Assessment import via UI file picker click-path (API contract + Assessments destination smoke covered; same endpoint as UI).
- Preview-mode quiz import (does not exist — direct-only).

---

## Files changed (PR vs origin/main)

97 paths — Admin UI components/shell/nav, assessment/mailing/jobs/governance/students/batches modules, tests, templates, docs, qa-artifacts. Full list: `git diff --name-only origin/main...HEAD`.

This merge-readiness pass may add: `MERGE_READINESS.md`, harness scripts (`run-merge-readiness-proofs.mjs`, `run-ui-student-write.mjs`, `run-regression-extras.mjs`, `reprobe-mail-jobs.mjs`), updated `RESULTS.md` / screenshots, `.gitignore` entries for local proof dumps.

---

## Final gates

- **Ready for PR review:** **yes**
- **Ready to merge:** **no**
- **Stop before merge confirmed:** **yes**
