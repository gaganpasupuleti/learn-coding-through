# Resume Lab R4 + R5 — Local verification & browser E2E

**Date:** 2026-07-27  
**Workstream:** B — Resume Agents R4 + R5  
**CQ worktree:** `learn-coding-through-resume-lab-sync`  
**CQ branch / SHA:** `phase-resume-lab-new-main-sync` @ `13a85208f5e716d7442fcb0592f1d3be7ca7c8c7`  
**RM worktree:** `Resume-Matcher-codequest-embed`  
**RM branch / SHA:** `phase-codequest-embed-mode` @ `647acd9add134ec0cd90c77bd498b5c77f4a3a47`  

**READINESS:** Ready for local review  

---

## Port inspection (before start)

| Port | Status | Owner (not killed) | Correct for this stack? |
| --- | --- | --- | --- |
| 5000 | LISTEN | `learn-coding-through-phase-31-ui-a` vite preview | **No** (Admin phase-31 UI) |
| 8000 | LISTEN | Dirty primary `learn-coding-through` uvicorn | **No** (do not touch primary) |
| 3000 | LISTEN | Unrelated `shadcnspace` Next.js | **No** |
| 8001 | FREE → started | RM backend (this worktree) | Yes |
| 17891 | FREE → started | CQ Local Connector (resume worktree) | Yes |

**Conflict policy:** Unrelated listeners were reported and left running. Verification used free alternate ports for CQ FE/BE and RM FE.

### Alternate stack used for R4/R5

| Service | URL used | Notes |
| --- | --- | --- |
| CQ frontend | http://127.0.0.1:5003 | `vite preview` of resume-lab-sync build |
| CQ backend | http://127.0.0.1:8002 | resume-lab-sync app + `RESUME_MATCHER_ENABLED=true`, local SQLite |
| RM frontend | http://localhost:3001 | `npm run dev -- -p 3001` |
| RM backend | http://127.0.0.1:8001 | `uv run uvicorn … --port 8001`, Ollama |
| Connector | http://127.0.0.1:17891 | `node src/start.mjs` |

Canonical `:5000` / `:8000` / `:3000` were **not** the Resume Lab sync apps.

**Smallest fix to use canonical ports:** stop only the three conflicting owners (phase-31 preview on 5000, primary uvicorn on 8000, shadcnspace on 3000), then start the documented stack from `docs/RESUME_APP_INTEGRATION.md`. Do not kill unrelated processes blindly.

---

## R4 — Endpoint proof

Bodies are masked/truncated. No tokens or private emails.

### 1) CQ backend health

| Item | Result |
| --- | --- |
| Endpoint | `GET http://127.0.0.1:8002/health` (resume worktree) |
| Status | **200** |
| Body | `{"status":"ok"}` |
| Auth | None |
| Also observed | `GET http://127.0.0.1:8000/health` → **200** `{"status":"ok"}` but owner is **primary dirty checkout**, not this branch |

### 2) RM backend health

| Item | Result |
| --- | --- |
| Endpoint | `GET http://127.0.0.1:8001/api/v1/health` |
| Status | **200** |
| Body | `{"status":"healthy","llm":{"healthy":true,"provider":"ollama","model":"gemma3:4b",…}}` |
| Auth | None |
| Failures | Earlier boots returned `degraded` / timed out while Ollama was restarting; recovered after `ollama serve` |

### 3) CQ authenticated Resume Matcher proxy health

| Item | Result |
| --- | --- |
| Endpoint | `GET http://127.0.0.1:8002/api/v1/resume-matcher/health` |
| Auth | **Required** (JWT). Unauthenticated → **401** |
| Status (student JWT) | **200** |
| Body | `{"enabled":true,"upstream":{"status":"healthy","llm":{"healthy":true,"provider":"ollama","model":"gemma3:4b",…}}}` |
| Primary `:8000` | Unauthenticated **401**; `RESUME_MATCHER_ENABLED` not set on primary env (default false) — do not use for this verification |

### 4) Connector health / pairing

| Item | Result |
| --- | --- |
| Endpoint | `GET http://127.0.0.1:17891/api/v1/status` |
| Status | **200** |
| Body (masked) | `connector.status=running`, `pairing.state=unpaired`, `pairing_required=true`, `ollama.connected=true`, `model_count=2` |
| Auth | Status is public; pairing/generation routes require pairing |
| UI | Resume Lab hub shows Connector **Running**, Pairing **Unpaired**, Ollama **Connected** |

### 5) CQ backend → RM reachability

| Item | Result |
| --- | --- |
| Direct | CQ host can reach `http://127.0.0.1:8001/api/v1/health` → **200** healthy |
| Via proxy | Authenticated CQ `:8002` proxy returns `enabled:true` + upstream healthy (above) |

---

## R5 — Browser E2E

**Base URL used:** `http://127.0.0.1:5003` (not canonical `:5000` — conflict)  
**Auth:** local SQLite demo student (`demo@student.com` / seeded default). Primary `.e2e-credentials.json` present but targets primary DB; not used against SQLite `:8002`.  
**Access (R1):** all authenticated non-admin students — **confirmed** with `role=student` reaching Career → Resume Lab. Admin shell not re-tested here.

### Shell / embed checks

| Check | Result |
| --- | --- |
| CQ shell visible on Resume Lab hub | **PASS** — `Code Quest Resume Lab`, Career nav |
| Local Connector panel | **PASS** — Running / Unpaired / Ollama Connected |
| Open resume builder → CQ chrome kept | **PASS** — host title `Resume builder`, badge `Resume Matcher` |
| RM only in iframe body | **PASS** — single iframe `title*="Resume Matcher"` |
| Embed query params | **PASS** — `…/dashboard?embed=codequest&parentOrigin=http%3A%2F%2F127.0.0.1%3A5003` |
| Host frame state | **PASS** — ready/loaded (no unavailable banner) |
| Duplicate RM outer chrome | **PASS** — iframe `header=0`, `footer=0`, `nav=0` |
| Reactive Resume | **PASS** — absent on hub and in iframe |
| postMessage / CORS | No iframe CORS/postMessage errors in network log; RM APIs via `:3001` returned **200** |
| Console noise | Benign `404 /_spark/loaded` from Spark preview stub only |

Screenshots: `qa-artifacts/resume-lab/screenshots/` (`01`–`13`, hub/builder/upload).

### Upload / parse / JD / match / cover letter

| Step | Result |
| --- | --- |
| Safe sample PDF | Created locally: `qa-artifacts/resume-lab/fixtures/sample-resume-safe.pdf` (synthetic, not a private resume) |
| Upload dialog | **PASS** — force-click Initialize Master Resume card → Upload Resume dialog |
| Upload API | **PASS** — `POST http://localhost:3001/api/v1/resumes/upload` → **200** |
| AI parse | **FAIL (fixture)** — UI: “AI parsing failed. Try a different file…” (minimal PDF / LLM parse — not private content) |
| JD analysis / match / edit-save-reload | **SKIPPED** — blocked on successful master resume parse |
| Cover letter / email | **SKIPPED** — same |

**Smallest fix for parse path:** retry with a real text-rich sample resume (still non-private), or confirm Ollama `gemma3:4b` parse under RM’s timeout; do not broaden product code for a tiny synthetic PDF.

### States observed

| State | Evidence |
| --- | --- |
| Loading | Host overlay / RM dashboard load |
| Success | Hub, builder shell, embed iframe, upload HTTP 200, connector/Ollama connected |
| Failure | Master resume AI parse failed on synthetic PDF; pairing remains unpaired until student pairs |

### Scripts

- `qa-artifacts/resume-lab/_r5_e2e.mjs` — hub/builder/embed smoke  
- `qa-artifacts/resume-lab/_r5_rm_flow.mjs` — RM card follow-up  
- Raw JSON: `_r5_e2e_raw.json`, `_r5_rm_flow.json`

---

## Failures & smallest recommendations

1. **Canonical ports occupied** by Admin phase-31 UI (`:5000`), primary backend (`:8000`), unrelated Next app (`:3000`).  
   → Free those three deliberately, then run the stack from `docs/RESUME_APP_INTEGRATION.md` on canonical ports.
2. **Vite `npm run dev` / CLI `--port` ignored** when config has `port: 5000` + `strictPort` (dev failed on occupied 5000).  
   → Use `vite preview --port 5003` (worked) or temporarily free `:5000`.
3. **Primary `:8000` not suitable** for Resume Matcher proxy (`RESUME_MATCHER_ENABLED` unset).  
   → Run resume-lab-sync backend with `RESUME_MATCHER_ENABLED=true` (as on `:8002`).
4. **Synthetic PDF parse failed** after successful upload.  
   → Re-test parse/JD/cover-letter with a richer non-private sample; no broad code change indicated from this fixture alone.
5. **Connector unpaired** in browser (expected until pair code entered).  
   → Pair via hub UI when testing generation through connector; Ollama already connected.

---

## Changes made (this agent)

| Area | Change |
| --- | --- |
| Product code | **None** |
| Local env (gitignored) | RM `apps/backend/.env` (Ollama, port 8001); CQ/RM `.env.local` for ports |
| Processes started | RM API `:8001`, connector `:17891`, RM FE `:3001`, CQ API `:8002`, CQ preview `:5003`, Ollama serve |
| Artifacts | This report, screenshots, safe sample PDF, E2E helper scripts under `qa-artifacts/resume-lab/` |

---

## PR readiness note

Shell + embed contract verification is strong on the alternate-port stack. Full generative tailor/cover-letter path was not completed (parse fixture failure + unpaired connector). Draft PRs remain appropriate for **local/PR review** of R2/R3 product commits; do **not** merge until canonical-port smoke + a successful parse/JD path are green.

---

*End of R4/R5 results.*
