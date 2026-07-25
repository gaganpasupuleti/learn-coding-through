#!/usr/bin/env python3
"""
Generate quiz packs for job families present in job_enrichments, then link them.

Usage (from backend/):
  python scripts/generate_job_family_quiz_packs.py
  python scripts/generate_job_family_quiz_packs.py --dry-run
  python scripts/generate_job_family_quiz_packs.py --skip-other
"""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

from sqlalchemy import func, text

from app.core.database import SessionLocal
from app.data.job_family_quiz_bank import questions_for_role
from app.models.models import JobEnrichment, JobRole, JobRoleLevel, QuizPack, QuizPackQuestion, ScrapedJob

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger("generate_job_family_quiz_packs")


def _pack_id(role_id: str, role_level_id: str, week: int = 1) -> str:
    # ROLE_JAVA_BACKEND + ROLE_JAVA_BACKEND_FRESHER → QP_JAVA_BACKEND_FRESHER_W01
    level_suffix = role_level_id.replace(role_id + "_", "") if role_level_id.startswith(role_id) else role_level_id
    family = role_id.replace("ROLE_", "")
    return f"QP_{family}_{level_suffix}_W{week:02d}"


def _title(role_name: str, experience_level: str, week: int) -> str:
    level = (experience_level or "fresher").replace("_", " ").title()
    return f"{role_name} — {level} prep (Week {week})"


def ensure_pack(
    db,
    *,
    role_id: str,
    role_level_id: str,
    role_name: str,
    experience_level: str,
    week: int = 1,
    replace_questions: bool = True,
) -> QuizPack:
    pack_id = _pack_id(role_id, role_level_id, week)
    questions = questions_for_role(role_id, role_name)
    pack = db.get(QuizPack, pack_id)
    now = datetime.utcnow()
    if pack is None:
        pack = QuizPack(
            quiz_pack_id=pack_id,
            role_id=role_id,
            role_level_id=role_level_id,
            week_number=week,
            title=_title(role_name, experience_level, week),
            difficulty="easy",
            question_count=len(questions),
            linked_jobs_count=0,
            active=True,
            created_at=now,
            updated_at=now,
        )
        db.add(pack)
        db.flush()
        logger.info("created pack %s (%s questions)", pack_id, len(questions))
    else:
        pack.title = _title(role_name, experience_level, week)
        pack.updated_at = now
        pack.active = True
        if replace_questions:
            db.query(QuizPackQuestion).filter(QuizPackQuestion.quiz_pack_id == pack_id).delete()
            logger.info("refreshing questions for %s", pack_id)

    if replace_questions or not pack.questions:
        for q in questions:
            db.add(
                QuizPackQuestion(
                    quiz_pack_id=pack_id,
                    question_type=q["question_type"],
                    skill_tag=q["skill_tag"],
                    difficulty=q["difficulty"],
                    question=q["question"],
                    option_a=q.get("option_a"),
                    option_b=q.get("option_b"),
                    option_c=q.get("option_c"),
                    option_d=q.get("option_d"),
                    correct_option=q.get("correct_option"),
                    explanation=q["explanation"],
                    workbench_type=q.get("workbench_type"),
                    starter_code_or_query=q.get("starter_code_or_query"),
                    expected_output=q.get("expected_output"),
                    active=True,
                    created_at=now,
                    updated_at=now,
                )
            )
        pack.question_count = len(questions)
    return pack


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate + link job-family quiz packs")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--skip-other", action="store_true", default=True)
    parser.add_argument("--include-other", action="store_true", help="Also generate for ROLE_OTHER_REVIEW")
    parser.add_argument("--week", type=int, default=1)
    args = parser.parse_args()
    skip_other = not args.include_other

    db = SessionLocal()
    try:
        # Distinct role/level pairs among active enriched jobs
        rows = (
            db.query(
                JobEnrichment.actual_role_id,
                JobEnrichment.role_level_id,
                JobRole.role_name,
                JobRoleLevel.experience_level,
                func.count(JobEnrichment.job_id),
            )
            .join(ScrapedJob, ScrapedJob.job_id == JobEnrichment.job_id)
            .join(JobRole, JobRole.role_id == JobEnrichment.actual_role_id)
            .join(JobRoleLevel, JobRoleLevel.role_level_id == JobEnrichment.role_level_id)
            .filter(ScrapedJob.link_status == "active")
            .group_by(
                JobEnrichment.actual_role_id,
                JobEnrichment.role_level_id,
                JobRole.role_name,
                JobRoleLevel.experience_level,
            )
            .order_by(func.count(JobEnrichment.job_id).desc())
            .all()
        )

        if not rows:
            logger.warning("No enriched active jobs found — nothing to do")
            return 0

        created_or_updated = 0
        linked = 0
        for role_id, role_level_id, role_name, experience_level, job_count in rows:
            if skip_other and role_id == "ROLE_OTHER_REVIEW":
                logger.info("skip %s (%s jobs)", role_id, job_count)
                continue
            pack_id = _pack_id(str(role_id), str(role_level_id), args.week)
            logger.info(
                "family=%s level=%s jobs=%s pack=%s",
                role_id,
                role_level_id,
                job_count,
                pack_id,
            )
            if args.dry_run:
                continue
            pack = ensure_pack(
                db,
                role_id=str(role_id),
                role_level_id=str(role_level_id),
                role_name=str(role_name),
                experience_level=str(experience_level or "fresher"),
                week=args.week,
                replace_questions=True,
            )
            created_or_updated += 1
            result = db.execute(
                text(
                    """
                    UPDATE job_enrichments e
                    SET quiz_pack_id = :pack_id, updated_at = :now
                    FROM scraped_jobs s
                    WHERE e.job_id = s.job_id
                      AND s.link_status = 'active'
                      AND e.actual_role_id = :role_id
                      AND e.role_level_id = :role_level_id
                    """
                ),
                {
                    "pack_id": pack.quiz_pack_id,
                    "now": datetime.utcnow(),
                    "role_id": role_id,
                    "role_level_id": role_level_id,
                },
            )
            n = result.rowcount or 0
            linked += n
            pack.linked_jobs_count = n
            pack.updated_at = datetime.utcnow()

        if not args.dry_run:
            db.commit()

        packs = db.query(func.count(QuizPack.quiz_pack_id)).scalar()
        linked_jobs = db.execute(
            text("SELECT COUNT(*) FROM job_enrichments WHERE quiz_pack_id IS NOT NULL")
        ).scalar()
        logger.info(
            "QUIZ_PACKS_DONE packs_touched=%s link_updates=%s total_packs=%s enrichments_with_pack=%s",
            created_or_updated,
            linked,
            packs,
            linked_jobs,
        )
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
