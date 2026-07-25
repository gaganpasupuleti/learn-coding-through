#!/usr/bin/env python3
"""
Full jobs maintenance:
  1) HEAD-check all active/unknown links
  2) Delete expired / link_failed / unknown (+ orphan enrichments)
  3) Dedupe scraped_jobs by (title, company, source) keeping newest
  4) Re-run rules-v1 role-family enrichment on remaining active jobs

Usage (from backend/):
  python scripts/run_jobs_full_maintenance.py
  python scripts/run_jobs_full_maintenance.py --limit 100
  python scripts/run_jobs_full_maintenance.py --skip-enrich
"""

from __future__ import annotations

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
from app.services.job_link_checker import cleanup_job_links

logger = logging.getLogger("run_jobs_full_maintenance")

NON_ACTIVE = ("expired", "link_failed", "unknown")


def purge_dead(db) -> dict[str, int]:
    doomed = [
        jid
        for (jid,) in db.execute(
            text(
                """
                SELECT job_id FROM scraped_jobs
                WHERE link_status = ANY(:statuses) AND job_id IS NOT NULL
                """
            ),
            {"statuses": list(NON_ACTIVE)},
        ).all()
        if jid
    ]
    deleted_enrich = 0
    if doomed:
        deleted_enrich = db.execute(
            text("DELETE FROM job_enrichments WHERE job_id = ANY(:ids)"),
            {"ids": doomed},
        ).rowcount or 0
    deleted_jobs = db.execute(
        text("DELETE FROM scraped_jobs WHERE link_status = ANY(:statuses)"),
        {"statuses": list(NON_ACTIVE)},
    ).rowcount or 0
    db.commit()
    return {"deletedJobs": deleted_jobs, "deletedEnrichments": deleted_enrich}


def dedupe_title_company_source(db) -> dict[str, int]:
    """Keep newest row per (title, company, source); drop extras + their enrichments."""
    doomed = [
        jid
        for (jid,) in db.execute(
            text(
                """
                SELECT job_id FROM (
                  SELECT job_id,
                         row_number() OVER (
                           PARTITION BY lower(trim(title)),
                                        lower(trim(coalesce(company, ''))),
                                        source
                           ORDER BY created_at DESC NULLS LAST, id DESC
                         ) AS rn
                  FROM scraped_jobs
                  WHERE job_id IS NOT NULL
                ) ranked
                WHERE rn > 1
                """
            )
        ).all()
        if jid
    ]
    deleted_enrich = 0
    if doomed:
        deleted_enrich = db.execute(
            text("DELETE FROM job_enrichments WHERE job_id = ANY(:ids)"),
            {"ids": doomed},
        ).rowcount or 0
    deleted_jobs = db.execute(
        text(
            """
            DELETE FROM scraped_jobs
            WHERE id IN (
              SELECT id FROM (
                SELECT id,
                       row_number() OVER (
                         PARTITION BY lower(trim(title)),
                                      lower(trim(coalesce(company, ''))),
                                      source
                         ORDER BY created_at DESC NULLS LAST, id DESC
                       ) AS rn
                FROM scraped_jobs
              ) ranked
              WHERE rn > 1
            )
            """
        )
    ).rowcount or 0
    db.commit()
    return {"deletedJobs": deleted_jobs, "deletedEnrichments": deleted_enrich, "doomedJobIds": len(doomed)}


def status_counts(db) -> dict[str, int]:
    rows = db.execute(text("SELECT link_status, COUNT(*) FROM scraped_jobs GROUP BY 1")).all()
    out = {s: c for s, c in rows}
    out["total"] = sum(out.values())
    return out


def run_enrichment(db) -> None:
    from app.services.job_enrichment_import import commit_job_enrichment_import
    from run_job_skill_enrichment import classify_job, fetch_all_active_jobs, rows_to_csv_bytes

    jobs = fetch_all_active_jobs(db)
    rows = [classify_job(j) for j in jobs if j.job_id]
    rows = [r for r in rows if r.get("job_id")]
    logger.info("enrich classified=%s", len(rows))
    if not rows:
        return
    raw = rows_to_csv_bytes(rows)
    result = commit_job_enrichment_import(db, raw)
    logger.info(
        "enrich inserted=%s updated=%s skipped=%s",
        result.inserted_count,
        result.updated_count,
        result.skipped_count,
    )


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser(description="Full jobs link cleanup + dedupe + enrichment")
    parser.add_argument("--limit", type=int, default=100, help="Jobs per link-check batch")
    parser.add_argument("--skip-link-check", action="store_true")
    parser.add_argument("--skip-dedupe", action="store_true")
    parser.add_argument("--skip-enrich", action="store_true")
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    started = time.perf_counter()
    db = SessionLocal()
    try:
        before = status_counts(db)
        logger.info("before %s", before)

        if not args.skip_link_check:
            # One pass only: skip rows already checked during this run.
            pass_started = datetime.utcnow()
            checked = 0
            idle_rounds = 0
            while True:
                try:
                    summary = cleanup_job_links(
                        db,
                        limit=max(1, args.limit),
                        checked_before=pass_started,
                    )
                except Exception:
                    logger.exception("link batch failed; reconnecting")
                    db.rollback()
                    db.close()
                    db = SessionLocal()
                    idle_rounds += 1
                    if idle_rounds >= 3:
                        raise
                    continue
                idle_rounds = 0
                batch_n = int(summary.get("checkedCount") or 0)
                checked += batch_n
                logger.info(
                    "batch checked=%s active=%s expired=%s failed=%s unknown=%s",
                    batch_n,
                    summary.get("totalActive"),
                    summary.get("totalExpired"),
                    summary.get("totalLinkFailed"),
                    summary.get("totalUnknown"),
                )
                if batch_n < args.limit:
                    break
            logger.info("link check total_checked=%s", checked)

        purged = purge_dead(db)
        logger.info("purge %s", purged)

        if not args.skip_dedupe:
            deduped = dedupe_title_company_source(db)
            logger.info("dedupe %s", deduped)

        after_clean = status_counts(db)
        logger.info("after_clean %s", after_clean)

        if not args.skip_enrich:
            run_enrichment(db)

        unenriched = db.execute(
            text(
                """
                SELECT COUNT(*) FROM scraped_jobs s
                LEFT JOIN job_enrichments e ON e.job_id = s.job_id
                WHERE s.job_id IS NOT NULL AND e.job_id IS NULL
                """
            )
        ).scalar()
        roles = db.execute(
            text(
                """
                SELECT e.actual_role_name, COUNT(*)
                FROM job_enrichments e
                JOIN scraped_jobs s ON s.job_id = e.job_id
                WHERE s.link_status = 'active'
                GROUP BY 1 ORDER BY 2 DESC LIMIT 12
                """
            )
        ).all()
        logger.info("unenriched=%s top_roles=%s", unenriched, roles)
        logger.info("done in %.1fs", time.perf_counter() - started)
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
