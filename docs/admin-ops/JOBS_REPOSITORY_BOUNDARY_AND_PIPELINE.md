# Jobs Repository Boundary and Pipeline

**Phase:** 31A Admin Ops Architecture (planning)  
**Agent:** B — Jobs and enrichment audit (read-only)  
**Status:** Architecture / ownership audit — no app code changes in this document’s produce step  
**Written:** 2026-07-26

## 1. Audit provenance

| Repo | Path inspected | Branch / SHA | Role in this audit |
|------|----------------|--------------|--------------------|
| **learn-coding-through** (primary worktree) | `c:\Users\Admin\OneDrive\Documents\cursor\learn-coding-through-phase-31a-admin-ops` | `phase-31a-admin-ops-architecture` @ `4f64764e732b2adcd1cd05302ff95e4e27bad4e8` | Source of truth for schema, admin UI, student Job Board, approval |
| **codequest-jobs-ops** | `C:\Users\Admin\Downloads\codequest-jobs-ops` | HEAD = `origin/main` @ `3ac1e3dce733288a548e68ff7df3b75b4bdf6c97` (local branch name also `phase-31a-admin-ops-architecture`) | Ops producer (scrape / enrich / quiz generation) |

Dirty checkout `learn-coding-through` (non-worktree) was **not** written to.  
jobs-ops was inspected only; this file is the sole write target.

---

## 2. Mandatory target architecture (non-negotiable)

| Principle | Owner |
|-----------|--------|
| Users, batches, attempts, approval, admin UI, student Job Board APIs | **learn-coding-through** (SoT) |
| Scraping, JD acquisition helpers, normalization, role-family mapping rules, enrichment generation, quiz pack generation | **codequest-jobs-ops** (operations producer) |
| Student-facing product / second Job Board | **Forbidden** in jobs-ops |
| Communication | Versioned **manifest** and/or **signed ingest API** owned by learn-coding-through |
| Shared production Postgres writes from jobs-ops | **Forbidden** — jobs-ops must not independently write the same production DB |
| Scraped rows vs enrichment overlays | **Preserved separation** (`scraped_jobs` immutable by enrichment; overlays in `job_enrichments`) |
| Generated quiz packs | Versioned + **admin approval** before student publication |
| Every generated artifact / import batch | Must carry: pipeline run ID, source repo SHA, rules/generator version, input hash, timestamp, row counts, rejected-row reasons |

**Current reality diverges from this target.** Section 7 lists conflicts.

---

## 3. learn-coding-through — what exists today

### 3.1 Domain tables (SoT schema via Alembic)

Owned and migrated only in learn-coding-through (`backend/alembic/versions/20260626_16` … `20260705_21`).

| Table | Purpose | Notes |
|-------|---------|--------|
| `scraped_jobs` | Raw multi-source listings | PK `id` = `sha256(source:url)[:32]`; stable student/admin join key `job_id` = `CQJ-YYYYMMDD-NNNN`; `link_status`, `ingest_profile` |
| `job_scrape_runs` | Scrape/refresh/cleanup audit | Admin JobSpy Ops dashboard |
| `job_roles` / `job_role_levels` | Taxonomy SoT | Seeded from `backend/app/data/job_role_seed.py`; docs in `docs/jobs/JOB_ROLE_ID_MODEL.md` |
| `job_enrichments` | Curated overlay on `job_id` | **No FK** to `scraped_jobs` (dropped in `20260705_21`); fields for JD status, skills, `approved_status`, `approved_by`/`approved_at` |
| `quiz_packs` / `quiz_pack_questions` | Role-prep packs | Distinct from Stage/Role `quiz_questions`; linked via `job_enrichments.quiz_pack_id` |
| `job_posts` / `job_applications` | Internal portal (legacy/fixture) | **Separate** from scraped Job Board — do not conflate |

Model comments explicitly state: enrichment overlays do not mutate raw scrape rows.

### 3.2 JD / enrichment fields and approval states

Enrichment columns (import schema + model):

- Live/JD: `job_live_status` (`LIVE` \| `EXPIRED` \| `UNKNOWN`), `jd_fetch_status` (`FETCHED` \| `BLOCKED` \| `PARTIAL` \| `UNKNOWN`), `jd_summary`
- Role mapping: `actual_role_id`, `actual_role_name`, `role_level_id`, `experience_level`, `mapping_confidence`, `manual_review_needed`
- Skills buckets: `required_skills`, `good_to_have_skills`, `tools`, `programming_languages`, `databases`, `frameworks`, `student_preparation_topics`
- Quiz link: `quiz_pack_id`
- Approval: `approved_status` default `PENDING`; observed values in read APIs: `PENDING`, `NEEDS_REVIEW`, `APPROVED` (import sets `NEEDS_REVIEW` when `manual_review_needed=yes`)

**Gap:** Fields `approved_by` / `approved_at` exist, and admin summary counts APPROVED rows, but there is **no HTTP approve/reject endpoint** for enrichments. Import commit only upserts with PENDING/NEEDS_REVIEW. Workflow doc (`MANUAL_JOB_ENRICHMENT_WORKFLOW.md`) describes Phase 27D review queue — partially implemented as read/list, not as state transitions.

**Quiz packs:** `active` boolean only — **no** pack version, publication status, or approval columns.

### 3.3 Jobs API routes (learn-coding-through)

Router: `backend/app/api/jobs.py`

| Surface | Routes | Owner responsibility |
|---------|--------|----------------------|
| Student Job Board | `GET /api/jobs`, `GET /api/jobs/overview`, `GET /api/jobs/{id}` | Public list of **active** `scraped_jobs`; overview KPIs + enrichment role counts; detail is scrape row only (`NormalizedJob` has **no** enrichment fields) |
| Admin JobSpy Ops | `GET /admin/jobs/stats`, `POST /admin/jobs/refresh`, `POST /admin/jobs/cleanup-links`, `POST /admin/jobs/scrape`, email digest, `GET /admin/jobs/export` | Auth: `require_jobs_admin` / `X-Admin-Key` |
| Admin enrichment | `GET …/enrichment/summary\|review\|list\|{job_id}`, `POST …/import-preview`, `POST …/import-commit` | CSV preview/commit into `job_enrichments` |

### 3.4 Admin / student UI

| UI | Path | Behavior |
|----|------|----------|
| Student Job Board | `src/components/pages/JobSpyPage.tsx` (+ jobspy components) | Consumes `/api/jobs` + overview; filters by experience/source; apply via scrape URL |
| JobSpy Ops | `src/components/admin/views/JobSpyOpsView.tsx` | Refresh profiles, cleanup links, export CSV, stats |
| Job Enrichment | `src/components/admin/views/JobEnrichmentView.tsx` | Summary + CSV import preview/commit (`CONFIRM IMPORT`) |
| Client API | `src/lib/jobspy-api.ts` | Typed wrappers for above |

Student board visibility rule today: **`link_status == active`** on scrape rows. Enrichment `approved_status` is **not** a gate for listing. Overview `enrichmentRoleSummary` counts enrichments joined to active scrapes **without** filtering `APPROVED`.

### 3.5 In-repo scrape / refresh / cleanup / enrichment scripts

| Script | Location | What it does |
|--------|----------|--------------|
| Profile refresh / JobSpy scrape | `backend/app/services/job_scraper.py`, `job_refresh.py`, `job_store.py` | Admin + `run_job_auto_refresh.py` |
| Link cleanup | `backend/app/services/job_link_checker.py`, `backend/scripts/run_job_link_cleanup.py` | HEAD/GET link status |
| Full maintenance | `backend/scripts/run_jobs_full_maintenance.py` | Link check → purge dead → dedupe → re-enrich |
| India full pipeline | `scripts/run_india_jobs_full_pipeline.py` | All scrape profiles → skill enrichment |
| Rules-v1 enrichment | `scripts/run_job_skill_enrichment.py` | Classifies → CSV → import commit path |
| Quiz pack generation | `backend/scripts/generate_job_family_quiz_packs.py` + `job_family_quiz_bank.py` | Upserts packs/questions; links enrichments |
| Export helpers | `scripts/export_jobs_excel.py`, admin CSV export | Ops support |
| Schema ensure / Naukri import | `backend/scripts/ensure_job_schema.py`, `import_naukri_scraper.py` | Ops helpers |

### 3.6 Tests present (main)

Under `backend/tests/`: job store job_id, experience filter, email flow, board overview, delete non-active jobs.  
**Missing / thin:** enrichment import/approval state machine, quiz pack publication, signed ingest/manifest, dual-writer race with sister repo.

### 3.7 Docs already in main (jobs)

- `docs/jobs/JOB_ROLE_ID_MODEL.md`
- `docs/jobs/JOB_ENRICHMENT_IMPORT_SCHEMA.md`
- `docs/jobs/QUIZ_PACK_IMPORT_SCHEMA.md`
- `docs/jobs/MANUAL_JOB_ENRICHMENT_WORKFLOW.md`
- `docs/jobs/FRESHER_ROLE_FAMILY_CATALOG.md`

These remain the **contract SoT** for IDs and CSV shapes; jobs-ops must align to them, not fork them silently.

---

## 4. codequest-jobs-ops — what exists today

### 4.1 Layout (actual clone, not guessed)

```
codequest-jobs-ops/
  README.md
  naukri_jobs_scraper/     # scrape + dual-write
  codequest_jobs/          # pipeline: scrape → links → enrich → quizzes
```

Note: several READMEs still say `_tools/codequest_jobs` / `_tools/naukri_jobs_scraper` (legacy nest path). On this clone the packages live at **repo root**.

### 4.2 Pipeline entrypoint

`codequest_jobs/run_jobs_pipeline.py` — steps: `scrape`, `links`, `enrich`, `quizzes`.

| Step | Implementation | Writes |
|------|----------------|--------|
| scrape | `naukri_jobs_scraper/run_all_sources.py` (Naukri API + python-jobspy Indeed/LinkedIn) | Local `naukri_scraper` **and** CodeQuest `scraped_jobs` + `job_scrape_runs` via `codequest_sync.py` |
| links | `codequest_jobs/link_checker.py` | Updates `scraped_jobs.link_status` (optional purge) |
| enrich | `codequest_jobs/enrichment.py` (rules-v1) | Upserts `job_roles`/`job_role_levels` via `role_taxonomy.ensure_taxonomy`, upserts `job_enrichments`, writes CSV under `codequest_jobs/output/` |
| quizzes | `codequest_jobs/quiz_packs.py` + `quiz_generators.py` | Upserts `quiz_packs` / replaces `quiz_pack_questions`; sets `job_enrichments.quiz_pack_id` |

Env: `DATABASE_URL` (local scraper table), `CODEQUEST_DATABASE_URL` (shared app DB).  
`codequest_jobs/db.py` resolves `CODEQUEST_DATABASE_URL` or falls back to `DATABASE_URL`.

### 4.3 Scrapers / normalization / JD

| Capability | Module | Notes |
|------------|--------|-------|
| Naukri search + detail | `naukri_jobs_scraper/naukri_api.py` | Description from API fields; expiry check helpers |
| JobSpy client | `naukri_jobs_scraper/jobspy_client.py` | Indeed/LinkedIn (+ google optional) |
| Normalization | `naukri_jobs_scraper/normalize.py` | `UnifiedJob`; `source_job_id` matches CodeQuest `scraped_jobs.id` hash |
| Role family keywords | `naukri_jobs_scraper/role_keywords.py` | Family-scoped scrape queries |
| Dual-write to CodeQuest | `naukri_jobs_scraper/codequest_sync.py` | Assigns `CQJ-*`, inserts scrape runs |
| Link recheck | `codequest_jobs/link_checker.py` | HTTP HEAD/GET + optional Naukri API |
| Role-family mapping | `codequest_jobs/enrichment.py` + `role_taxonomy.py` | Near-duplicate of main `run_job_skill_enrichment.py` |
| Quiz generation | `quiz_generators.py` | Template MCQ + workbench stubs (weaker bank than main `job_family_quiz_bank.py`) |
| Ops DB push (local table) | `push_to_production.py`, `push_json_to_db.py` | Copies into `naukri_scraper` — separate from CodeQuest dual-write |

**JD fetchers:** There is **no** dedicated multi-site JD fetcher stage. JD text is whatever the scrape source returned (`description`). Enrichment infers `jd_fetch_status` from description length (UNKNOWN / PARTIAL / FETCHED), not from a blocked-login-aware fetch pipeline.

### 4.4 Sister sync contract (as written in repo)

`codequest_jobs/sync_contract.md` currently documents jobs-ops as writing the **same Postgres tables** CodeQuest reads (`scraped_jobs`, `job_enrichments`, `quiz_packs`, …) and names CodeQuest files as taxonomy/enrichment SoT. That contract matches **today’s implementation** and **violates** the Phase 31A mandatory boundary (no independent production DB writes). It must be rewritten when the producer/consumer boundary lands.

### 4.5 Tests and operational controls

| Area | Status in jobs-ops |
|------|---------------------|
| Automated tests (`test_*`, pytest) | **None** found |
| Pipeline run manifest / SHA / input hash | **None** |
| Signed API / versioned import handshake | **None** — direct SQL |
| Dry-run / staging-only default | Partial (`--no-codequest`, smoke caps) — production URL still first-class |
| Quiz approval gate | **None** — packs set `active=TRUE` and replace questions immediately |
| Admin approval before student visibility | **None** — writes enrichments with PENDING/NEEDS_REVIEW; student board ignores approval |
| Observability | Print summaries + CSV side-files; no structured run registry |

---

## 5. Responsibility matrix (target ownership)

Legend: **Own** = create/evolve; **Consume** = read-only or via approved ingest; **Forbidden**.

| Responsibility | learn-coding-through | codequest-jobs-ops |
|----------------|----------------------|--------------------|
| Alembic schema / migrations | **Own** | Forbidden |
| Users, batches, auth, admin keys | **Own** | Forbidden |
| Student Job Board UI + `/api/jobs*` | **Own** | Forbidden |
| JobSpy Ops + Job Enrichment admin UI | **Own** | Forbidden |
| Approval / publication of enrichments & quiz packs | **Own** | Forbidden to publish |
| Taxonomy ID SoT (`job_role_seed`, docs) | **Own** | Consume / mirror only |
| Scrape execution (Naukri + JobSpy) | Prefer **retire or thin-wrap** after cutover | **Own** (producer) |
| Link recheck at scale | Prefer ops; main may keep emergency admin cleanup | **Own** |
| Rules-based enrichment generation | Import/approve only | **Own** generation |
| Quiz pack content generation | Import/approve only | **Own** generation |
| Staging / artifact store | Ingest landing zone (API or object storage) | **Own** local `output/` + manifests |
| Production DB writes for generated rows | **Own** (via signed ingest) | **Forbidden** direct |
| Manifest / provenance fields | Validate & store | Emit on every run |

---

## 6. Target pipeline (producer → SoT → students)

```text
[codequest-jobs-ops]
  scrape → normalize → (optional JD deepen) → link check
       → enrich (rules-vN) → quiz generate (gen-vN)
       → write VERSIONED MANIFEST + artifacts (CSV/JSON)
                    │
                    │  signed HTTPS / CI artifact
                    ▼
[learn-coding-through ingest API]
  validate schema + taxonomy + hashes
  stage rows (not student-visible)
  admin preview / approve
       │
       ├─ scraped_jobs upsert (idempotent by source:url / job_id policy)
       ├─ job_enrichments upsert (new version; approval required)
       └─ quiz_packs (+ questions) versioned; publish only when APPROVED
                    │
                    ▼
[Student Job Board]
  active scrapes (+ APPROVED enrichment overlay / quiz CTA only)
```

### 6.1 Required manifest fields (every pipeline run)

Emit one JSON (and/or CSV sidecar) per run, e.g. `pipeline_manifest_v1`:

| Field | Meaning |
|-------|---------|
| `pipeline_run_id` | UUID unique per invocation |
| `source_repo` | `codequest-jobs-ops` |
| `source_repo_sha` | git SHA of producer |
| `consumer_contract_version` | e.g. enrichment CSV schema + quiz schema version |
| `rules_version` / `generator_version` | e.g. `enrichment-rules-v1`, `quiz-gen-v1` |
| `input_hash` | Hash of scrape inputs / prior artifact set |
| `started_at` / `finished_at` | UTC ISO-8601 |
| `steps` | Per-step status |
| `row_counts` | found / saved / updated / skipped / rejected |
| `rejected_row_reasons` | Aggregated codes + samples |
| `artifact_uris` | Paths or object keys for scrape/enrich/quiz files |

learn-coding-through must reject ingest without a valid manifest + signature (or CI-trusted channel).

### 6.2 Versioning / approval rules

1. **Scraped jobs** remain the raw layer; enrichment never overwrites title/company/url.
2. **Enrichments** may be regenerated, but student-visible fields come only from `approved_status=APPROVED` (or an explicit published version column — to be added). Unapproved overlays are never student-visible.
3. **Quiz packs** need `version` + publication state; regenerating questions must not silently replace the pack students are already taking mid-cohort without a new version + approval. Existing `active` packs may remain as **legacy** content; **all new publication requires approval**.
4. Sister (or any producer) may suggest `PENDING` / `NEEDS_REVIEW` only through ingest; it must not flip rows to student-published states.

---

## 7. Conflicting / overlapping ownership (current)

These are the highest-priority boundary breaks found by inspection.

### 7.1 Critical: dual writers on production tables

| Conflict | Evidence |
|----------|----------|
| jobs-ops writes CodeQuest Postgres directly | `CODEQUEST_DATABASE_URL` + `codequest_sync.save_to_scraped_jobs`, `enrichment.upsert_enrichments`, `quiz_packs.upsert_pack`, `link_checker.cleanup_job_links` |
| Main also writes same tables | Admin refresh, cleanup, enrichment import, quiz script, maintenance |
| Race on `CQJ-*` allocation | Both implement “max seq for date + 1” without a shared DB sequence / advisory lock across processes |

**Target:** jobs-ops → artifacts/manifest only; main owns all production writes.

### 7.2 Duplicate scrape control planes

| Main | Sister |
|------|--------|
| JobSpy Ops refresh profiles (`internship_india`, `fresher_india`, …) via `job_refresh` | `run_all_sources` family-scoped scrape (`python-dev`, …) dual-write |
| `scripts/run_india_jobs_full_pipeline.py` | `codequest_jobs/run_jobs_pipeline.py` |

Both can load India jobs into `scraped_jobs` with **different `ingest_profile` semantics** (profile keys vs family slugs), confusing student experience filters that prefer profile keys.

### 7.3 Duplicate enrichment engines

| Main | Sister |
|------|--------|
| `scripts/run_job_skill_enrichment.py` | `codequest_jobs/enrichment.py` |

Near-identical `TITLE_RULES` / skill lexicon. Sister ON CONFLICT updates overwrite `approved_status` on re-run — can clobber human-approved rows.

### 7.4 Duplicate quiz generators + immediate publish

| Main | Sister |
|------|--------|
| Richer bank: `job_family_quiz_bank.py` | Template generator: `quiz_generators.py` |
| `generate_job_family_quiz_packs.py` | `quiz_packs.py` deletes+reinserts questions; sets `active=TRUE` |

No approval/version gate in either path before packs exist for linking.

### 7.5 Duplicate taxonomy seeders

Main: Alembic + `job_role_seed.py`.  
Sister: `role_taxonomy.ensure_taxonomy()` upserts into the same tables when enrich/quizzes run. Taxonomy drift risk if copies diverge.

### 7.6 Duplicate link checkers

Main: `job_link_checker.py` (+ admin cleanup).  
Sister: `link_checker.py` (+ pipeline step). Same table, two operators.

### 7.7 Approval vs student visibility mismatch

- Enrichment has `approved_status` but **no approve API**.
- Student `/api/jobs` does not require APPROVED enrichment (and does not even return enrichment detail).
- Overview role chips count unapproved enrichments.
- Workflow docs promise student enrichment display later; current student surface is scrape-first.

### 7.8 Sister docs claim shared-DB SoT

`sync_contract.md` / root README advertise writing the same tables. That is accurate for today’s code and **wrong for Phase 31A target** — treat as debt to rewrite, not as architecture to preserve.

### 7.9 Path / packaging confusion in jobs-ops docs

READMEs reference `_tools/...` while clone layout is top-level. Ops runbooks risk wrong cwd commands.

### 7.10 No producer tests / weak provenance

jobs-ops has verify scripts (`verify_db.py`, `verify_production.py`) but no unit/integration suite for classify/normalize/pack ID rules. No pipeline manifest emission.

---

## 8. Clear ownership decisions (recommended freeze)

Until cutover PRs land, treat the following as the planning freeze:

1. **Schema + admin UI + student APIs + production Postgres writes:** only learn-coding-through (sole production publisher).
2. **Heavy scrape / enrich / quiz generation work:** develop in codequest-jobs-ops; emit **versioned manifests or signed API payloads** only — **no dual writes** to production Postgres.
3. **Emergency dual-write** (legacy `CODEQUEST_DATABASE_URL`): treat as **forbidden debt** for production target; if still used pre-cutover, staging-only, single operator, never concurrent with main refresh/enrich — must be removed by contract cutover.
4. **Taxonomy changes:** PR in learn-coding-through first; jobs-ops mirrors in a follow-up (or generates from exported seed JSON).
5. **Publication:** only main admin approval moves enrichment/quiz-pack content to student-visible states (`APPROVED`). Legacy `active` packs may remain until re-versioned.
6. **job_posts portal:** remains main-only; out of scope for sister pipeline.

---

## 9. Gap backlog (architecture, not implementation)

Ordered for Phase 31 follow-ons:

1. Define signed **ingest API** or CI artifact import in learn-coding-through (scrapes, enrichments, quiz packs + manifest).
2. Rewrite jobs-ops `sync_contract.md` to **producer artifacts**, not shared DB.
3. Remove or gate `CODEQUEST_DATABASE_URL` writes behind an explicit `--unsafe-direct-db` (default off).
4. Add enrichment **approve/reject** APIs + UI; gate any future student enrichment overlay on `APPROVED`.
5. Add quiz pack **version + publication** columns/workflow.
6. Unify `ingest_profile` vocabulary (profile keys vs family slugs) or store family separately.
7. Deduplicate enrichment/quiz rule engines — single rules package version referenced by both repos.
8. Emit manifests from `run_jobs_pipeline.py`; persist run registry on ingest.
9. Add jobs-ops tests for normalize, classify, pack IDs, manifest schema.
10. Retire parallel full pipelines in main once producer+ingest is reliable (keep emergency admin refresh).

---

## 10. File index (quick reference)

### learn-coding-through (SoT)

- Models: `backend/app/models/models.py` (`ScrapedJob` … `QuizPackQuestion`)
- API: `backend/app/api/jobs.py`
- Store / scrape / links: `backend/app/services/job_store.py`, `job_scraper.py`, `job_refresh.py`, `job_link_checker.py`
- Enrichment: `job_enrichment_import.py`, `job_enrichment_read.py`
- Taxonomy / quiz bank: `backend/app/data/job_role_seed.py`, `job_family_quiz_bank.py`
- Admin UI: `JobSpyOpsView.tsx`, `JobEnrichmentView.tsx`
- Student UI: `JobSpyPage.tsx`
- Docs: `docs/jobs/*`

### codequest-jobs-ops (producer)

- Pipeline: `codequest_jobs/run_jobs_pipeline.py`
- Enrich / quiz / taxonomy / links: `enrichment.py`, `quiz_packs.py`, `quiz_generators.py`, `role_taxonomy.py`, `link_checker.py`, `db.py`
- Scrape: `naukri_jobs_scraper/run_all_sources.py`, `naukri_api.py`, `jobspy_client.py`, `normalize.py`, `codequest_sync.py`
- Contract (current, to rewrite): `codequest_jobs/sync_contract.md`

---

## 11. Summary verdict

learn-coding-through already owns the student Job Board, JobSpy Ops, enrichment CSV import UI, taxonomy migrations, and approval **fields**.  
codequest-jobs-ops is a capable ops producer (multi-source scrape → link check → rules enrich → quiz packs) but today behaves as a **second writer** against the same production tables, with duplicated rules engines, no approval gate for generated quizzes, and no versioned manifest handshake.

Phase 31A must reclassify jobs-ops as an **offline/CI producer** and learn-coding-through as the **only** publisher to production and students — preserving scrape/enrichment separation and requiring versioned, approved quiz packs before publication.
