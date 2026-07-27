# Student Navigation Contract

**Status:** FROZEN for Phase 32 (Agent B audit)  
**Base SHA:** `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`  
**Shell today:** `src/components/shells/StudentShell.tsx`  
**Router today:** `src/App.tsx` (`studentPage` + `?page=` + `/practice/*`)

This contract is the source of truth for Agent C (shell/nav) and all later student UI agents. Do not invent alternate primary destinations without updating this file.

---

## 1. Product navigation model (frozen)

Five program groups. Labels may be title-cased in UI; **group keys** are stable.

### HOME

| Order | Nav label | Page key | Notes |
|------:|-----------|----------|-------|
| 1 | Dashboard | `dashboard` | Default post-login student landing |

### LEARNING

| Order | Nav label | Page key | Notes |
|------:|-----------|----------|-------|
| 1 | Calendar | `calendar` | Planner / schedule surface |
| 2 | Live Classes | `live-classes` | Cohort sessions |
| 3 | Study Materials | `study-materials` | Reader / reports |
| 4 | Assignments | `assignments` | Graded / path work queue (not drill engines) |
| 5 | Progress | `progress` | Learning journey / skills map |

### PRACTICE

| Order | Nav label | Page key | Notes |
|------:|-----------|----------|-------|
| 1 | Practice Studio | `practice-studio` | Launcher + continue/recent |
| 2 | Code Workbench | `practice-code` | Path `/practice/code` |
| 3 | SQL Practice | `practice-sql` | Path `/practice/sql` |
| 4 | Typing Practice | `practice-typing` | Path `/practice/typing` |
| 5 | Power BI | `practice-powerbi` | Path `/practice/powerbi` (+ DAX sub-route) |
| 6 | Assessments | `quiz` | Student quiz / aptitude entry (nav label **Assessments**) |

### CAREER

| Order | Nav label | Page key | Notes |
|------:|-----------|----------|-------|
| 1 | Career Map | `roadmapper` | Role / syllabus journey |
| 2 | Jobs | `jobspy` | Student job board (no JobSpy branding in UI) |
| 3 | Resume Lab | `resume` | Host hub; builder is child `resume-builder` |
| 4 | Projects | `projects` | **Locked / unavailable** until product unlocks |

### ACCOUNT

| Order | Nav label | Page key | Notes |
|------:|-----------|----------|-------|
| 1 | Settings | `settings` | Profile + preferences |

---

## 2. Explicit removals / demotions

| Current item | Action | Deep-link policy |
|--------------|--------|------------------|
| Hub (`hub`) | **Remove from primary nav** | `?page=hub` → **redirect to `progress`** |
| Flow Path (`flow-roadmap`) | **Remove from primary nav** | Keep reachable from Practice Studio module card + `?page=flow-roadmap` |
| Quiz only via Assignments active-hack | Replace with **Assessments** nav item | `?page=quiz` highlights Assessments |
| Projects unlocked deep-link while nav locked | Treat as unavailable until unlock | Prefer redirect to locked empty or Career Map |

**Do not delete route handlers without a redirect.** No silent 404s for former bookmarks.

---

## 3. Child / nested destinations (not top-level)

| Page key | Parent highlight | Purpose |
|----------|------------------|---------|
| `resume-builder` | `resume` | Resume Matcher iframe workspace; shell `contentMode: 'fill'` |
| `learning` | `projects` | Project learning engine when a project is selected |

---

## 4. Shell interaction contract (Agent C)

Must preserve or improve:

1. Desktop expanded sidebar (navy `#0A1020`).
2. Desktop collapse / hide with persisted state (independent of Admin).
3. Mobile drawer with focus-safe open/close.
4. Brand → Dashboard.
5. Active route indicator (including nested parents).
6. Account menu: Settings + Log out (`clearAuth`).
7. Feedback entry (dialog).
8. Demo badge when demo session.
9. Visible keyboard focus rings.
10. Main landmark `#main-content`.
11. **Content modes:** `scroll` (default), engine-friendly full height, **iframe fill** for Resume builder.
12. Practice pathname sync for engine routes; clear practice path when leaving engines.
13. Deep-link boot from `?page=` allowlist + practice pathnames + legacy aliases (`course-player`, `learning-planner`).

Must not:

- Couple StudentShell to Admin components.
- Add Resume AI / Ollama logic.
- Rewrite practice engine internals.
- Reintroduce Hub as a primary item after freeze.
- Surface internal names: JobSpy, scraper packages, Resume-Matcher as a marketing brand in student chrome (Resume Lab / builder workspace labels are OK).

---

## 5. Today vs freeze (Agent C checklist)

| Today (`NAV_GROUPS`) | Freeze |
|----------------------|--------|
| Main: Dashboard, Calendar, Live Classes, Assignments, Study Materials | HOME + LEARNING (reorder: Study Materials before Assignments; add Progress) |
| Account: Settings, Progress, Hub | ACCOUNT: Settings only; Progress → LEARNING; Hub removed |
| Practice: Studio + 4 engines + Flow Path | PRACTICE: Studio + 4 engines + Assessments; Flow Path demoted |
| Career: Career Map, Jobs, Resume Lab, Projects locked | Same; keep Projects locked |

---

## 6. Active-state mapping

| `studentPage` | Sidebar active item |
|---------------|---------------------|
| `dashboard` | Dashboard |
| `calendar` | Calendar |
| `live-classes` | Live Classes |
| `study-materials` | Study Materials |
| `assignments` | Assignments |
| `progress` | Progress |
| `hub` (until redirect) | Progress (after redirect implementation) |
| `practice-studio` | Practice Studio |
| `practice-code` | Code Workbench |
| `practice-sql` | SQL Practice |
| `practice-typing` | Typing Practice |
| `practice-powerbi` | Power BI |
| `quiz` | Assessments |
| `flow-roadmap` | none (or Practice Studio if entered from Studio) |
| `roadmapper` | Career Map |
| `jobspy` | Jobs |
| `resume` / `resume-builder` | Resume Lab |
| `projects` / `learning` | Projects (when unlocked) |

---

## 7. Deep-link allowlist (target)

Keep on allowlist (with redirects where noted):

`dashboard`, `calendar`, `progress`, `hub`→progress, `projects` (gated), `quiz`, `flow-roadmap`, `jobspy`, `live-classes`, `practice-studio`, `study-materials`, `assignments`, `roadmapper`, `resume`, `resume-builder`, `settings`, `practice-code`, `practice-sql`, `practice-typing`, `practice-powerbi`

Aliases:

| Alias | Resolves to |
|-------|-------------|
| `landing` | `dashboard` |
| `course-player` | `study-materials` |
| `learning-planner` | `calendar` |
| `practice` / `practice-ground` | `practice-code` |
| `typing` | `practice-typing` |

---

## 8. Acceptance criteria (navigation)

- [ ] Sidebar groups match HOME / LEARNING / PRACTICE / CAREER / ACCOUNT.
- [ ] Hub absent from nav; `?page=hub` lands on Progress.
- [ ] Assessments opens Quiz UI; Assignments no longer falsely highlighted for quiz.
- [ ] Flow Path absent from primary nav; Studio still opens it.
- [ ] Projects remains non-navigable until unlock policy flips.
- [ ] Resume Lab → Open builder uses fill mode; back returns to Lab.
- [ ] Collapse persistence and mobile drawer verified.
- [ ] Logout clears session and returns to public landing/login flow.
- [ ] No root document overflow from shell chrome.
