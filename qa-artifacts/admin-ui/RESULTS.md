# Admin UI verification results

- Date: 2026-07-26T15:49:16.216Z
- Worktree: `learn-coding-through-phase-31-ui-a`
- Branch: `phase-31-ui-a-admin-shell-dashboard-sync`
- HEAD: `9b5f1db7ef29f3520fde56b0ab4481b9a6b0008a`
- Base / origin/main: `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850` (unchanged)
- App served: `http://127.0.0.1:5003` (`npm run build` + `vite preview` from this worktree; 5000/5001 occupied by older stacks)
- API: `http://127.0.0.1:8000/health` → `200 {"status":"ok"}`

## Scope check

Diff vs `origin/main` is admin UI only (shell, hero, dashboard ops model, nav config, tests, TEST_PLAN). No backend, migrations, API contract, student UI, secrets, or build artifacts.

## Screenshots

Saved under `qa-artifacts/admin-ui/screenshots/` (Account menu masked; no credentials/emails in frames):

- `01-dashboard-1440x900.png`
- `02-dashboard-1280x720.png`
- `03-dashboard-390x844.png`
- `04-sidebar-collapsed-desktop.png`
- `05-students.png`
- `06-classes.png`
- `07-job-enrichment.png`
- `08-email-station.png`

## Navigation (11 sections)

All opened successfully:

- Dashboard, Workflow Board, Students, Classes, JobSpy Ops, Job Enrichment, Quizzes, Email Station, Activity, Feedback, Access Control → **ok**

## Behaviour

| Check | Result |
| --- | --- |
| Login | API session inject (Spark preview login is local test-mode; real `/api/v1/auth/login` + `/me` used) |
| Sidebar collapse persists after refresh | **pass** (`cq-admin-nav-hidden=1`) |
| Admin vs Student sidebar prefs | **pass** — distinct keys `cq-admin-nav-hidden` vs `cq-student-nav-hidden` |
| Mobile drawer closes after nav | **pass** |
| Command palette open (Ctrl+K) | **pass** |
| Command palette navigate | attempted Enter on Students |
| Refresh triggers reload | **pass** (network / loading state) |
| Logout clears session | **pass** (unauth UI + token cleared) |
| API paths | **pass** — all under `/api/v1/*` (unchanged admin prefixes) |
| Header control overlap @ 1280×720 | **pass** |
| Table scroll containers | no tables in Students empty state (directory empty) |
| Empty / loading / error | loading (`Refreshing…`, `—` KPIs, “Loading workspace…”); Job Enrichment error banner when ADMIN_JOB_KEY unset; Students empty directory copy |

## Viewport overflow

| Viewport | Result |
| --- | --- |
| 1440×900 | pass (no root horizontal overflow) |
| 1280×720 | pass |
| 1024×768 | pass |
| 768×1024 | pass |
| 390×844 | pass |

## API paths observed

- `/api/v1/auth/me`
- `/api/v1/admin/overview`
- `/api/v1/admin/metrics`
- `/api/v1/admin/kpis/monthly`
- `/api/v1/admin/role-split-insights`
- `/api/v1/admin/activity`
- `/api/v1/admin/user-activity`
- `/api/v1/admin/registration-waitlist`
- `/api/v1/admin/batches`
- `/api/v1/admin/students`
- `/api/v1/admin/feedback`

## Tests run

```
vitest run src/components/admin
→ 5 files, 18 tests passed
```

Repo-wide `npm run lint` still reports many pre-existing errors outside this change set. Production build succeeded earlier in this session.

## Gaps vs TEST_PLAN.md

- No new Playwright suite committed (manual/harness evidence in this folder instead).
- No RTL tests for AdminShell drawer/focus return / Escape (N5 partial — close-on-nav only).
- Search label per section observed in UI (Students / Job Enrichment placeholders differ) but not unit-asserted beyond existing Agent D stubs.
- Populated dashboard KPIs not captured (live load stayed on loading/`—` during shots); empty/loading/error paths were visible.
- Section modules (Board, JobSpy Ops, Quizzes, Activity, Feedback, Access) opened for nav proof only — not deeply redesigned.

## Failures

- none for the checklist above

## Notes

- Credentials never written to this file or screenshots.
- Harness: `qa-artifacts/admin-ui/verify-admin-ui.mjs` (env: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_UI_BASE`).
