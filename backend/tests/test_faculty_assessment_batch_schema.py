"""Schema proof for Phase 31b faculty assessment / batch migration."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _alembic_config(db_url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.set_main_option("sqlalchemy.url", db_url)
    return cfg


def _build_pre_migration_schema(engine) -> None:
    """Minimal tables that 20260727_25 alters/extends (SQLite-safe baseline)."""
    with engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY,
                    email VARCHAR(255) NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE learning_batches (
                    id INTEGER PRIMARY KEY,
                    name VARCHAR(180) NOT NULL,
                    track VARCHAR(180) NOT NULL,
                    days VARCHAR(80) NOT NULL,
                    time_ist VARCHAR(80) NOT NULL,
                    mode VARCHAR(20) NOT NULL,
                    mentor_user_id INTEGER,
                    start_date DATE NOT NULL,
                    seats_total INTEGER NOT NULL,
                    seats_filled INTEGER NOT NULL,
                    created_at DATETIME NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE batch_enrollments (
                    id INTEGER PRIMARY KEY,
                    batch_id INTEGER NOT NULL,
                    user_id INTEGER NOT NULL,
                    enrollment_role VARCHAR(20) NOT NULL,
                    attendance_pct INTEGER NOT NULL,
                    college_info VARCHAR(255),
                    year_or_grad VARCHAR(80),
                    project_title VARCHAR(255),
                    project_status VARCHAR(20) NOT NULL,
                    created_at DATETIME NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE quiz_catalog (
                    id INTEGER PRIMARY KEY,
                    slug VARCHAR(120) NOT NULL,
                    title VARCHAR(255) NOT NULL,
                    description TEXT NOT NULL,
                    difficulty VARCHAR(50) NOT NULL,
                    estimated_time VARCHAR(80) NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE quiz_catalog_questions (
                    id INTEGER PRIMARY KEY,
                    quiz_id INTEGER NOT NULL,
                    "order" INTEGER NOT NULL,
                    question_type VARCHAR(30) NOT NULL,
                    title VARCHAR(255) NOT NULL,
                    prompt TEXT NOT NULL,
                    options_json TEXT,
                    correct_index INTEGER,
                    answer TEXT,
                    acceptable_answers_json TEXT,
                    expected_output TEXT,
                    code_snippet TEXT,
                    language VARCHAR(50),
                    explanation TEXT NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE quiz_catalog_attempts (
                    id VARCHAR(36) PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    quiz_id INTEGER NOT NULL,
                    quiz_slug VARCHAR(120) NOT NULL,
                    score INTEGER,
                    passed BOOLEAN,
                    time_taken_seconds INTEGER,
                    question_order_json TEXT NOT NULL,
                    option_orders_json TEXT,
                    answers_json TEXT,
                    wrong_answers_json TEXT,
                    status VARCHAR(20) NOT NULL,
                    created_at DATETIME NOT NULL,
                    submitted_at DATETIME
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE alembic_version (
                    version_num VARCHAR(32) NOT NULL
                )
                """
            )
        )
        conn.execute(text("INSERT INTO alembic_version (version_num) VALUES ('20260712_24')"))

        conn.execute(
            text(
                """
                INSERT INTO users (id, email) VALUES (1, 'admin@example.com')
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO learning_batches (
                    id, name, track, days, time_ist, mode, start_date,
                    seats_total, seats_filled, created_at
                ) VALUES (
                    1, 'Spring Cohort A', 'fullstack', 'Mon-Wed', '18:00 IST',
                    'ONLINE', '2026-01-01', 30, 1, CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO batch_enrollments (
                    id, batch_id, user_id, enrollment_role, attendance_pct,
                    project_status, created_at
                ) VALUES (
                    1, 1, 1, 'STUDENT', 0, 'NOT_STARTED', CURRENT_TIMESTAMP
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO quiz_catalog (
                    id, slug, title, description, difficulty, estimated_time
                ) VALUES (
                    1, 'html-basics', 'HTML Basics', 'Intro', 'beginner', '15 min'
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO quiz_catalog_questions (
                    id, quiz_id, "order", question_type, title, prompt,
                    options_json, correct_index, explanation
                ) VALUES (
                    10, 1, 1, 'multiple-choice', 'Q1', 'What is HTML?',
                    '["a","b"]', 0, 'markup'
                )
                """
            )
        )


class FacultyAssessmentBatchSchemaTests(unittest.TestCase):
    def test_migration_upgrade_backfill_and_downgrade(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            db_path = Path(tmp) / "faculty_schema_proof.db"
            db_url = f"sqlite:///{db_path.as_posix()}"
            engine = create_engine(db_url)
            try:
                self._run_migration_proof(engine, db_url)
            finally:
                engine.dispose()

    def _run_migration_proof(self, engine, db_url: str) -> None:
        _build_pre_migration_schema(engine)

        before = inspect(engine)
        self.assertNotIn("batch_code", {c["name"] for c in before.get_columns("learning_batches")})
        self.assertNotIn("quiz_assignments", before.get_table_names())
        heads_before = "20260712_24"

        os.environ["DATABASE_URL"] = db_url
        cfg = _alembic_config(db_url)
        command.upgrade(cfg, "20260727_25")

        after = inspect(engine)
        batch_cols = {c["name"] for c in after.get_columns("learning_batches")}
        quiz_cols = {c["name"] for c in after.get_columns("quiz_catalog")}
        q_cols = {c["name"] for c in after.get_columns("quiz_catalog_questions")}
        attempt_cols = {c["name"] for c in after.get_columns("quiz_catalog_attempts")}
        enrollment_cols = {c["name"] for c in after.get_columns("batch_enrollments")}

        for required in ("batch_code", "end_date", "is_active", "cohort_name", "updated_at"):
            self.assertIn(required, batch_cols)
        for required in (
            "subject",
            "topic",
            "duration_minutes",
            "pass_percentage",
            "attempts_allowed",
            "shuffle_questions",
            "status",
            "archived_at",
            "created_at",
            "updated_at",
        ):
            self.assertIn(required, quiz_cols)
        for required in (
            "question_code",
            "marks",
            "topic",
            "difficulty",
            "is_active",
            "updated_at",
        ):
            self.assertIn(required, q_cols)
        self.assertIn("assignment_id", attempt_cols)
        self.assertIn("status", enrollment_cols)
        self.assertIn("source_import_job_id", enrollment_cols)

        tables = set(after.get_table_names())
        for required in (
            "quiz_assignments",
            "student_tags",
            "student_tag_links",
            "admin_import_jobs",
            "admin_import_rows",
        ):
            self.assertIn(required, tables)

        with engine.connect() as conn:
            batch_code = conn.execute(
                text("SELECT batch_code FROM learning_batches WHERE id = 1")
            ).scalar_one()
            self.assertTrue(batch_code)
            self.assertIn("1", batch_code)

            duration, status = conn.execute(
                text("SELECT duration_minutes, status FROM quiz_catalog WHERE id = 1")
            ).one()
            self.assertEqual(duration, 15)
            self.assertEqual(status, "published")

            qcode = conn.execute(
                text("SELECT question_code FROM quiz_catalog_questions WHERE id = 10")
            ).scalar_one()
            self.assertEqual(qcode, "q-1")

            opt, idx = conn.execute(
                text(
                    "SELECT options_json, correct_index FROM quiz_catalog_questions WHERE id = 10"
                )
            ).one()
            self.assertEqual(opt, '["a","b"]')
            self.assertEqual(idx, 0)

            version = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            self.assertEqual(version, "20260727_25")

            batch_count = conn.execute(
                text("SELECT COUNT(*) FROM learning_batches WHERE batch_code IS NOT NULL")
            ).scalar_one()
            quiz_pub = conn.execute(
                text("SELECT COUNT(*) FROM quiz_catalog WHERE status = 'published'")
            ).scalar_one()
            qcode_count = conn.execute(
                text("SELECT COUNT(*) FROM quiz_catalog_questions WHERE question_code IS NOT NULL")
            ).scalar_one()

        self.assertEqual(batch_count, 1)
        self.assertEqual(quiz_pub, 1)
        self.assertEqual(qcode_count, 1)

        command.downgrade(cfg, heads_before)
        rolled = inspect(engine)
        self.assertNotIn("quiz_assignments", rolled.get_table_names())
        self.assertNotIn("batch_code", {c["name"] for c in rolled.get_columns("learning_batches")})
        with engine.connect() as conn:
            version = conn.execute(text("SELECT version_num FROM alembic_version")).scalar_one()
            self.assertEqual(version, heads_before)
            slug = conn.execute(text("SELECT slug FROM quiz_catalog WHERE id = 1")).scalar_one()
            self.assertEqual(slug, "html-basics")

    def test_orm_models_expose_contract_fields(self) -> None:
        from app.models.models import (
            AdminImportJob,
            LearningBatch,
            QuizAssignment,
            QuizCatalog,
            QuizCatalogAttempt,
            QuizCatalogQuestion,
            StudentTag,
            StudentTagLink,
        )

        self.assertIn("batch_code", LearningBatch.__table__.c)
        self.assertIn("duration_minutes", QuizCatalog.__table__.c)
        self.assertIn("question_code", QuizCatalogQuestion.__table__.c)
        self.assertIn("options_json", QuizCatalogQuestion.__table__.c)
        self.assertIn("correct_index", QuizCatalogQuestion.__table__.c)
        self.assertIn("expected_output", QuizCatalogQuestion.__table__.c)
        self.assertIn("assignment_id", QuizCatalogAttempt.__table__.c)
        self.assertIn("assignment_code", QuizAssignment.__table__.c)
        self.assertIn("slug", StudentTag.__table__.c)
        self.assertIn("user_id", StudentTagLink.__table__.c)
        self.assertIn("preview_token", AdminImportJob.__table__.c)


if __name__ == "__main__":
    unittest.main()
