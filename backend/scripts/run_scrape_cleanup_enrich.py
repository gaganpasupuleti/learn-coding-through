#!/usr/bin/env python3
"""
One-shot: scrape all India job families → link-check/purge dead → dedupe → rules-v1 tagging.

Usage (from backend/):
  python scripts/run_scrape_cleanup_enrich.py
  python scripts/run_scrape_cleanup_enrich.py --skip-scrape
  python scripts/run_scrape_cleanup_enrich.py --sources indeed,google,naukri --days 5
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
REPO = BACKEND.parent
sys.path.insert(0, str(BACKEND))
sys.path.insert(0, str(REPO / "scripts"))

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger("run_scrape_cleanup_enrich")

# Naukri lives in a separate scraper/import path — JobSpy only Indeed + LinkedIn.
DEFAULT_SOURCES = ["indeed", "linkedin"]


def scrape_families(*, sources: list[str], days: int) -> dict[str, int]:
    from app.core.database import SessionLocal
    from app.services.job_profiles import SCRAPE_PROFILES
    from app.services.job_refresh import run_profile_refresh

    hours_old = days * 24
    range_label = f"Range: last {days} day{'s' if days != 1 else ''}"
    totals = {"found": 0, "saved": 0, "dupes": 0, "failed": 0}
    db = SessionLocal()
    try:
        for key in SCRAPE_PROFILES:
            logger.info("--- scraping family=%s sources=%s ---", key, ",".join(sources))
            try:
                result = run_profile_refresh(
                    db,
                    profile_key=key,
                    sources=sources,
                    run_type="manual",
                    triggered_by="scrape_cleanup_enrich",
                    hours_old=hours_old,
                    range_label=range_label,
                )
                found = int(result.get("totalFound") or 0)
                saved = int(result.get("savedCount") or 0)
                dupes = int(result.get("skippedDuplicates") or 0)
                totals["found"] += found
                totals["saved"] += saved
                totals["dupes"] += dupes
                if result.get("status") == "failed":
                    totals["failed"] += 1
                logger.info(
                    "family=%s status=%s found=%s saved=%s dupes=%s",
                    key,
                    result.get("status"),
                    found,
                    saved,
                    dupes,
                )
                if result.get("errors"):
                    logger.warning("family=%s errors=%s", key, result["errors"][:3])
            except Exception as exc:  # noqa: BLE001
                totals["failed"] += 1
                logger.exception("family=%s FAILED: %s", key, exc)
                try:
                    db.rollback()
                except Exception:  # noqa: BLE001
                    pass
    finally:
        db.close()
    return totals


def main() -> int:
    parser = argparse.ArgumentParser(description="Scrape families, purge dead links, enrich tags")
    parser.add_argument(
        "--sources",
        default=",".join(DEFAULT_SOURCES),
        help="Comma-separated JobSpy sources",
    )
    parser.add_argument("--days", type=int, default=5, help="Scrape window in days (uses hours_old)")
    parser.add_argument("--skip-scrape", action="store_true")
    parser.add_argument("--skip-maintain", action="store_true")
    parser.add_argument(
        "--skip-quiz-packs",
        action="store_true",
        help="Skip generating/linking family quiz packs after tagging",
    )
    parser.add_argument(
        "--link-batch",
        type=int,
        default=100,
        help="Jobs per link-check batch (loops until all checked)",
    )
    args = parser.parse_args()

    sources = [s.strip().lower() for s in args.sources.split(",") if s.strip()]
    if not sources:
        logger.error("No sources provided")
        return 2
    if args.days < 1 or args.days > 14:
        logger.error("--days must be between 1 and 14")
        return 2

    if not args.skip_scrape:
        totals = scrape_families(sources=sources, days=args.days)
        logger.info("SCRAPE TOTALS %s", totals)
    else:
        logger.info("skip scrape")

    if not args.skip_maintain:
        # Reuse maintenance entrypoint (link check → purge → dedupe → enrich)
        from run_jobs_full_maintenance import main as maintain_main

        maintain_argv = [
            "run_jobs_full_maintenance.py",
            "--limit",
            str(max(1, args.link_batch)),
        ]
        old_argv = sys.argv
        try:
            sys.argv = maintain_argv
            code = maintain_main()
        finally:
            sys.argv = old_argv
        if code:
            return int(code)
    else:
        logger.info("skip maintain")

    if not args.skip_quiz_packs:
        from generate_job_family_quiz_packs import main as quiz_packs_main

        old_argv = sys.argv
        try:
            sys.argv = ["generate_job_family_quiz_packs.py"]
            code = quiz_packs_main()
        finally:
            sys.argv = old_argv
        if code:
            return int(code)
    else:
        logger.info("skip quiz packs")

    logger.info("PIPELINE COMPLETE")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
