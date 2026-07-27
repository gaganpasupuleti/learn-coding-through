# Student Engine Protection Map

**Agent:** B  
**Base:** `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`  
**Purpose:** Tell Phase 32 UI agents what they may chrome vs what they must not rewrite.  
**Related:** [STUDENT_PRODUCT_AUDIT.md](./STUDENT_PRODUCT_AUDIT.md) · [STUDENT_UI_BRANCH_SEQUENCE.md](./STUDENT_UI_BRANCH_SEQUENCE.md)

UI branches may change layout, navigation, page chrome, controls, states, responsiveness, accessibility, and presentation.  
UI branches must **not** rewrite protected engine logic.

---

## 1. Protection legend

| Class | Meaning |
|-------|---------|
| **LOCKED** | Do not modify algorithm, validation, scoring, persistence schema, or challenge contracts without a dedicated non-UI branch |
| **CHROME-OK** | Layout, typography, spacing, toolbars, empty/error shells, responsive wrappers |
| **HOST-OK** | Route wiring, shell content modes, ErrorBoundary wrappers, deep-links |
| **OUT-OF-SCOPE** | Owned by another track (Admin, Resume-Matcher, auth backend) |

---

## 2. Protected engines

### 2.1 Code Workbench

| Item | Path / symbol | Class |
|------|---------------|-------|
| Page entry | `src/features/code-practice/components/CodePracticePage.tsx` | CHROME-OK shell; LOCKED runners |
| Editors / run panels | `src/features/code-practice/components/*` | CHROME-OK presentation; LOCKED execution hooks |
| Language runners / validators | `src/features/code-practice/**` (incl. JS safety validator) | **LOCKED** |
| Mistakes / attempts storage | `codePracticeMistakes.ts`, attempts localStorage keys | **LOCKED** schema/keys |
| Route constant | `CODE_PRACTICE_ROUTE` (`/practice/code`) | HOST-OK keep stable |
| App ErrorBoundary | `App.tsx` practice fallback | HOST-OK |

**Allowed UI:** workspace header, panes, buttons styling, mobile fallback, loading/error presentation around existing run/test APIs.  
**Forbidden:** changing how code is executed, sandboxed, or scored.

### 2.2 SQL Practice

| Item | Path / symbol | Class |
|------|---------------|-------|
| Page entry | `src/features/sql-practice/components/SqlPracticePage.tsx` | CHROME-OK / LOCKED core |
| Question data | `src/features/sql-practice/data/*` | **LOCKED** unless content branch |
| Execution / validation / analytics | `utils/sqlPractice*.ts` | **LOCKED** |
| Progress / attempts / layout storage | localStorage helpers | **LOCKED** keys/schema |
| Route | `SQL_PRACTICE_ROUTE` (`/practice/sql`) | HOST-OK |

**Allowed UI:** schema panel layout, editor chrome, result table styling, navigator.  
**Forbidden:** changing SQL validation semantics or progress persistence format casually.

### 2.3 Typing Practice

| Item | Path / symbol | Class |
|------|---------------|-------|
| Feature page | `src/features/typing-practice/components/TypingPracticePage.tsx` | CHROME-OK / LOCKED metrics |
| Legacy wrapper | `src/components/pages/TypingTrainerPage.tsx` | HOST-OK thin wrapper |
| Mistakes / sessions | `typingMistakes.ts` | **LOCKED** |
| Route | `/practice/typing` | HOST-OK |

**Allowed UI:** mode selector layout, result summary presentation, responsive chrome.  
**Forbidden:** altering WPM/accuracy calculation or session recording contracts.

### 2.4 Power BI / DAX

| Item | Path / symbol | Class |
|------|---------------|-------|
| Entry | `PowerBiPracticePage.tsx` | HOST-OK sub-route switch |
| Landing / DAX pages | `PowerBiLandingPage`, `DaxPracticePage` | CHROME-OK |
| Placeholder validator | `daxPlaceholderValidator.ts` | **LOCKED** (honest limits) |
| Question rules | `daxQuestions.ts` `placeholderRules` | **LOCKED** |
| Routes | `/practice/powerbi`, DAX sub-route | HOST-OK |

**Allowed UI:** navigator, prompt layout, feedback panels styling.  
**Forbidden:** pretending full Power BI service; rewriting placeholder rule engine mid-UI.

### 2.5 Quiz / Assessments

| Item | Path / symbol | Class |
|------|---------------|-------|
| Student UI | `src/components/pages/QuizPage.tsx` | CHROME-OK heavily (Agent F) |
| API clients | `fetchCatalogQuizzes`, `startCatalogQuizAttempt`, `submitCatalogQuizAttempt` | **LOCKED** contracts |
| Backend grading | `backend/*` quiz catalog | **OUT-OF-SCOPE** for Phase 32 UI |
| AssessmentGuard | `AssessmentGuard` + `assessmentGuardEnabled = false` | Document; do not fake-enable without product decision |

**Allowed UI:** landing, intro, attempt layout, navigator, results presentation without leaking answers pre-submit.  
**Forbidden:** client-side “grading” that bypasses submit API; showing `correct_index` early; Admin import UI.

### 2.6 Project learning

| Item | Path / symbol | Class |
|------|---------------|-------|
| Catalog list | `ProjectsPage.tsx` | CHROME-OK (when unlocked) |
| Learning engine | `ProjectLearningPage.tsx` + project features | **LOCKED** core |
| Demo limits | `lib/demo-limits` | **LOCKED** behavior |

**Allowed UI:** locked/unavailable chrome; catalog card styling.  
**Forbidden:** fake completion; unlocking Projects in nav without product approval.

### 2.7 Authentication

| Item | Path / symbol | Class |
|------|---------------|-------|
| Auth helpers | `src/lib/auth.ts` | **LOCKED** |
| Login / password gate | `LoginPage`, `PasswordSetupGate` | OUT-OF-SCOPE except shell logout wiring |
| Session clear on logout | StudentShell → `clearAuth` | HOST-OK keep |

---

## 3. Non-engine surfaces (not “protected engines,” but honesty rules)

| Surface | Storage | UI rule |
|---------|---------|---------|
| Career Map | localStorage stages | May restyle; must not claim server syllabus sync |
| Practice Studio summaries | Reads engine localStorage via `practice-progress-summary` | Read-only reuse; do not fork metrics |
| Study Materials progress | localStorage percent | OK if labeled device progress |
| Assignments path queue | fixture module | Must not present as live faculty assignments without API |
| HackerRank panel | fixture + localStorage submits | Demo labeling required |
| Calendar demo events | fixture builder | Demo or replace with API |
| Dashboard dummy blend | `student-dashboard-dummy` | Prefer honesty for non-demo |
| Jobs | API | Chrome OK; no JobSpy branding |
| Resume Lab host | iframe + URL helpers | Track C / PR #118; Phase 32 must not rewrite builder host |
| Settings notify prefs | localStorage | Do not imply push/email delivery |

---

## 4. Shell / host invariants (Agent C)

| Invariant | Why |
|-----------|-----|
| Keep practice pathname sync | Engines and smokes depend on `/practice/*` |
| Keep `contentMode: 'fill'` for `resume-builder` | Iframe workspace; PR #118 assumes CQ chrome + body fill |
| Keep practice ErrorBoundary | Isolates engine crashes from full app reload |
| Keep deep-link allowlist + redirects | Hub → Progress; locked Projects policy |
| Do not import engine internals into shell | Avoid circular coupling |

---

## 5. What each UI agent may touch

| Agent | Engines |
|-------|---------|
| C | HOST-OK only (shell, modes, nav). No feature validators |
| D | No engines |
| E | CHROME-OK on Code/SQL/Typing/Power BI + Studio; **LOCKED** cores |
| F | Quiz **UI** only; API contracts locked |
| G | Career/Jobs/Settings/Hub redirect/Projects chrome; no Resume builder engine; no practice engines |

---

## 6. Verification proof required (engines)

Before claiming practice UI done, Agent E / verification must capture **actual**:

1. Code run output (pass and fail).
2. SQL result table + validation message.
3. Typing result (WPM/accuracy) + reload persistence if claimed.
4. DAX/Power BI validation feedback.
5. ErrorBoundary recovery without full reload.

Before claiming assessments done, Agent F must capture **actual**:

1. Start attempt API success.
2. Submit score from server.
3. Blocked/unavailable path if applicable.
4. No pre-submit answer leakage.

---

## 7. Intentionally not protected as “engines”

- StudentShell navigation structure (owned by contract + Agent C).
- CQ design tokens (extend carefully; do not invent a third system).
- Job board presentation.
- Static Flow Path graphs (demoted; still do not break roadmap JSON loaders casually).

These can change under Phase 32 rules, subject to navigation freeze and honesty requirements.
