# Student UI Branch Sequence

**Program track:** Phase 32 — Full Student UI  
**Parent branch:** `phase-32-student-ui-system-integration`  
**Parent base:** latest `origin/main` (audit base recorded: `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850`)  
**Rule:** One child PR → parent. Never PR student UI children directly to `main` in this program.  
**Docs freeze:** Agent B (`phase-32a-student-product-audit`) must land before UI children start from the shared parent SHA.

Related: [STUDENT_PRODUCT_AUDIT.md](./STUDENT_PRODUCT_AUDIT.md) · [STUDENT_NAVIGATION_CONTRACT.md](./STUDENT_NAVIGATION_CONTRACT.md) · [STUDENT_ENGINE_PROTECTION_MAP.md](./STUDENT_ENGINE_PROTECTION_MAP.md)

---

## 1. Child branch map

| Order | Branch | Agent | Purpose | Depends on |
|------:|--------|-------|---------|------------|
| 0 | `phase-32a-student-product-audit` | B | Docs freeze (this folder) | `origin/main` |
| 1 | `phase-32b-student-design-system-shell` | C | Tokens, shared student components, StudentShell, nav registry, deep-links, content modes | Audit freeze |
| 2 | `phase-32c-learning-pages-ui` | D | Calendar, Live Classes, Study Materials, Assignments, Progress (if not G) | C (shell/tokens) |
| 3 | `phase-32d-practice-pages-ui` | E | Practice Studio + engine **chrome** only | C + protection map |
| 4 | `phase-32e-student-assessments-ui` | F | Assessments / Quiz student UI | C (+ Assignments boundary from D) |
| 5 | `phase-32f-career-progress-settings-ui` | G | Career Map, Jobs, Settings, Hub redirect, Progress if not D, Projects chrome | C + Hub decision |
| 6 | `phase-32g-student-ui-verification` | Verification | Smoke, a11y, deep-links, overflow, screenshots | Parent after C–G |

Parallelism: D / E / F / G may run in parallel **after** C is integrated into the parent, if file ownership does not overlap. Prefer integrating C first.

---

## 2. Ownership boundaries

### Agent C — `phase-32b-student-design-system-shell`

**May edit**

- `src/components/shells/StudentShell.tsx`
- Student nav registry / collapsed hook
- `src/components/student-dashboard/cq/*` tokens (extend, do not fork a second system)
- Shared student layout primitives (`StudentPageFrame`, empty/error/loading primitives as needed)
- Shell-focused tests
- Deep-link / contentMode wiring in `App.tsx` **only** as required for nav + fill/scroll/engine modes

**Must not**

- Rewrite practice engine logic under `src/features/*`
- Admin pages
- Resume-Matcher repo or Ollama
- Broad page content redesigns owned by D–G

**Proof**

- All freeze nav routes open
- Collapse persists; mobile drawer works
- Logout clears session
- Resume builder fill mode still works
- Dashboard still loads
- No root overflow

### Agent D — `phase-32c-learning-pages-ui`

**Owns:** Calendar, Live Classes, Study Materials, Assignments (queue chrome), Progress if assigned here.

**Must not:** practice engines, Career pages, Admin, Resume builder.

**Critical honesty fixes from audit**

- Calendar: stop implying real schedule while using only `buildScheduleDemoEvents`
- Live Classes: Join only with real URL/action
- Assignments: separate from Assessments; label fixture queue until API exists

### Agent E — `phase-32d-practice-pages-ui`

**Owns:** Practice Studio + presentation chrome for Code / SQL / Typing / Power BI.

**Must not:** change validators, scorers, challenge data contracts, or execution pipelines (see protection map).

**Proof:** actual run/validate/typing/DAX outputs in success and error paths.

### Agent F — `phase-32e-student-assessments-ui`

**Owns:** `QuizPage` and Assessments landing/attempt/results UX.

**Must not:** Admin quiz import, backend grading changes.

**Nav:** page key remains `quiz`; label **Assessments**.

### Agent G — `phase-32f-career-progress-settings-ui`

**Owns:** Career Map, Jobs student UI, Settings, Hub redirect implementation, Projects landing chrome when approved, Progress if not owned by D.

**Must not:** Resume inner iframe/workspace (Track C / PR #118), Resume-Matcher, Admin.

**Hub:** implement redirect Hub → Progress + deep-link proof.

### Verification — `phase-32g-student-ui-verification`

**Owns:** checklists, smoke scripts updates if needed, QA artifacts under student-ui.

**Must not:** feature work disguised as test fixes beyond selectors.

---

## 3. External track interactions

| Track | Branch / PR | Interaction with Phase 32 |
|-------|-------------|---------------------------|
| Admin | PR #117 / #119 / phase-31c | No file overlap expected; combine only in local-review |
| Resume host | PR #118 | Preserve fill mode + do not rewrite `ResumeBuilderWorkspacePage` in 32b–32f |
| Resume-Matcher | Track D | Separate repo; iframe only |

**PR #118 shell conflict summary:** no StudentShell diff; conflict risk is Agent C removing iframe fill support or Agent G editing Resume builder. Sequence shell carefully and re-smoke Resume Lab after C.

---

## 4. Suggested integration order on parent

1. Merge / cherry-pick **32a** docs into parent (or treat as already on parent history).
2. Integrate **32b** (shell) — gate for others.
3. Integrate **32c**, **32d**, **32e**, **32f** (resolve nav + page conflicts: Assessments vs Assignments, Progress owner).
4. Run **32g** verification on parent.
5. Local-review combine with Admin + Resume tracks separately (`local-review/codequest-complete-product`) — do not push.

---

## 5. Launch readiness (C–G)

| Agent | Ready after 32a? | Notes |
|-------|------------------|-------|
| C | **Yes** | Implement frozen nav groups; Hub out; Assessments in; Flow demoted |
| D | **Yes** | Honesty fixes listed in audit |
| E | **Yes** | Protection map binding |
| F | **Yes** | Assessments destination frozen |
| G | **Yes** | Hub → Progress; Projects locked policy |

**Coordinator gate:** shared parent SHA for all children; primary dirty checkout untouched; no UI work on the audit branch beyond these docs.
