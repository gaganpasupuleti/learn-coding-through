# Student Page Capability Matrix

**Agent:** B  
**Base:** `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`  
**Inspected:** 2026-07-27  
**Legend — Data class:** `API` · `localStorage` · `fixture` · `static` · `placeholder` · `protected-engine` · `blend` (API + dummy)

**Visible now** = reachable from current StudentShell or deep-link on main.  
**Final destination** = Phase 32 freeze group from [STUDENT_NAVIGATION_CONTRACT.md](./STUDENT_NAVIGATION_CONTRACT.md).

---

## Matrix

| Page key | User task | Frontend | Backend / storage | Actual working output | Missing / dishonest | States (L/E/Err/S) | Overflow / visual | Fake controls | Deep-link risk | Visible now | Final destination | Recommendation |
|----------|-----------|----------|-------------------|----------------------|---------------------|--------------------|-------------------|---------------|----------------|-------------|-------------------|----------------|
| `dashboard` | See what to do today | `StudentDashboardPage` + CQ panels | API schedule/progress/typing/enrollment/projects + career local + practice localStorage; demo **blend** | KPIs, continue practice, deadlines when API up | Dummy blend can mask empty cohorts | L: yes · E: weak · Err: toast · S: panels | CQ-aligned; good baseline | Continue practice real nav | Low | Yes | HOME / Dashboard | **Polish** — keep as visual SoT |
| `calendar` | Plan week / see events | `StudentCalendarPage` + schedule grids | **fixture** `buildScheduleDemoEvents`; planner hook loads API but grid ignores it for events | Demo week/day/month UI | Not real cohort calendar | L: minimal · E: empty day · Err: weak · S: demo | Complex grids; mobile risk | Implied real schedule | `learning-planner` alias | Yes | LEARNING / Calendar | **Rebuild honesty** (Agent D) — real events or Demo badge |
| `live-classes` | Join cohort sessions | `LiveClassesPage` | API `fetchUpcomingSchedule` + **blend**/dummy fallback | Lists upcoming/past | **Join has no onClick**; no `meeting_url` on type | L: yes · E: yes · Err: silent fallback · S: list | CQ-aligned | **Join (live)** | Low | Yes | LEARNING / Live Classes | **Fix Join** or disable until URL exists |
| `study-materials` | Read study reports | `StudyMaterialsPage` | Static book report catalog; progress **localStorage** | Reader, chapters, local % | No server progress sync | L: catalog · E: search empty · Err: load report · S: reading | Long markdown overflow risk | Downloads only if real files | `course-player` alias | Yes | LEARNING / Study Materials | **Polish** — keep local progress honest |
| `assignments` | Do assigned work | `AssignmentsPage` + tabs | **fixture** `PATH_ASSIGNMENTS`; Quiz API in tab; HackerRank local | Demo queue + real quizzes + local HR submit | Not faculty assignments API | L: n/a · E: empty bands · Err: quiz errors · S: toast | Split panes on LG | Demo queue / HR submit | Assignments highlight ≠ quiz | Yes | LEARNING / Assignments | **Separate** Assessments; mark demo queue |
| `progress` | See learning journey | `StudentProgressPage` | Same as dashboard snapshot | Journey flow + skill chips | Fabrication risk if dummy blend | L: yes · E: partial · Err: toast via hook · S: map | Flow canvas overflow | — | Medium (complex UI) | Yes | LEARNING / Progress | **Primary progress surface**; absorb Hub |
| `hub` | “Progress hub” | `StudentHubPage` | API stages/catalog + career local | 3 cards + Jobs CTA | Redundant | L: yes · E: copy · Err: toast · S: cards | Old slate styling | Jobs CTA duplicate | Must redirect | Yes | **Redirect → Progress** | **Redirect**; remove nav |
| `practice-studio` | Pick a drill | `PracticeStudioPage` | localStorage summaries only | Module cards + shortcuts | No server recommendations | Instant · E: “not started” · Err: n/a · S: nav | CQ-aligned | — | Low | Yes | PRACTICE / Studio | **Enhance** chrome only (Agent E) |
| `practice-code` | Solve code challenges | `CodePracticePage` | **protected-engine** + localStorage attempts/mistakes | Run/check on device | — | Engine-owned + route ErrorBoundary | Editor overflow | — | `/practice/code` | Yes | PRACTICE / Code | **Chrome only** |
| `practice-sql` | Practice SQL | `SqlPracticePage` | **protected-engine** + localStorage progress/attempts | Query run + validation | — | Engine-owned + ErrorBoundary | Result table overflow | — | `/practice/sql` | Yes | PRACTICE / SQL | **Chrome only** |
| `practice-typing` | Typing drills | `TypingTrainerPage` → feature | **protected-engine** + localStorage sessions | WPM/accuracy | — | Engine-owned | — | — | `/practice/typing` | Yes | PRACTICE / Typing | **Chrome only** |
| `practice-powerbi` | Power BI / DAX | `PowerBiPracticePage` | **protected-engine**; DAX **placeholder** rules | Landing + DAX checks | Full BI engine limited | Engine-owned + ErrorBoundary | — | — | `/practice/powerbi`, `/practice/dax` | Yes | PRACTICE / Power BI | **Chrome only**; honest DAX limits |
| `flow-roadmap` | Explore topic graphs | `FlowRoadmapPage` | **static** roadmap options + flow UI | Interactive graphs | Decorative purple system | Weak L/E | Glow / pill UI inconsistency | — | Keep deep-link | Yes | Demoted (Studio) | **Demote** from nav |
| `quiz` | Take assessments | `QuizPage` | **API** catalog list/start/submit | Real attempts/scores when API seeded | Guard disabled in App | L: list · E: empty catalog · Err: yes · S: results | Long questions wrap risk | Timer does not auto-submit (documented) | Highlight Assessments | Yes | PRACTICE / Assessments | **Primary Assessments UI** (Agent F) |
| `roadmapper` | Follow role path | `CareerFlowPage` | **localStorage** path + stage statuses; static paths | Map + readiness panels | Not server syllabus truth | Weak L · E: defaults · Err: n/a · S: local | Slate layout vs CQ | Stage completion local only | Low | Yes | CAREER / Career Map | **Polish**; label local progress |
| `jobspy` | Find jobs | `JobSpyPage` | **API** jobs + save/apply | Browse/detail/saved when API up | Others tab placeholder | L: yes · E: yes · Err: banner · S: list | Old 3xl header | Others “Coming soon” OK | Low | Yes | CAREER / Jobs | **Polish**; remove JobSpy naming |
| `resume` | Start resume work | `ResumeLabPage` | Connector panel (local health) | Open builder CTA | Depends on RM stack | Connector states | StudentPageFrame | — | Low | Yes | CAREER / Resume Lab | Track C / #118; G may chrome only |
| `resume-builder` | Edit/tailor resume | `ResumeBuilderWorkspacePage` | iframe to Resume Matcher | Embed when URL configured | Config error path | L: overlay · Err: config · S: iframe | Needs fill mode | — | Medium | Yes | Child of Resume Lab | **Do not rewrite** in 32 UI agents |
| `projects` | Pick catalog project | `ProjectsPage` | **API** `fetchCatalogProjects` | Cards when seeded | Nav locked but deep-link open | L: skeleton · E: yes · Err: retry · S: select | Purple glow system | Locked nav mismatch | High | Deep-link yes | CAREER locked | Keep locked; fix deep-link |
| `learning` | Learn inside project | `ProjectLearningPage` | **protected-engine** + API | Project learning flow | Needs selectedProjectId | Engine-owned | — | Demo project limits | Not deep-linked alone | Nested | Child of Projects | Protect engine |
| `settings` | Account prefs | `SettingsPage` | Auth user; notify prefs **localStorage** | Profile read-only; toggles persist | Toggles don’t notify | Instant · E: n/a · Err: n/a · S: local write | CQ-aligned | Notify toggles dishonest | Low | Yes | ACCOUNT / Settings | Disclose or remove fake notifies |

---

## State coverage detail (priority pages)

### Live Classes

| State | Present? | Notes |
|-------|----------|-------|
| Loading | Yes | Spinner card |
| Empty upcoming | Yes | Dashed empty |
| Error | Weak | API failure → dummy/empty without explicit error card |
| Success | Yes | List |
| Join | **Broken when enabled** | No handler / no URL field |

### Calendar

| State | Present? | Notes |
|-------|----------|-------|
| Loading | Weak | Demo events sync |
| Empty day | Yes | Grid empty slots |
| Error | No | No API error for demo grid |
| Success | Demo only | |

### Assignments

| State | Present? | Notes |
|-------|----------|-------|
| Loading | No (fixture) | |
| Empty bands | Yes | Per today/week/later |
| Error | Via Quiz tab | |
| Success | Toast on HR submit (local) | |

### Jobs

| State | Present? | Notes |
|-------|----------|-------|
| Loading | Yes | |
| Empty | Yes | |
| Error | Yes | Offline + dismissible error |
| Success | Yes | |
| Placeholder | Others tab | Acceptable if not fake-filled |

### Hub

| State | Present? | Notes |
|-------|----------|-------|
| All | Adequate but redundant | Redirect instead of polish |

---

## Duplicate destination index

| Cluster | Keys | Keep |
|---------|------|------|
| Progress | `hub`, `progress`, dashboard panels | `progress` + dashboard overview |
| Practice entry | `practice-studio`, engines | both |
| Assessment | `assignments` quiz tab, `quiz` | `quiz` as Assessments; assignments queue separate |
| Roadmaps | `roadmapper`, `flow-roadmap` | Career Map primary; Flow demoted |
| Jobs | `hub` CTA, `jobspy` | `jobspy` only |

---

## Acceptance criteria (per freeze destination)

### HOME — Dashboard

- Answers: what now, streak, deadlines, continue practice, path progress.
- No fake CTAs; practice continue navigates to a real engine.
- Dummy blend labeled or disabled for non-demo when product requires honesty.

### LEARNING — Calendar

- Events from API or clearly Demo.
- Today marker; responsive week/day/month.
- Event detail does not invent join links.

### LEARNING — Live Classes

- Real title/topic/batch/time/status.
- Join only with real URL/action; else disabled with reason.

### LEARNING — Study Materials

- Catalog navigation + reader + prev/next.
- Progress only if persisted (local OK if labeled).

### LEARNING — Assignments

- Distinguish demo vs real assignments.
- Open actions go to real engines/quiz/HR panel with honest capability.

### LEARNING — Progress

- Journey + skills from real snapshot fields.
- Empty state for new students without fabricated %.
- Owns former Hub job of “learning progress.”

### PRACTICE — Studio + engines

- Studio: continue / modules / honest locked states.
- Engines: protected logic unchanged; shared chrome; run/validate proof required in Agent E.

### PRACTICE — Assessments

- Catalog/assigned list honesty; attempt/submit/results without answer leakage.
- Failure states for closed/unavailable/network.

### CAREER — Map / Jobs / Resume / Projects

- Career Map: local progress labeled until server syllabus exists.
- Jobs: no JobSpy branding; Others stays placeholder or hidden.
- Resume: Lab hub only in G; builder = Track C.
- Projects: locked until unlock; no fake progress.

### ACCOUNT — Settings

- Profile from auth.
- Preferences only if meaningful; no pretend notification delivery.
