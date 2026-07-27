# Student Product Audit

**Agent:** B (Student product audit)  
**Mode:** Docs only — no UI implementation  
**Worktree:** `learn-coding-through-phase-32a`  
**Branch:** `phase-32a-student-product-audit`  
**Base:** `origin/main` @ `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`  
**Inspected:** 2026-07-27  
**Primary sources:** `src/components/shells/StudentShell.tsx`, `src/App.tsx`, student page components under `src/components/pages/`, practice engines under `src/features/*`

**Companion docs:** [STUDENT_NAVIGATION_CONTRACT.md](./STUDENT_NAVIGATION_CONTRACT.md) · [STUDENT_PAGE_CAPABILITY_MATRIX.md](./STUDENT_PAGE_CAPABILITY_MATRIX.md) · [STUDENT_UI_BRANCH_SEQUENCE.md](./STUDENT_UI_BRANCH_SEQUENCE.md) · [STUDENT_ENGINE_PROTECTION_MAP.md](./STUDENT_ENGINE_PROTECTION_MAP.md)

---

## 1. Executive verdict

| Area | Status | Notes |
|------|--------|--------|
| Student SPA shell + grouped nav | **Works** | In-memory `studentPage` in `App.tsx`; no React Router student paths except practice pathname sync |
| Dashboard design language | **Partial truth** | CQ tokens used on several learning pages; Flow Path / Projects / Hub / Jobs still older visual systems |
| Learning schedule | **Mostly fixture / blended** | Calendar uses demo events; Live Classes API + dummy blend; Join when live has **no handler** |
| Practice engines | **Protected + local progress** | Code / SQL / Typing / Power BI intact; Studio is a chrome launcher |
| Assessments | **API-backed quiz** | Catalog quiz attempt/submit real; Assignments queue is **fixture**; HackerRank panel is **local demo** |
| Career Map | **localStorage** | Path/stage statuses client-only |
| Jobs | **API-backed** | Browse/save/apply wired; Others tab placeholder |
| Resume Lab | **Host + iframe** | Lab hub + builder workspace on main; PR #118 hardens embed (no StudentShell edits) |
| Hub | **Redundant** | Thin progress cards + Jobs CTA; overlaps Progress + Dashboard |
| Projects | **Locked in nav; deep-link open** | Catalog API works; nav item `locked: true` but `?page=projects` still loads |

**Source of truth (product):** Main app on `:5000` owns auth, student routes, practice engines, jobs UI, and Resume Lab host. `codequest-frontend-kit/` is not the production student surface for Phase 32.

---

## 2. How student routing works today

| Piece | Path | Role |
|-------|------|------|
| Auth gate | `src/App.tsx` | Students get `StudentShell`; admins get `AdminPage` |
| Page state | `studentPage: StudentPage` | In-memory; not URL-driven except practice paths + `?page=` deep links |
| Shell | `src/components/shells/StudentShell.tsx` | Navy sidebar, mobile drawer, collapse via `useStudentNavCollapsed`, Feedback dialog, account menu |
| Practice URL sync | `syncPracticePath` | Maps engines ↔ `/practice/code\|sql\|typing\|powerbi` (+ DAX sub-route) |
| Deep links | `?page=<StudentPage>` | Allowlist in `DEEP_LINK_PAGES`; aliases: `course-player`→study-materials, `learning-planner`→calendar, `landing`→dashboard |
| Nested pages | `learning`, `resume-builder` | Shell highlights parent (`projects` / `resume`); not in sidebar list |

**Navigation model today (sidebar groups):** Main · Account · Practice · Career — **not** the program HOME / LEARNING / PRACTICE / CAREER / ACCOUNT freeze. See navigation contract for the frozen target.

---

## 3. Route inventory (every shell / App destination)

| Nav / page key | Label (today) | Component | Data class | In target freeze? |
|----------------|---------------|-----------|------------|-------------------|
| `dashboard` | Dashboard | `StudentDashboardPage` | API + localStorage practice summaries + optional dummy blend | **HOME** |
| `calendar` | Calendar | `StudentCalendarPage` | **Fixture** schedule demo (+ planner API unused for event grid) | **LEARNING** |
| `live-classes` | Live Classes | `LiveClassesPage` | API + dummy blend | **LEARNING** |
| `assignments` | Assignments | `AssignmentsPage` | **Fixture** path queue + embeds Quiz + HackerRank demo | **LEARNING** |
| `study-materials` | Study Materials | `StudyMaterialsPage` | Static catalog + **localStorage** reading progress | **LEARNING** |
| `progress` | Progress | `StudentProgressPage` | Same snapshot as dashboard (API + career local) | **LEARNING** |
| `hub` | Hub | `StudentHubPage` | API stages/catalog + career local + Jobs CTA | **Remove from nav** → redirect |
| `settings` | Settings | `SettingsPage` | Auth user + **localStorage** notify prefs (no delivery) | **ACCOUNT** |
| `practice-studio` | Practice Studio | `PracticeStudioPage` | localStorage practice summaries only | **PRACTICE** |
| `practice-code` | Code Workbench | `CodePracticePage` | **Protected engine** + localStorage attempts | **PRACTICE** |
| `practice-sql` | SQL Practice | `SqlPracticePage` | **Protected engine** + localStorage progress | **PRACTICE** |
| `practice-typing` | Typing Practice | `TypingTrainerPage` → typing feature | **Protected engine** + localStorage | **PRACTICE** |
| `practice-powerbi` | Power BI | `PowerBiPracticePage` | **Protected engine** (DAX placeholder rules) | **PRACTICE** |
| `flow-roadmap` | Flow Path | `FlowRoadmapPage` | Static roadmap graphs | **Demote** (Studio / deep-link only) |
| `quiz` | (via Assignments highlight) | `QuizPage` | **API** catalog attempt/submit | **PRACTICE → Assessments** |
| `roadmapper` | Career Map | `CareerFlowPage` | **localStorage** path/stages | **CAREER** |
| `jobspy` | Jobs | `JobSpyPage` | **API** jobs | **CAREER** |
| `resume` | Resume Lab | `ResumeLabPage` | Connector panel + open builder | **CAREER** |
| `resume-builder` | (child) | `ResumeBuilderWorkspacePage` | iframe host | CAREER child; Track C / PR #118 |
| `projects` | Projects (locked) | `ProjectsPage` | **API** catalog | **CAREER locked** until ready |
| `learning` | (child of projects) | `ProjectLearningPage` | **Protected** project engine | Keep; not top-level |

---

## 4. Duplicate destinations

| Duplicate cluster | Pages | Recommendation |
|-------------------|-------|----------------|
| Progress overview | Hub, Progress, Dashboard progress panels | **Hub redirects to Progress.** Dashboard stays overview; Progress owns journey detail |
| Practice entry | Practice Studio + each engine in sidebar | Keep both: Studio = hub; engines = direct drill. Studio remains primary “start here” |
| Quiz access | Assignments → Quiz Zone tab, `?page=quiz`, Assignments nav active-hack | Freeze **Assessments** as PRACTICE nav item; Assignments keep graded queue only |
| Roadmaps | Career Map (`roadmapper`) vs Flow Path | Career Map = role syllabus; Flow Path = topic graphs. **Flow Path off primary nav**; link from Studio |
| Jobs CTA | Hub “Open Job Board”, Career → Jobs | Jobs only under CAREER |
| Calendar vs Live Classes | Calendar demo events vs Live Classes schedule API | Calendar = planner surface; Live Classes = session list. Agent D must stop fake Calendar scheduling and align markers to real APIs |
| Resume | Resume Lab hub vs builder workspace | Keep two-step: Lab → builder (`contentMode: fill`) |

---

## 5. Hub decision (frozen)

### Recommendation: **Redirect Hub → Progress**

| Option | Verdict |
|--------|---------|
| Become “My Learning” as a new page | **No** — Progress already is the learning-progress surface; a rename of the Progress **label** is enough if product wants friendlier copy |
| Redirect to Dashboard | Weaker — Dashboard is “what now,” not progress detail |
| Redirect to Practice Studio | Wrong domain — Hub is learning/progress, not drills |
| Keep Hub as useful | **No** — cards duplicate Progress + Dashboard; Jobs CTA duplicates CAREER |
| **Redirect to Progress** | **Yes** — smallest honest fix |

### Implementation rules (Agent G; shell wiring Agent C)

1. Remove Hub from primary sidebar.
2. `?page=hub` and any in-app `onNavigate('hub')` → `progress` (preserve query aliases if added).
3. Do not delete the route file until redirect + deep-link proof lands in Agent G / G verification.
4. Do not invent a third progress page named My Learning.

---

## 6. Loading / empty / error / success (summary)

Full per-page matrix: [STUDENT_PAGE_CAPABILITY_MATRIX.md](./STUDENT_PAGE_CAPABILITY_MATRIX.md).

| Severity | Finding |
|----------|---------|
| Critical | Live Classes **Join** when `status === 'live'` is enabled but has **no `onClick`** and `UpcomingSession` has **no meeting URL** — fake primary action |
| High | Calendar grid is **100% demo events** while copy implies a real schedule |
| High | Assignments path queue + HackerRank submit are **fixtures / localStorage**, not cohort assignments API |
| Medium | Settings notification toggles persist locally but drive **no notifications** |
| Medium | Jobs **Others** tab is explicit Coming soon (OK if labeled; do not add fake lists) |
| Medium | Dashboard / Live Classes silent dummy blend can look like “real” cohort data for demo users |
| Low | Hub loading spinner OK; empty stage copy OK — still redundant |
| Good | Projects load / empty / error / retry patterns are honest |
| Good | Practice engines wrap in ErrorBoundary with retry fallback |
| Good | Resume builder config error + iframe loading overlay exist on main |

---

## 7. Overflow and visual inconsistency

| Issue | Where | Phase owner |
|-------|-------|-------------|
| Mixed canvases: `#F4F5F7` CQ pages vs `bg-slate-50` / `bg-background` + purple glow | Hub, Jobs, Flow Path, Projects, Career Map | C tokens + D/E/F/G page polish |
| Oversized titles (3xl–4xl) vs CQ 20–22px page title | Hub, Jobs, Flow Path, Projects | D–G |
| Flow Path indigo pills / glass cards | `FlowRoadmapPage` | E (demoted) or G if touched |
| Nested scroll risks: Progress `overflow-hidden` + React Flow | Progress | D or G |
| Resume iframe needs `contentMode: fill` | App + shell | **C must preserve**; PR #118 depends on it |
| Practice engines need full workspace height | Code/SQL/Typing/Power BI | C shell modes + E chrome |
| Horizontal overflow on long quiz / code | Quiz, editors | E / F |
| Mobile drawer + collapsed desktop already exist | StudentShell | C refine, do not rebuild from scratch |

---

## 8. Fake / nonfunctional / dishonest controls

| Control | Behavior | Required fix direction |
|---------|----------|------------------------|
| Live Classes **Join** (live) | Enabled button, no navigation | Disable until `meeting_url` (or equivalent) exists; or wire real URL |
| Settings notification toggles | localStorage only | Label as “device preferences” or hide until backend delivery exists |
| HackerRank **Run** | Toast “local sandbox preview” | Keep honest labeling; do not claim HackerRank cloud |
| HackerRank **Submit** | localStorage set | Label as practice/demo until assignment API exists |
| Assignments path queue | Static `PATH_ASSIGNMENTS` | Replace with API or mark Demo in UI (Agent D) |
| Calendar events | `buildScheduleDemoEvents()` | Replace with API events or Demo badge (Agent D) |
| Projects locked nav vs deep-link | Sidebar locked; URL opens page | Either unlock when ready or deep-link → locked empty state |
| AssessmentGuard | `assessmentGuardEnabled = false` | Document; do not pretend lockdown works |

---

## 9. Deep-link risks

| Risk | Detail | Mitigation |
|------|--------|------------|
| `?page=` allowlist vs shell | `learning` not in allowlist (OK — needs project id state) | Keep |
| `hub` deep-link | Survives after nav removal | Redirect to `progress` |
| `projects` while locked | Students can bypass lock | Redirect to locked/unavailable or Career Map until approved |
| `quiz` without Assessments nav | Works; Assignments wrongly highlighted | Add Assessments; highlight Assessments for quiz |
| `resume-builder` | Opens builder without Lab context | OK; Back returns to Lab |
| Practice pathnames | `/practice/*` sync on navigate; leaving clears to `/` | Keep; Agent C must not break |
| `course-player` / `learning-planner` aliases | Remapped | Keep for bookmarks |
| Stale kit / Phase 21 maps | Docs still call Hub “Practice Hub” | Phase 32 docs supersede for student nav |

---

## 10. PR #118 vs Phase 32 shell conflicts

**PR #118** (`phase-resume-lab-new-main-sync`): Resume Matcher embed sync — **does not modify `StudentShell.tsx` or `App.tsx`.**

| PR #118 touch | Phase 32 conflict risk | Rule |
|---------------|------------------------|------|
| `ResumeBuilderWorkspacePage.tsx` | Medium if G/C “simplify” Resume | **Out of scope for Phase 32 page agents.** Track C owns host |
| `src/lib/resume-app-url.ts`, embed handshake/host-state | Low for student UI | Do not rewrite in 32b–32f |
| Docs / qa-artifacts / e2e scripts | None for UI agents | Ignore |
| Shell `contentMode: fill` (already on main) | **High if Agent C removes fill mode** | Agent C must keep scroll / engine / iframe workspace modes |
| Career chrome around Resume | Phase 32f owns Career pages but **not** Resume inner workspace | G may polish Resume **Lab** chrome only if sequenced after #118; never RM iframe internals |

**Merge order implication:** Prefer merging or rebasing PR #118 Resume host before/with local-review combine; Phase 32 shell work must re-test Resume Lab → builder fill layout after shell changes.

---

## 11. Page acceptance criteria (program-level)

Every visible student page after Phase 32 must:

1. Use CQ canvas tokens (or explicit engine workspace frame) — one visual system.
2. Have honest loading, empty, error, and success (or success-equivalent) states.
3. Never show an enabled button that cannot complete its action.
4. Never fabricate percentages, schedules, or grades as if server-backed when they are local/fixture — label Demo or remove.
5. Preserve protected engines (see protection map).
6. Work on desktop, tablet, and mobile drawer without clipped primary actions.
7. Support keyboard focus and semantic structure.
8. Deep-link or redirect safely for every former primary destination.

Per-page criteria: capability matrix + branch sequence owners.

---

## 12. Readiness to launch Agents C–G

| Agent | Branch | Blocked on this audit? | Ready? |
|-------|--------|------------------------|--------|
| C | `phase-32b-student-design-system-shell` | Needs frozen nav + Hub redirect rule + shell modes | **Yes** |
| D | `phase-32c-learning-pages-ui` | Needs Calendar/Live/Assignments honesty flags | **Yes** |
| E | `phase-32d-practice-pages-ui` | Needs engine protection map | **Yes** |
| F | `phase-32e-student-assessments-ui` | Needs Assessments as PRACTICE destination | **Yes** |
| G | `phase-32f-career-progress-settings-ui` | Needs Hub decision + Projects locked policy | **Yes** |
| Verification | `phase-32g-student-ui-verification` | After C–G land on parent | After integration |

**Gate:** Coordinator should treat this doc set as the freeze. Do not start C–G UI until parent branch `phase-32-student-ui-system-integration` exists from the same main SHA and children share that base.

---

## 13. Intentionally unchanged

- No UI, backend, or migration changes in this branch.
- Admin surfaces (PR #117 / #119) out of scope.
- Resume-Matcher Ollama hardening out of scope (Track D).
- Practice engine algorithms / validators untouched.
