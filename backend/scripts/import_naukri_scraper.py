#!/usr/bin/env python3
"""
Import from naukri_scraper staging table → scraped_jobs + job enrichment.

1. Dedupe naukri_scraper by job_url (keep newest scraped_at)
2. Skip rows already in scraped_jobs (by naukri URL hash id)
3. HEAD-check apply URLs; only import live links
4. Save to scraped_jobs, run rules-v1 family/skill enrichment, commit overlays
5. Backfill role_family columns on naukri_scraper for imported rows

Usage (from backend/):
  python scripts/import_naukri_scraper.py --dry-run
  python scripts/import_naukri_scraper.py
  python scripts/import_naukri_scraper.py --limit 20
"""

from __future__ import annotations

import hashlib
import logging
import sys
import time
from datetime import datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(REPO / "scripts"))

from sqlalchemy import text

from app.core.database import SessionLocal
from app.data.job_role_seed import JOB_ROLES
from app.models.models import ScrapedJob
from app.services.job_enrichment_import import commit_job_enrichment_import
from app.services.job_link_checker import LINK_STATUS_ACTIVE, check_url
from app.services.job_store import create_scrape_run, save_scraped_jobs, update_scrape_run
from run_job_skill_enrichment import classify_job, rows_to_csv_bytes

logger = logging.getLogger("import_naukri_scraper")

ROLE_FAMILY_BY_ID = {r["role_id"]: r["role_family"] for r in JOB_ROLES}


def _scraped_id(url: str) -> str:
    return hashlib.sha256(f"naukri:{url.strip()}".encode()).hexdigest()[:32]


def _infer_ingest_profile(row: dict) -> str:
    """Map staging fields → scrape family key used by the jobs board."""
    blob = " ".join(
        str(row.get(k) or "")
        for k in ("title", "experience", "search_keyword", "description", "skills")
    ).lower()
    if any(t in blob for t in ("intern", "internship")):
        return "internship_india"
    if any(
        t in blob
        for t in (
            "gen ai",
            "generative ai",
            "llm",
            "prompt engineer",
            "agentic",
            "machine learning",
            "data science",
        )
    ):
        return "ai_india"
    if any(
        t in blob
        for t in (
            "salesforce",
            "power apps",
            "power platform",
            "dynamics 365",
            "cyber security",
            "soc analyst",
            "information security",
        )
    ):
        return "platform_crm_india"
    if any(
        t in blob
        for t in (
            "1 year",
            "2 year",
            "3 year",
            "1-2",
            "2-3",
            "3-5",
            "experienced",
            "years of experience",
        )
    ) and "fresher" not in blob and "0 year" not in blob and "0-1" not in blob:
        return "experienced_manual_india"
    if any(t in blob for t in ("entry level", "junior ", "associate software")):
        return "entry_level_india"
    return "fresher_india"


def dedupe_naukri_scraper(db) -> int:
    """Delete duplicate staging rows by job_url; keep newest scraped_at (then highest id)."""
    result = db.execute(
        text(
            """
            DELETE FROM naukri_scraper a
            USING naukri_scraper b
            WHERE a.job_url IS NOT NULL AND b.job_url IS NOT NULL
              AND trim(a.job_url) = trim(b.job_url)
              AND (
                a.scraped_at < b.scraped_at
                OR (a.scraped_at IS NOT DISTINCT FROM b.scraped_at AND a.id < b.id)
              )
            """
        )
    )
    db.commit()
    return result.rowcount or 0


def normalize_row(row: dict) -> dict | None:
    url = str(row.get("job_url") or "").strip()
    if not url.startswith("http"):
        return None
    skills = str(row.get("skills") or "").strip()
    desc = str(row.get("description") or "").strip()
    if skills and desc:
        desc = f"Skills: {skills}\n\n{desc}"
    elif skills:
        desc = f"Skills: {skills}"
    experience = str(row.get("experience") or "").strip()
    return {
        "id": _scraped_id(url),
        "source": "naukri",
        "title": str(row.get("title") or "Untitled role").strip(),
        "company": row.get("company"),
        "location": row.get("location"),
        "jobType": experience or row.get("search_keyword"),
        "datePosted": None,
        "salaryMin": None,
        "salaryMax": None,
        "currency": "INR",
        "description": desc or None,
        "jobUrl": url,
        "applyUrl": url,
        "createdAt": row.get("scraped_at") or datetime.utcnow(),
        "ingestProfile": _infer_ingest_profile(row),
    }


def _title_company_key(title: str, company: object) -> str:
    return f"{title.strip().lower()}|{str(company or '').strip().lower()}"


def existing_title_company_keys(db) -> set[str]:
    """Cross-source duplicate keys already in the portal board."""
    rows = db.execute(
        text(
            """
            SELECT lower(trim(title)), lower(trim(coalesce(company, '')))
            FROM scraped_jobs
            WHERE title IS NOT NULL
            """
        )
    ).all()
    return {f"{t}|{c}" for t, c in rows if t}


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Import naukri_scraper → scraped_jobs + enrichment")
    parser.add_argument("--dry-run", action="store_true", help="Analyze only; no writes")
    parser.add_argument("--skip-link-check", action="store_true", help="Import without URL HEAD check")
    parser.add_argument("--limit", type=int, default=0, help="Max new rows to process (0 = all)")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    started = time.perf_counter()
    db = SessionLocal()
    try:
        removed = dedupe_naukri_scraper(db)
        logger.info("naukri_scraper dedupe removed=%s rows", removed)

        staging = db.execute(
            text("SELECT * FROM naukri_scraper ORDER BY scraped_at DESC NULLS LAST, id DESC")
        ).mappings().all()
        existing_ids = {
            row_id for (row_id,) in db.query(ScrapedJob.id).filter(ScrapedJob.source == "naukri").all()
        }
        cross_keys = existing_title_company_keys(db)

        candidates: list[dict] = []
        seen_urls: set[str] = set()
        already_have = 0
        cross_dupes = 0
        for row in staging:
            job = normalize_row(dict(row))
            if not job:
                continue
            url = job["jobUrl"]
            if url in seen_urls:
                continue
            seen_urls.add(url)
            if job["id"] in existing_ids:
                already_have += 1
                continue
            key = _title_company_key(job["title"], job.get("company"))
            if key in cross_keys:
                cross_dupes += 1
                continue
            cross_keys.add(key)
            candidates.append(job)

        if args.limit > 0:
            candidates = candidates[: args.limit]

        logger.info(
            "staging=%s unique_urls=%s already_in_scraped_jobs=%s cross_source_dupes=%s new_candidates=%s",
            len(staging),
            len(seen_urls),
            already_have,
            cross_dupes,
            len(candidates),
        )

        to_import: list[dict] = []
        dead_links = 0
        for i, job in enumerate(candidates, 1):
            if args.skip_link_check:
                to_import.append(job)
                continue
            status = check_url(job["jobUrl"])
            if status != LINK_STATUS_ACTIVE:
                dead_links += 1
                if i % 25 == 0 or i == len(candidates):
                    logger.info("link check progress %s/%s live=%s dead=%s", i, len(candidates), len(to_import), dead_links)
                continue
            to_import.append(job)
            if i % 25 == 0 or i == len(candidates):
                logger.info("link check progress %s/%s live=%s dead=%s", i, len(candidates), len(to_import), dead_links)

        logger.info("link check done: live=%s dead_or_failed=%s", len(to_import), dead_links)

        if args.dry_run:
            logger.info("dry-run — no import")
            return 0

        if not to_import:
            logger.info("nothing to import")
            return 0

        # Group by inferred family so scrape_run + ingest_profile stay coherent.
        by_profile: dict[str, list[dict]] = {}
        for job in to_import:
            by_profile.setdefault(str(job.get("ingestProfile") or "fresher_india"), []).append(job)

        saved = skipped = 0
        for profile_key, batch in by_profile.items():
            run = create_scrape_run(
                db,
                search_term="naukri_scraper import",
                location="India",
                sources=["naukri"],
                results_wanted=len(batch),
                hours_old=168,
                triggered_by="import_naukri_scraper",
                run_type="manual",
                profile=profile_key,
            )
            s, d = save_scraped_jobs(db, batch, profile_key=profile_key)
            saved += s
            skipped += d
            duration_ms = int((time.perf_counter() - started) * 1000)
            update_scrape_run(
                db,
                run,
                total_found=len(batch),
                saved_count=s,
                skipped_duplicates=d,
                errors=[],
                finished_at=datetime.utcnow(),
                duration_ms=duration_ms,
                source_breakdown={"naukri": s},
            )
            logger.info(
                "profile=%s saved=%s skipped_dupes=%s",
                profile_key,
                s,
                d,
            )
        logger.info("scraped_jobs saved=%s skipped_dupes=%s", saved, skipped)

        imported_ids = [j["id"] for j in to_import]
        saved_rows = db.query(ScrapedJob).filter(ScrapedJob.id.in_(imported_ids)).all()
        enrich_rows = [classify_job(row) for row in saved_rows if row.job_id]
        enrich_rows = [r for r in enrich_rows if r.get("job_id")]

        inserted = updated = 0
        if enrich_rows:
            raw = rows_to_csv_bytes(enrich_rows)
            result = commit_job_enrichment_import(db, raw)
            inserted = result.inserted_count
            updated = result.updated_count
            logger.info("enrichment inserted=%s updated=%s skipped=%s", inserted, updated, result.skipped_count)

        enrich_by_job_id = {r["job_id"]: r for r in enrich_rows}
        for row in saved_rows:
            if not row.job_id:
                continue
            er = enrich_by_job_id.get(row.job_id)
            if not er:
                continue
            db.execute(
                text(
                    """
                    UPDATE naukri_scraper
                    SET role_family = :role_family, role_family_name = :role_family_name
                    WHERE trim(job_url) = :job_url
                    """
                ),
                {
                    "role_family": ROLE_FAMILY_BY_ID.get(er["actual_role_id"]),
                    "role_family_name": er["actual_role_name"],
                    "job_url": row.job_url.strip(),
                },
            )
        db.commit()

        duration_ms = int((time.perf_counter() - started) * 1000)
        total_naukri = db.query(ScrapedJob).filter(ScrapedJob.source == "naukri").count()
        logger.info(
            "complete saved=%s enriched=%s already_have=%s cross_dupes=%s dead_skipped=%s "
            "total_naukri_in_portal=%s duration_ms=%s",
            saved,
            inserted + updated,
            already_have,
            cross_dupes,
            dead_links,
            total_naukri,
            duration_ms,
        )
        logger.info("NAUKRI_IMPORT_COMPLETE")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
