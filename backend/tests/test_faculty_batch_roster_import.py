"""Service checks for faculty batch/roster preview-commit (Phase 31b Agent D)."""

from __future__ import annotations

import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base
from app.core.security import get_password_hash
from app.models.models import (
    BatchEnrollment,
    BatchMode,
    EnrollmentRole,
    LearningBatch,
    StudentTag,
    StudentTagLink,
    User,
    UserRole,
)
from app.services.faculty_batch_import import (
    batch_delete_impact,
    commit_batch_import,
    ensure_batch_code,
    preview_batch_import,
)
from app.services.faculty_import_common import parse_tabular_file
from app.services.faculty_student_import import commit_student_import, preview_student_import


class FacultyBatchRosterImportTests(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        db_path = Path(self._tmpdir.name) / "roster.db"
        self.engine = create_engine(f"sqlite:///{db_path.as_posix()}", future=True)
        Base.metadata.create_all(bind=self.engine)
        self.Session = sessionmaker(bind=self.engine, autoflush=False, autocommit=False)
        self.db = self.Session()
        self.admin = User(
            email="admin@example.com",
            full_name="Admin",
            password_hash=get_password_hash("AdminPass123!"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        self.super_admin = User(
            email="super@example.com",
            full_name="Super Admin",
            password_hash=get_password_hash("SuperPass123!"),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
        )
        self.db.add_all([self.admin, self.super_admin])
        self.db.commit()
        self.db.refresh(self.admin)
        self.db.refresh(self.super_admin)

    def tearDown(self) -> None:
        self.db.close()
        self.engine.dispose()
        self._tmpdir.cleanup()

    def test_password_column_rejects_whole_file(self) -> None:
        raw = b"email,full_name,batch_code,password\na@b.com,A,cq-1,secret\n"
        with self.assertRaises(ValueError) as ctx:
            parse_tabular_file(raw, "students.csv")
        self.assertIn("Password", str(ctx.exception))

    def test_batch_preview_no_domain_write_then_commit(self) -> None:
        csv = (
            "action,batch_code,batch_name,track,days,time_ist,mode,start_date,seats_total\n"
            f"CREATE,cq-spring-26,Spring 26,Full Stack,Mon-Wed,7pm,online,{date.today().isoformat()},30\n"
        ).encode("utf-8")
        preview = preview_batch_import(
            self.db,
            raw=csv,
            filename="batches.csv",
            uploaded_by_user_id=self.admin.id,
        )
        self.assertEqual(preview.forecast.insert, 1)
        self.assertEqual(self.db.query(LearningBatch).count(), 0)

        commit = commit_batch_import(
            self.db,
            raw=csv,
            filename="batches.csv",
            preview_token=preview.preview_token,
            uploaded_by=self.admin,
        )
        self.assertEqual(commit.inserted, 1)
        batch = self.db.query(LearningBatch).filter(LearningBatch.batch_code == "cq-spring-26").one()
        self.assertEqual(batch.name, "Spring 26")
        self.assertTrue(batch.is_active)

    def test_batch_archive_and_delete_gate(self) -> None:
        batch = LearningBatch(
            batch_code="cq-archive-me",
            name="Archive Me",
            track="FS",
            days="Mon",
            time_ist="1pm",
            mode=BatchMode.ONLINE,
            start_date=date.today(),
            seats_total=10,
            seats_filled=0,
            is_active=True,
        )
        self.db.add(batch)
        self.db.commit()
        self.db.refresh(batch)

        student = User(
            email="enrolled@example.com",
            full_name="Enrolled",
            password_hash=get_password_hash("x"),
            role=UserRole.STUDENT,
            password_setup_required=True,
        )
        self.db.add(student)
        self.db.flush()
        self.db.add(
            BatchEnrollment(
                batch_id=batch.id,
                user_id=student.id,
                enrollment_role=EnrollmentRole.STUDENT,
                status="active",
            )
        )
        self.db.commit()

        impact = batch_delete_impact(self.db, batch)
        self.assertFalse(impact.delete_allowed)
        self.assertIn("has_enrollments", impact.blocking_reasons)

        csv = (
            "action,batch_code,batch_name,track,days,time_ist,mode,start_date,seats_total\n"
            "ARCHIVE,cq-archive-me,,,,,,,\n"
            "DELETE,cq-archive-me,,,,,,,\n"
        ).encode("utf-8")
        preview = preview_batch_import(
            self.db,
            raw=csv,
            filename="batches.csv",
            uploaded_by_user_id=self.admin.id,
        )
        self.assertEqual(preview.forecast.archive, 1)
        self.assertEqual(preview.forecast.reject, 1)

        commit = commit_batch_import(
            self.db,
            raw=csv,
            filename="batches.csv",
            preview_token=preview.preview_token,
            uploaded_by=self.super_admin,
        )
        self.assertEqual(commit.archived, 1)
        self.assertEqual(commit.deleted, 0)
        self.db.refresh(batch)
        self.assertFalse(batch.is_active)

    def test_student_preview_commit_idempotent_and_tags(self) -> None:
        batch = LearningBatch(
            batch_code="cq-roster-1",
            name="Roster Batch",
            track="FS",
            days="Mon",
            time_ist="1pm",
            mode=BatchMode.ONLINE,
            start_date=date.today(),
            seats_total=20,
            seats_filled=0,
            is_active=True,
        )
        self.db.add(batch)
        self.db.commit()

        csv = (
            "action,email,full_name,batch_code,student_tags,send_invite\n"
            "CREATE,Alex@Example.com,Alex Student,cq-roster-1,priority|night,false\n"
        ).encode("utf-8")
        preview = preview_student_import(
            self.db,
            raw=csv,
            filename="students.csv",
            uploaded_by_user_id=self.admin.id,
        )
        self.assertEqual(preview.forecast.insert, 1)
        self.assertEqual(self.db.query(User).filter(User.email == "alex@example.com").count(), 0)
        self.assertEqual(self.db.query(BatchEnrollment).count(), 0)
        self.assertEqual(self.db.query(StudentTag).count(), 0)

        with self.assertRaises(PermissionError):
            commit_student_import(
                self.db,
                raw=csv,
                filename="students.csv",
                preview_token=preview.preview_token,
                uploaded_by=self.admin,
            )

        # Fresh preview for super_admin commit
        preview2 = preview_student_import(
            self.db,
            raw=csv,
            filename="students.csv",
            uploaded_by_user_id=self.super_admin.id,
        )
        commit = commit_student_import(
            self.db,
            raw=csv,
            filename="students.csv",
            preview_token=preview2.preview_token,
            uploaded_by=self.super_admin,
        )
        self.assertEqual(commit.inserted, 1)
        user = self.db.query(User).filter(User.email == "alex@example.com").one()
        self.assertTrue(user.password_setup_required)
        self.assertEqual(self.db.query(BatchEnrollment).count(), 1)
        self.assertEqual(self.db.query(StudentTag).count(), 2)
        self.assertEqual(self.db.query(StudentTagLink).filter(StudentTagLink.user_id == user.id).count(), 2)
        self.db.refresh(batch)
        self.assertEqual(batch.seats_filled, 1)

        preview3 = preview_student_import(
            self.db,
            raw=csv,
            filename="students.csv",
            uploaded_by_user_id=self.super_admin.id,
        )
        self.assertEqual(preview3.forecast.skip, 1)
        commit2 = commit_student_import(
            self.db,
            raw=csv,
            filename="students.csv",
            preview_token=preview3.preview_token,
            uploaded_by=self.super_admin,
        )
        self.assertEqual(commit2.skipped, 1)
        self.assertEqual(self.db.query(User).filter(User.email == "alex@example.com").count(), 1)
        self.assertEqual(self.db.query(BatchEnrollment).count(), 1)

    def test_ensure_batch_code_unique(self) -> None:
        code = ensure_batch_code(self.db, "My Batch", None)
        self.assertTrue(code)
        self.db.add(
            LearningBatch(
                batch_code=code,
                name="My Batch",
                track="FS",
                days="Mon",
                time_ist="1pm",
                mode=BatchMode.ONLINE,
                start_date=date.today(),
                seats_total=5,
                seats_filled=0,
            )
        )
        self.db.commit()
        code2 = ensure_batch_code(self.db, "My Batch", None)
        self.assertNotEqual(code, code2)


if __name__ == "__main__":
    unittest.main()
