# Faculty Admin — Product Verification Plan

**Agent:** G — Product verification  
**Worktree:** `learn-coding-through-phase-31-ui-b7`  
**Branch:** `phase-31-ui-b7-product-tests`  
**Base:** `ca9901f35ef89876c43756f176f06319d1f18aa1`  
**Source of truth:** `learn-coding-through-phase-31-ui-a/qa-artifacts/admin-product/CAPABILITY_MATRIX.md`  
**Mode:** Planning only — **do not implement** Playwright/RTL/product suites against unfinished Agents A–F UI.  
**Allowed write:** this file only (no production component edits).

---

## 0. Execution gate

| Gate | Rule |
|------|------|
| **When to run** | After Agents A–F land and an integration SHA (or merged B-slice) exposes the approved 7-destination IA |
| **When not to run** | Against base `ca9901f3…` pre-IA nav (11 sections: Workflow Board, JobSpy Ops, Email Station, etc.) — that SHA is audit baseline, not product target |
| **What this plan produces later** | Checklists + suggested test IDs; optional unit/smoke stubs **only after** UI contracts stabilize |
| **What this plan never does** | Invent APIs, claim Classes & Schedule as 8th nav, or assert unfinished enrollment/session/import surfaces as working |

---

## 1. Approved product destinations (must be visible)

Exactly **seven** top-level faculty-admin destinations (sidebar + command palette Navigation group). Labels are product copy; section keys may remain legacy for redirects.

| # | Product label | Expected host key (typical) | Agent owner (capability matrix) | Must show real output |
|---|---------------|----------------------------|----------------------------------|------------------------|
| 1 | **Dashboard** | `dashboard` | A (+ polish) | Overview/metrics/KPI tiles from `/api/v1/admin/overview`, `/metrics`, `/kpis/monthly` (honest empties — no invented catalog counts on failure) |
| 2 | **Students** | `students` | A + B | Student directory + JWT CRUD via `/api/v1/admin/students`; Workflow Board **not** top-level (optional in-page triage only, non-DnD if kept) |
| 3 | **Batches** | `classes` (label **Batches**) | A + B/C boundary | Batch list/create/edit/delete + insights via `/batches` + `/batches/{id}/insights` — **not** session scheduler |
| 4 | **Jobs Management** | typically `jobspy-ops` key, label purged | A + E | Pipeline ops + enrichment as **tabs/panels** under one nav item; calls `/api/admin/jobs/*` unchanged |
| 5 | **Assessments** | `quizzes` (label **Assessments**) | A + D | Quiz bank import via `POST /api/v1/admin/quiz-bank/import`; no assign/results claim |
| 6 | **Mailing** | `email-station` (label **Mailing**) | A + E | Digest preview/test/dry-run/live via jobs email endpoints; no “Email Station” label |
| 7 | **Governance** | `governance` (or merged host) | A | Waitlist + activity + feedback as **tabs** under one nav; JWT `/waitlist`, `/activity`, `/feedback` |

**Hard fail if:** any 8th top-level item appears for Classes & Schedule, Groups/Tags, Bulk Import, Import History, Quiz Assignment, or Quiz Results.

---

## 2. Removed / demoted surfaces (must be absent)

### 2.1 Absent from sidebar labels and palette Navigation entries

| Forbidden visible label / top-level key | Disposition per matrix |
|-----------------------------------------|------------------------|
| Workflow Board / `board` | Demoted under Students or hidden — **not** top-level |
| JobSpy Ops | Renamed; string **JobSpy** must not appear in faculty-facing nav/chrome |
| Job Enrichment (top-level) | Folded into Jobs Management |
| Quizzes (as top-level product name) | Renamed **Assessments** |
| Email Station | Renamed **Mailing** |
| Activity / Feedback / Access Control (top-level) | Folded into **Governance** |
| Classes (when meaning batches) | Renamed **Batches** |
| Classes & Schedule (8th nav) | **Hidden** until session UI + non-dummy student schedule (Agent C) |
| Groups / Tags / Courses | Not shipped — no nav |
| Bulk student import / Import history | Not shipped — no nav |
| Quiz assignment / Quiz results | Not shipped — no nav |

### 2.2 Internal names purge (faculty-visible chrome)

Scan sidebar, command palette, hero/section chips, page titles, empty states, and primary CTAs:

| Ban in UI copy | Notes |
|----------------|-------|
| `JobSpy` / `JobSpy Ops` | Module filenames (`jobspy-api.ts`) may remain; **user-visible** strings must not |
| `Email Station` | Use **Mailing** |
| `ADMIN_JOB_KEY` / expand key-first ops UX | Prefer JWT; do not grow browser key forms (phase rule) |
| `Workflow Board` as primary nav | Demoted only |
| Marketing demo seed as “real cohorts” | Do not present auto-seeded demo batches as live product data |

### 2.3 DnD ban

| Check | Pass criteria |
|-------|---------------|
| No drag-and-drop faculty workflow as product UX | No `draggable` / HTML5 DnD handlers on approved surfaces; Workflow Board DnD must not be a top-level or required path |
| If triage remains under Students | Prefer click/select stage controls; localStorage stages must not be marketed as enrollment truth |

---

## 3. Unsupported workflows (must stay hidden)

Do **not** expose nav, palette actions, or primary CTAs that claim these until backends/UI land:

| Workflow | Matrix class | Hide until |
|----------|--------------|------------|
| Classes & Schedule (session CRUD UI) | SHOULD BE HIDDEN | Admin session clients + student dummy gate |
| Bulk student import preview→commit | BACKEND MISSING | New import APIs + UI |
| Manual bulk enrollment / assignment | BACKEND MISSING | Enrollment write APIs |
| Groups / tags / courses admin | BACKEND MISSING | CRUD APIs + UI |
| Quiz assignment to batches/students | BACKEND MISSING | Admin assign APIs |
| Quiz results / cohort attempts dashboard | BACKEND MISSING | Admin results APIs |
| Import job history | BACKEND MISSING | Shared import-jobs store |

**Pass:** user cannot reach these via sidebar, palette, or Dashboard deep-links that open empty “coming soon” product shells as if live.

---

## 4. Real output per destination (smoke checklist)

Run as signed-in `admin` (JWT). Prefer live backend or recorded fixtures that match current routes — **do not** invent new endpoints.

| ID | Destination | Minimum real output | Primary APIs (unchanged) | Fail if |
|----|-------------|---------------------|--------------------------|---------|
| R1 | Dashboard | Numeric or honest `—` KPIs; activity/waitlist signals load or toast on failure | `GET …/overview`, `/metrics`, `/kpis/monthly`, role-split, activity | Fake catalog counts when APIs fail; blank crash |
| R2 | Students | List rows from API; create/edit/deactivate persists after refresh | `GET/POST/PATCH/DELETE …/students` | Empty mock-only table with no network; top-level Board required to operate |
| R3 | Batches | List batches; create/edit/delete; insights roster/pies for selected batch | `…/batches`, `…/batches/{id}/insights` | Session scheduler UI claimed; “Classes & Schedule” copy |
| R4 | Jobs Management | Stats/scrape/refresh/cleanup/export **or** clear auth error; Enrichment preview/commit reachable **inside** this destination | `/api/admin/jobs/{scrape,stats,refresh,cleanup-links,export}`, enrichment `summary` / `import-preview` / `import-commit` | Separate top-level Enrichment; “JobSpy” in chrome |
| R5 | Assessments | File import returns `inserted` / `rejected` (or validation errors) | `POST …/quiz-bank/import` | Assign/results panels claiming cohort scores |
| R6 | Mailing | Preview digest; dry-run/test path without requiring new APIs | `…/email-preview`, `…/send-digest` | “Email Station” label; send without preview affordance broken |
| R7 | Governance | Waitlist list + approve/reject; activity log rows; feedback list + review | waitlist GET/PATCH; `…/activity`; `…/feedback` GET/PATCH | Three separate top-level nav items remaining |

---

## 5. Desktop / mobile checklist

Viewports: **desktop ≥1280**, **laptop ~1024**, **mobile ≤390** (and one mid ~768).

| ID | Case | Pass |
|----|------|------|
| V1 | All 7 destinations reachable on desktop sidebar | Labels match §1; no forbidden labels from §2 |
| V2 | All 7 destinations reachable on mobile | Drawer/select/sheet equivalent; no horizontal pill overflow hiding destinations |
| V3 | Active destination indicated | `aria-current` or equivalent; visible focus |
| V4 | Command palette (⌘/Ctrl+K) lists only approved Navigation jumps | Same 7 labels; no demoted keys as primary Navigation rows |
| V5 | Each destination usable without horizontal scroll traps | Primary actions visible; tables scroll inside pane if needed |
| V6 | Logout / Refresh remain available | Both breakpoints |

---

## 6. APIs unchanged (contract freeze)

Product verification is **UI/IA only** for this phase. Backend routes and payloads must remain as on base unless a later approved phase says otherwise.

| ID | Check | Method |
|----|-------|--------|
| A1 | No new admin REST paths required for the 7 destinations | Diff `backend/app/api` vs base — expect **empty** for this B7 plan slice |
| A2 | Existing JWT admin + jobs admin routes still wired | Spot-check network tab / client helpers for §4 APIs |
| A3 | No deletion of working student/batch/quiz/feedback/activity/jobs endpoints | Same |
| A4 | Session/enrollment/import APIs may exist unused — UI must not pretend they are product-complete | Align with matrix “Hide until” |

---

## 7. Master pass/fail checklist (copy into RESULTS later)

Use after A–F integration. Mark `P` / `F` / `N/A` (blocked).

### Nav & chrome

- [ ] **N1** Sidebar shows exactly: Dashboard, Students, Batches, Jobs Management, Assessments, Mailing, Governance
- [ ] **N2** Sidebar does **not** show: Workflow Board, JobSpy Ops, Job Enrichment, Quizzes, Email Station, Activity, Feedback, Access Control, Classes & Schedule
- [ ] **N3** Command palette Navigation matches N1 / N2
- [ ] **N4** Section chip / hero title uses product labels (Batches not Classes; Mailing not Email Station; etc.)
- [ ] **N5** No faculty-visible string `JobSpy` in nav, palette, or primary headings
- [ ] **N6** No top-level DnD board; no required drag-drop to triage students
- [ ] **N7** Unsupported workflows (§3) have no primary nav/CTA

### Real output

- [ ] **R1–R7** each destination produces real API-backed output per §4

### Responsive

- [ ] **V1–V6** desktop + mobile reachability and chrome per §5

### Contract

- [ ] **A1–A4** APIs unchanged; no fake “working” claims for missing backends

### Regression hygiene

- [ ] **X1** Legacy section keys redirect to hosts (e.g. `board`→Students, enrichment→Jobs Management, activity/feedback/access→Governance) without resurfacing forbidden labels
- [ ] **X2** Dashboard deep-links land on approved destinations only
- [ ] **X3** Admin shell (brand, logout, refresh) preserved — no second chrome system

---

## 8. Suggested test layering (implement **only after** A–F UI stable)

Do **not** add failing suites on unfinished branches.

| Layer | Target | Examples (IDs) | Blocked until |
|-------|--------|----------------|---------------|
| Unit | `navConfig` / `adminNavGroups` / `resolveAdminSection` / section labels | N1–N5, X1 | Agent A nav merge merged |
| Unit | Absence of DnD exports / Board not in `adminNavItemDefs` | N6 | Agent A/B demotion |
| RTL smoke | Mount Admin page with mocked workspace; assert 7 nav buttons + palette items | N1–N4, V4 | Shell + palette wired to new defs |
| Manual / Playwright (opt.) | Signed-in admin happy path R1–R7 | §4 | Auth fixture + running API |
| Contract | `git diff base -- backend/app/api` empty for this program | A1–A3 | Anytime (can run early) |

**Out of scope for B7 implement phase:** Classes & Schedule e2e, bulk import preview/commit, enrollment writes, quiz assign/results — those are post–Agent B/C/D/F.

---

## 9. Evidence pointers

| Artifact / code | Use |
|-----------------|-----|
| `qa-artifacts/admin-product/CAPABILITY_MATRIX.md` (Agent A worktree) | Product truth for keep/hide/merge |
| `src/components/admin/navConfig.ts`, `shell/adminNavGroups.ts`, `sectionMeta.tsx`, `types.ts` | Visible nav + redirects |
| `src/components/pages/AdminPage.tsx`, `hooks/useAdminWorkspace.ts` | Palette + section mounting |
| `src/components/admin/views/*View.tsx` | Destination real output |
| `src/lib/api.ts`, `src/lib/jobspy-api.ts` | Client wiring (rename visibility ≠ delete module) |
| `backend/app/api/v1/admin.py`, `backend/app/api/jobs.py` | API freeze evidence |

---

## 10. Handoff

| Item | Status |
|------|--------|
| HEAD matches expected base | Yes — plan authored on `ca9901f3…` |
| Production components edited | **No** |
| Tests implemented | **No** (gated on A–F) |
| Artifact path | `qa-artifacts/admin-product/VERIFICATION_PLAN.md` |
| Next step for coordinator | After A–F integrate, run §7 checklist → write `RESULTS.md` (separate task) |

---

## Quick checklist (executive)

1. Only 7 approved pages visible (sidebar + palette).  
2. Removed/demoted pages and internal names absent from faculty chrome.  
3. Each destination shows real API-backed output (R1–R7).  
4. Desktop and mobile can reach all 7 destinations.  
5. No JobSpy / Email Station / Workflow Board top-level product naming.  
6. No DnD as product workflow.  
7. Unsupported workflows stay hidden.  
8. Admin/jobs APIs unchanged vs base.  
9. **Do not implement automated tests until A–F UI is finished.**
)
