# Faculty Admin — Live Product Smoke Results

**When:** 2026-07-26 (local live run)  
**Worktree:** `learn-coding-through-phase-31-ui-a`  
**Branch:** `phase-31-ui-a-admin-shell-dashboard-sync`  
**HEAD:** `1b9e9e34f0141cf48a54aaad96aaeb3c725c263d` (confirmed)  
**Draft PR:** [#117](https://github.com/gaganpasupuleti/learn-coding-through/pull/117) — not merged  
**Local URL:** http://127.0.0.1:5000  
**API:** `http://127.0.0.1:8000/health` → `{"status":"ok"}`  
**Admin (masked):** `ga***@gmail.com` (bootstrap admin from local `backend/.env`; primary `.e2e-credentials.json` is a student account)  
**Ready for local product review:** **YES** (see residuals)

---

## Executive verdict

The Phase 31 faculty Admin shell exposes the approved **7 destinations** in sidebar + command palette, with demoted/forbidden labels absent. Live JWT admin data loads for Dashboard, Students, Batches, Assessments, Mailing, and Governance (all 3 tabs). Jobs Management opens with an honest access-key gate (no JobSpy chrome). No drag-and-drop required. No horizontal root overflow at 1440 / 1280 / 390.

---

## Nav & chrome

| ID | Check | Result |
|----|-------|--------|
| N1 | Sidebar exactly: Dashboard, Students, Batches, Jobs Management, Assessments, Mailing, Governance | **P** |
| N2 | Absent: Workflow Board, JobSpy Ops, Job Enrichment, Quizzes (label), Email Station, top-level Activity/Feedback/Access, Classes & Schedule | **P** |
| N3 | Command palette Navigation matches N1/N2 (+ System Actions: Refresh Data, Check Database Health) | **P** |
| N5 | No faculty-visible `JobSpy` / sister-repo / scraper package names in nav, palette, or primary headings | **P** |
| N6 | No DnD required (`draggable=true` count = 0 on sampled surfaces) | **P** |

Palette Navigation items observed: `Dashboard | Students | Batches | Jobs Management | Assessments | Mailing | Governance`.

---

## Destinations (real output / honest empty)

| ID | Destination | Result | Evidence |
|----|-------------|--------|----------|
| R1 | Dashboard | **P** | Settled KPIs: Active students **63**, batches **5**, open jobs **14**, pending ops **4**; attention cards + recent activity rows (emails masked in screenshots) |
| R2 | Students | **P** | Directory **64 shown · 64 loaded** with View/Edit; JWT list from `/api/v1/admin/students` |
| R3 | Batches | **P** | **5** batches listed with create/edit/delete + detail pane; honest note that session scheduling is not wired yet |
| R4 | Jobs Management | **P** (gated) | Opens as **Jobs Management**; yellow banner “Save an admin access key…” — honest empty until `ADMIN_JOB_KEY`; Enrichment folded under this destination (not top-level) |
| R5 | Assessments | **P** | Quiz library + direct import panel; copy states assignment/results not available |
| R6 | Mailing | **P** | Compose digest / preview / test / dry-run / live controls; labeled **Mailing** (not Email Station) |
| R7 | Governance | **P** | Tabs **Activity** / **Feedback** / **Access** all open; Activity honest empty or log rows; Feedback pending/all; Access waitlist + user activity |

### Governance tabs

- **Activity:** ADMIN ACTIVITY surface opens (honest empty or log rows depending on settle timing).
- **Feedback:** STUDENT FEEDBACK Pending/All panels open.
- **Access:** WAITLIST + USER ACTIVITY panels open (waitlist API path is `…/registration-waitlist`).

---

## Viewports

| Width | Root overflow | Result | Screenshot |
|------:|---------------|--------|------------|
| 1440 | no (`1440/1440`) | **P** | `screenshots/viewport-1440.png` |
| 1280 | no (`1280/1280`) | **P** | `screenshots/viewport-1280.png` |
| 390 | no (`390/390`) | **P** | `screenshots/viewport-390.png` |

Mobile: all 7 destination buttons were clickable at 390px (hamburger + section buttons available).

---

## Screenshots

Emails in screenshots are masked (`xx***@domain`).

**IA / early capture (may show Loading… while slow APIs settle):**

- `screenshots/dashboard-1440.png`
- `screenshots/students-1440.png`
- `screenshots/batches-1440.png`
- `screenshots/jobs-management-1440.png`
- `screenshots/assessments-1440.png`
- `screenshots/mailing-1440.png`
- `screenshots/governance-activity-1440.png`
- `screenshots/governance-feedback-1440.png`
- `screenshots/governance-access-1440.png`
- `screenshots/viewport-1440.png`
- `screenshots/viewport-1280.png`
- `screenshots/viewport-390.png`

**Settled (post-refresh, real data):**

- `screenshots/dashboard-settled-1440.png`
- `screenshots/students-settled-1440.png`
- `screenshots/batches-settled-1440.png`

---

## Residuals / notes (not blockers for local product review)

1. **Slow admin APIs locally** — `/admin/overview`, `/metrics`, `/students`, `/batches`, `/activity` each took ~8–14s in this environment; first paint often shows Loading/Refreshing until settle. Prefer settled screenshots for review.
2. **Jobs Management still uses browser admin access key** (`ADMIN_JOB_KEY` helper copy). Product label is correct; JWT-only jobs ops remains a follow-up (capability matrix).
3. **Dashboard in-page pills** include **Access** (routes into Governance Access area) and KPI label **Quizzes** under Assessments card — these are **not** sidebar/palette top-level items.
4. **Batches detail** helper text mentions a future “Classes & Schedule workspace” — informational only; no 8th nav item.
5. Primary `.e2e-credentials.json` is a **student** account; Admin smoke used bootstrap admin from `backend/.env` (secrets not committed).
6. Preview: this worktree `vite preview` on **:5000**; API from primary checkout uvicorn on **:8000**.

---

## Failures

None for the Phase 31 faculty IA / 7-page product smoke checklist.

## Untested

- Live Jobs Management scrape/enrichment actions after saving `ADMIN_JOB_KEY` (key not entered in this run).
- Live Mailing send/test against a real mailbox (`JOB_MAIL_ENABLED` not exercised).
- Assessment file import commit (UI present; no file uploaded in this run).
- Student create/edit/deactivate persistence after refresh (directory list verified read-path only).

---

## Environment

| Item | Value |
|------|-------|
| Frontend | `http://127.0.0.1:5000` (worktree preview, HEAD `1b9e9e34`) |
| Backend | `http://127.0.0.1:8000` (primary checkout uvicorn) |
| Harness | Playwright Chromium one-shot (`run-live-smoke.mjs` + settle recapture); local-only helpers/`*.json` secrets not committed |
