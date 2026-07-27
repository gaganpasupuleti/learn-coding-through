# Code Quest Resume Lab sync audit (R1)

**Workstream:** B — Resume Agent R1 (read-only diagnosis)  
**Date:** 2026-07-27  
**Auditor role:** diagnosis only — no product/code changes beyond this artifact  

---

## 1. Repo / branch / SHA confirmation

| Check | Result |
| --- | --- |
| Worktree | `c:\Users\Admin\OneDrive\Documents\cursor\learn-coding-through-resume-lab-sync` |
| Top-level | Confirmed `learn-coding-through-resume-lab-sync` |
| Branch | `phase-resume-lab-new-main-sync` |
| HEAD | `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850` |
| HEAD subject | `Merge pull request #116 from gaganpasupuleti/phase-31a-admin-ops-architecture` |
| Remote | `origin` → `https://github.com/gaganpasupuleti/learn-coding-through.git` |
| Base expectation | Matches `origin/main` at `6e4d2d8dea3acdd959b124e4a0f6b6d361daa850` |
| Working tree | **Clean** (no unrelated modified/untracked product files at audit start) |

**Stop condition:** not triggered — tree was clean; audit proceeds.

### PR ancestry

| PR | Merge commit | Ancestor of HEAD? |
| --- | --- | --- |
| #112 (`phase/resume-lab-production-hardening`) | `188a10f2` | **Yes** (`git merge-base --is-ancestor` exit 0) |
| #113 (`sync/ui-lab-6060ba2-student-shell`) | `4f64764e` | **Yes** |

#112 landed Resume Lab / Resume Matcher / Local Connector production-hardening surface.  
#113 landed the student-shell UI Lab sync (Career nav + shell chrome used by Resume Lab).

### Sibling context (read-only, not mutated)

| Item | Value |
| --- | --- |
| Resume-Matcher embed worktree | `c:\Users\Admin\OneDrive\Documents\cursor\Resume-Matcher-codequest-embed` |
| Branch | `phase-codequest-embed-mode` |
| HEAD | `126d3e6edd7d5bb331c401d892bd11d2362ee8e6` (`Fix Ollama resume parsing and stabilize local dev tests.`) |
| Embed-mode code on that HEAD | **Not present** — no `CODEQUEST_*` / embed-mode app code at tip; branch name is ahead of implementation. Sibling branch `feature/codequest-integration-mode` / hardening commits exist in that repo’s history but are **not** ancestors of current embed-mode HEAD. |

---

## 2. Student surface map

### Navigation (Career group)

`src/components/shells/StudentShell.tsx` — Career group items:

| Label | Page key | State |
| --- | --- | --- |
| Career Map | `roadmapper` | live |
| Jobs | `jobspy` | live |
| **Resume Lab** | `resume` | **live** (not `locked` / not `soon`) |
| Projects | `projects` | `locked: true` |

Resume Lab is a first-class Career nav item for every authenticated student shell user.

### Routes / pages (App state machine)

`src/App.tsx` owns student pages (query deep-link `?page=` + in-memory `studentPage`):

| `studentPage` | Component | Shell chrome |
| --- | --- | --- |
| `resume` | `ResumeLabPage` | normal scroll StudentShell; Career → Resume Lab active |
| `resume-builder` | `ResumeBuilderWorkspacePage` | `contentMode="fill"`; sidebar still highlights `resume` |

Deep-link allow-list includes both `resume` and `resume-builder` (`DEEP_LINK_PAGES`).  
E2E uses `/?page=resume`. Sidebar navigation updates React state via `handleStudentNavigate` but does **not** rewrite `?page=` in the URL (only practice path sync clears/sets practice routes). Deep link works on first load; in-session URL may lag.

### Admin vs student

- `user.role === 'admin'` → `AdminPage` only; **no Resume Lab in admin shell**.
- Non-admin authenticated users get `StudentShell` + Resume Lab.
- Unauthenticated users never reach Resume Lab (login/landing gate).

### Hub page behavior

`ResumeLabPage` (`src/components/pages/ResumeLabPage.tsx`):

1. Title: “Code Quest Resume Lab”
2. `LocalConnectorPanel` (pair Local Connector → Ollama readiness)
3. CTA “Open resume builder” → navigates to `resume-builder`

### Builder workspace (iframe)

`ResumeBuilderWorkspacePage` (`src/components/pages/ResumeBuilderWorkspacePage.tsx`):

- Resolves iframe URL via `resolveResumeAppUrl()` (`src/lib/resume-app-url.ts`)
- Default fallback if unset: `http://localhost:3000/` (Resume Matcher frontend root)
- Config sources (in order): `window.__RUNTIME_CONFIG__.VITE_RESUME_APP_URL` → `import.meta.env.VITE_RESUME_APP_URL` → default
- Plain `<iframe>` with `allow="clipboard-read; clipboard-write"` — **no `sandbox` attribute**, no postMessage bridge attached
- Toolbar: Back, Reload, Open full screen (`window.open` same URL)

### Local Connector URL

`src/lib/connector-url.ts` + `LocalConnectorPanel`:

- Env: `VITE_CODEQUEST_CONNECTOR_URL` (runtime-config then Vite)
- Default: `http://127.0.0.1:17891`
- Pairing token in **sessionStorage** (`codequest.connector.paired-token`) — not from Vite secrets in normal flow

---

## 3. Access behavior (actual — do not change)

### Verdict

**All authenticated students** (role ≠ `admin`) can open Resume Lab and the builder workspace.

| Hypothesis | Evidence |
| --- | --- |
| One-email gate | **Not found** in frontend/backend Resume Lab paths |
| Email allow-list | **Not found** |
| Role-based beyond student/admin split | **No** — any non-admin authenticated user |
| Feature-flag / env gate on UI route | **No** — nav item always rendered; pages always mounted when `studentPage` matches |
| Backend API gate | CQ JWT via `get_current_user` only on `/api/v1/resumes/*` and `/api/v1/resume-matcher/*` |

Docs (`docs/RESUME_MATCHER_ATTRIBUTION.md`) say “CQ student auth / Resume Lab gate | Code Quest” — in code, that “gate” is **login + student shell**, not a tighter pilot allow-list.

### Implications

- Production exposure of Resume Lab = exposure of Career → Resume Lab to **every signed-in student**.
- Admins cannot use Resume Lab through the student shell without a student account.
- No frontend bypass was needed for this audit; no gates were altered.

---

## 4. Embed approach

```text
Student (auth) → StudentShell
  Career → Resume Lab (hub + Local Connector panel)
    → Open resume builder
      → ResumeBuilderWorkspacePage
        → iframe src = VITE_RESUME_APP_URL || http://localhost:3000/
          → Resume Matcher Next.js app
            → Resume Matcher FastAPI :8001 (standalone; docs forbid CODEQUEST_INTEGRATION_MODE for this cutover)
```

| Concern | Current approach |
| --- | --- |
| Embed tech | Full-page iframe of RM frontend |
| SSO / embed-bootstrap | **Retired / out of scope** (Reactive Resume path) |
| postMessage `codequest-ai/v1` | Implemented in `src/lib/ai/resume-bridge.ts` but **detached** — not wired into `ResumeBuilderWorkspacePage` |
| Generative AI for tailor | Inside Resume Matcher → Ollama (same machine Ollama Local Connector proves) |
| Optional CQ→RM proxy | `/api/v1/resume-matcher/*` (JWT at CQ; path allow-list in `resume_matcher_client.py`) |
| Canonical resume docs (this cutover) | Resume Matcher TinyDB (per attribution doc) — CQ `StudentResume` CRUD exists but is not the student builder UI |

### Production runtime injection

`frontend-entrypoint.sh` writes `runtime-config.js` including:

- `VITE_RESUME_APP_URL`
- `VITE_CODEQUEST_CONNECTOR_URL`

`public/runtime-config.js` local fallback has empty strings for those keys (dev then uses Vite env or code defaults).

---

## 5. Env var name presence (secrets not printed)

Worktree has **no** checked-in `.env` / `backend/.env` (absent — good). Names checked against examples + typed config only.

### Frontend (root `.env.example`, `src/vite-end.d.ts`, `public/runtime-config.js`, `frontend-entrypoint.sh`)

| Name | Present as name? |
| --- | --- |
| `VITE_RESUME_APP_URL` | **Yes** |
| `VITE_CODEQUEST_CONNECTOR_URL` | **Yes** |

### Backend (`backend/.env.example`, `backend/app/core/config.py`)

| Name | Present as name? |
| --- | --- |
| `RESUME_MATCHER_ENABLED` | **Yes** (default in config: `False`; example: `true`) |
| `RESUME_MATCHER_BASE_URL` | **Yes** |
| `RESUME_MATCHER_TIMEOUT_SECONDS` | **Yes** |
| `RESUME_MATCHER_CONNECT_TIMEOUT_SECONDS` | **Yes** |
| `ENABLE_HUGGINGFACE_AI` | **Yes** (default `false`) |

Also documented/exampled (extra, not in R1 required list): `RESUME_MATCHER_SERVICE_TOKEN`, `RESUME_MATCHER_MAX_RESPONSE_BYTES`, legacy `AUTO_START_RESUME_BACKEND*`.

Root `.env.example` correctly omits backend-only RM vars; backend `.env.example` correctly omits Vite vars.

---

## 6. Old Reactive Resume references

| Location | Status |
| --- | --- |
| `docs/RESUME_APP_INTEGRATION.md` | Declares RR retired; lists embed-SSO / postMessage bridge as intentionally out of scope |
| `docs/RESUME_MATCHER_ATTRIBUTION.md` | RR section marked **Retired** |
| `src/lib/ai/resume-bridge.ts` | Comment: detached after RR retirement; kept for tests / possible future embed client |
| `scripts/resume-lab-e2e.mjs` | Comment: RR steps removed; iframe expects Resume Matcher |
| `backend/app/models/models.py` `StudentResume` | Docstring: JSON shape adapted from Reactive Resume |
| `docs/repo-reuse-reviews/ui-repo-review-registry.md` | Historical reuse notes |
| `codequest-resume-app/` | **Absent** from this worktree |
| `reactive-resume/` | **Absent** from this worktree |

**Orphan / legacy CQ-native UI (not wired to App routes):**

- `src/components/pages/ResumeBuilderPage.tsx` — local form/preview builder (unused by `App.tsx`)
- `src/components/student-dashboard/ResumeReadinessCard.tsx` — unused import graph
- `backend/codequest-local-ai-lab/resume-lab/` — separate local Vite lab UI (not the main `:5000` student shell)

---

## 7. Exact files likely to change for R3 (Code Quest integration)

R3 = wire CQ shell to RM **embed mode** once R2 lands on Resume-Matcher. Prefer smallest diffs on these files:

### Must-touch (high probability)

1. `src/components/pages/ResumeBuilderWorkspacePage.tsx` — iframe `src` query/hash for embed mode; optional sandbox/allow; loading/error UX; possibly re-attach bridge or parent handshake
2. `src/lib/resume-app-url.ts` (+ `src/lib/resume-app-url.test.ts`) — append embed query params / path; origin validation
3. `docs/RESUME_APP_INTEGRATION.md` — document embed-mode URL contract and ports
4. `scripts/resume-lab-e2e.mjs` — assert embed-mode iframe URL / RM chrome differences
5. `.env.example` — only if new **frontend-visible** URL knobs appear (avoid inventing secrets)

### Likely touch (medium)

6. `frontend-entrypoint.sh` + `public/runtime-config.js` — if new client-visible embed flags
7. `src/vite-end.d.ts` — new `ImportMetaEnv` keys
8. `src/components/pages/ResumeLabPage.tsx` — copy/CTA if hub messaging changes for embed mode
9. `src/components/resume-lab/LocalConnectorPanel.tsx` — only if connector↔RM handshake UX changes
10. `docs/RESUME_MATCHER_ATTRIBUTION.md` — ownership / security notes for embed mode

### Backend (only if R3 needs CQ-side proxy/SSO — currently optional)

11. `backend/app/api/v1/resume_matcher.py`
12. `backend/app/services/resume_matcher_client.py` (`_ALLOWED_PATHS` expansion if new upstream routes)
13. `backend/app/core/config.py` + `backend/.env.example`
14. `backend/tests/test_resume_matcher_client.py`

### Shell / nav (only if access policy or Career IA changes — **do not change access in R1**)

15. `src/components/shells/StudentShell.tsx`
16. `src/App.tsx` (deep-link / `contentMode` / optional access gate)

### Cleanup candidates (defer unless R3 explicitly scopes cleanup)

- `src/lib/ai/resume-bridge.ts` (+ messages/tests) — revive or delete once embed contract is chosen
- `src/components/pages/ResumeBuilderPage.tsx`, resume form/preview/storage helpers — dead native builder
- `src/components/student-dashboard/ResumeReadinessCard.tsx` — orphan card

**Out of R3 Code Quest scope unless approved:** `backend/*` jobs, practice engines, Admin branches, dirty primary checkout, `.env` secret values.

---

## 8. Blockers for R2 / R3

### R2 (Resume-Matcher embed-mode work) — external worktree

| Blocker | Detail |
| --- | --- |
| Embed branch lacks embed implementation | `phase-codequest-embed-mode` @ `126d3e6` has no embed-mode frontend/backend surface yet |
| Integration-mode history not merged into embed tip | `CODEQUEST_INTEGRATION_MODE` hardening commits are **not** ancestors of current embed HEAD; CQ docs currently say **do not** enable integration mode for the builder cutover (it disables editor APIs) — R2 must define a distinct **embed mode** that preserves editor + Ollama |
| X-Frame / framing policy unknown until R2 | CQ iframe has no sandbox; RM must allow framing from CQ origins (`:5000`) |
| Cookie / auth boundary | Standalone RM has its own session model; embed mode must clarify whether students share CQ auth or stay RM-local |

### R3 (Code Quest sync) — this repo

| Blocker | Detail |
| --- | --- |
| Depends on R2 URL/contract | Cannot finalize `resolveResumeAppUrl` embed params until RM publishes them |
| Access policy product decision | Today: **all students**. If pilot should be one-email/allow-list, that is a deliberate later change — not present now |
| Detached bridge vs in-RM AI | Current product path puts generative AI inside RM; re-enabling `attachResumeBridge` may conflict unless R2 requests it |
| Dual resume stores | CQ `StudentResume` API + RM TinyDB — sync not in cutover scope; R3 should not invent sync unless asked |
| Env files absent in worktree | Local smoke needs operator-provided `.env` (names known; values not in repo) |
| URL deep-link hygiene | Sidebar nav does not persist `?page=resume(-builder)` — minor e2e/UX friction |

### Non-blockers (already green for starting R2)

- #112 / #113 ancestry confirmed on CQ HEAD
- Career → Resume Lab → iframe path exists end-to-end in code
- Env **names** documented for FE + BE
- Local Connector pairing panel exists on hub
- Working tree was clean for audit

---

## 9. Ready for R2 embed-mode work?

### **Yes** — with constraints

Code Quest side is **ready as a host**:

- Stable student shell + Career Resume Lab entry (#113)
- Hardened RM proxy + connector stack (#112)
- Iframe host page + URL resolver + runtime-config injection already in place

R2 should proceed on the Resume-Matcher worktree to implement embed mode **without** assuming CQ will change access gates or revive Reactive Resume SSO. R3 on CQ can then consume a documented embed URL (and optional handshake) with a small, listed file set.

**Not ready to ship student-facing embed mode end-to-end** until R2 lands framing-safe RM UI and an explicit URL/contract CQ can point `VITE_RESUME_APP_URL` at.

---

## 10. Return summary (for parent orchestrator)

| Field | Value |
| --- | --- |
| Access behavior | **All authenticated students** (non-admin); no one-email / allow-list |
| Embed approach | **Plain iframe** of Resume Matcher frontend (`VITE_RESUME_APP_URL` → default `http://localhost:3000/`); Local Connector on hub; postMessage bridge detached |
| Files to change (R3) | See §7 — primary: `ResumeBuilderWorkspacePage.tsx`, `resume-app-url.ts`, docs, e2e, runtime-config/entrypoint if new knobs |
| Blockers R2/R3 | RM embed branch tip has no embed code yet; framing/auth contract TBD; CQ access is open to all students |
| Ready for R2 embed-mode work | **Yes** (CQ host ready; R2 owns RM implementation) |

---

*End of R1 audit. No product code implemented.*
