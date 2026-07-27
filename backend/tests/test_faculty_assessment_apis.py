"""Faculty assessment admin API tests (Agent C)."""

from __future__ import annotations

import io
import sys
import unittest
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.database import Base, SessionLocal, engine
from app.core.security import create_access_token, get_password_hash
from app.main import app
from app.models.models import (
    AdminImportJob,
    AdminImportRow,
    BatchEnrollment,
    BatchMode,
    LearningBatch,
    QuizAssignment,
    QuizCatalog,
    QuizCatalogAttempt,
    QuizCatalogQuestion,
    User,
    UserRole,
)


class FacultyAssessmentApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        Base.metadata.create_all(bind=engine)
        cls.client = TestClient(app)

    def setUp(self) -> None:
        self.db = SessionLocal()
        self._cleanup()
        self.admin = User(
            email="faculty-assess-admin@example.com",
            full_name="Faculty Admin",
            password_hash=get_password_hash("AdminPass@123"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        self.super_admin = User(
            email="faculty-assess-super@example.com",
            full_name="Faculty Super",
            password_hash=get_password_hash("SuperPass@123"),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
        )
        self.student = User(
            email="faculty-assess-student@example.com",
            full_name="Faculty Student",
            password_hash=get_password_hash("StudentPass@123"),
            role=UserRole.STUDENT,
            is_active=True,
        )
        self.db.add_all([self.admin, self.super_admin, self.student])
        self.db.flush()
        self.batch = LearningBatch(
            batch_code="cohort-a",
            name="Cohort A",
            track="fullstack",
            days="Mon-Wed",
            time_ist="18:00",
            mode=BatchMode.ONLINE,
            start_date=date(2026, 1, 1),
            seats_total=30,
            seats_filled=1,
            is_active=True,
        )
        self.db.add(self.batch)
        self.db.flush()
        self.db.add(
            BatchEnrollment(
                batch_id=self.batch.id,
                user_id=self.student.id,
                status="active",
            )
        )
        self.db.commit()
        self.admin_headers = {"Authorization": f"Bearer {create_access_token(str(self.admin.id))}"}
        self.super_headers = {"Authorization": f"Bearer {create_access_token(str(self.super_admin.id))}"}
        self.student_headers = {"Authorization": f"Bearer {create_access_token(str(self.student.id))}"}

    def tearDown(self) -> None:
        self._cleanup()
        self.db.close()

    def _cleanup(self) -> None:
        self.db.query(QuizCatalogAttempt).delete()
        self.db.query(QuizAssignment).delete()
        self.db.query(QuizCatalogQuestion).delete()
        self.db.query(QuizCatalog).delete()
        self.db.query(BatchEnrollment).delete()
        self.db.query(LearningBatch).delete()
        self.db.query(AdminImportRow).delete()
        self.db.query(AdminImportJob).delete()
        self.db.query(User).filter(
            User.email.like("faculty-assess-%@example.com")
        ).delete(synchronize_session=False)
        self.db.commit()

    def test_quiz_crud_archive_restore_and_delete_impact(self) -> None:
        create = self.client.post(
            "/api/v1/admin/assessments/quizzes",
            headers=self.admin_headers,
            json={
                "quiz_code": "html-basics",
                "title": "HTML Basics",
                "description": "Intro quiz",
                "difficulty": "beginner",
                "duration_minutes": 15,
                "subject": "Web",
                "topic": "HTML",
            },
        )
        self.assertEqual(create.status_code, 200, create.text)
        body = create.json()
        self.assertEqual(body["quiz_code"], "html-basics")
        self.assertEqual(body["status"], "draft")
        self.assertEqual(body["duration_minutes"], 15)

        listed = self.client.get("/api/v1/admin/assessments/quizzes", headers=self.admin_headers)
        self.assertEqual(listed.status_code, 200)
        self.assertTrue(any(item["quiz_code"] == "html-basics" for item in listed.json()))

        q = self.client.post(
            "/api/v1/admin/assessments/quizzes/html-basics/questions",
            headers=self.admin_headers,
            json={
                "question_code": "q-intro-1",
                "question_order": 1,
                "question_type": "multiple-choice",
                "question_title": "Tag",
                "question_text": "Which tag is a paragraph?",
                "explanation": "p means paragraph",
                "option_a": "<div>",
                "option_b": "<p>",
                "option_c": "<span>",
                "correct_option": "B",
                "marks": 2,
            },
        )
        self.assertEqual(q.status_code, 200, q.text)
        self.assertEqual(q.json()["correct_index"], 1)
        question_id = q.json()["id"]

        impact = self.client.get(
            "/api/v1/admin/assessments/quizzes/html-basics/delete-impact",
            headers=self.admin_headers,
        )
        self.assertEqual(impact.status_code, 200)
        self.assertTrue(impact.json()["delete_allowed"])
        self.assertEqual(impact.json()["question_count"], 1)

        archived = self.client.post(
            "/api/v1/admin/assessments/quizzes/html-basics/archive",
            headers=self.admin_headers,
        )
        self.assertEqual(archived.status_code, 200)
        self.assertEqual(archived.json()["status"], "archived")

        restored = self.client.post(
            "/api/v1/admin/assessments/quizzes/html-basics/restore",
            headers=self.admin_headers,
        )
        self.assertEqual(restored.status_code, 200)
        self.assertEqual(restored.json()["status"], "draft")

        dup = self.client.post(
            "/api/v1/admin/assessments/quizzes/html-basics/duplicate",
            headers=self.admin_headers,
            json={"new_quiz_code": "html-basics-copy"},
        )
        self.assertEqual(dup.status_code, 200, dup.text)
        self.assertEqual(dup.json()["quiz_code"], "html-basics-copy")
        self.assertEqual(len(dup.json()["questions"]), 1)

        deleted = self.client.delete(
            "/api/v1/admin/assessments/quizzes/html-basics-copy",
            headers=self.admin_headers,
        )
        self.assertEqual(deleted.status_code, 200)

        # Soft-delete path when attempts exist
        quiz = self.db.query(QuizCatalog).filter_by(slug="html-basics").one()
        self.db.add(
            QuizCatalogAttempt(
                id="attempt-block-1",
                user_id=self.student.id,
                quiz_id=quiz.id,
                quiz_slug=quiz.slug,
                question_order_json="[]",
                status="submitted",
            )
        )
        self.db.commit()
        blocked = self.client.delete(
            "/api/v1/admin/assessments/quizzes/html-basics",
            headers=self.admin_headers,
        )
        self.assertEqual(blocked.status_code, 409)

        soft = self.client.delete(
            f"/api/v1/admin/assessments/questions/{question_id}",
            headers=self.admin_headers,
        )
        self.assertEqual(soft.status_code, 200)
        self.assertTrue(soft.json()["soft_deleted"])

    def test_assignment_publish_close_and_student_assigned(self) -> None:
        self.client.post(
            "/api/v1/admin/assessments/quizzes",
            headers=self.admin_headers,
            json={
                "quiz_code": "css-basics",
                "title": "CSS Basics",
                "description": "CSS intro",
                "difficulty": "beginner",
                "duration_minutes": 10,
                "status": "published",
            },
        )
        self.client.post(
            "/api/v1/admin/assessments/quizzes/css-basics/questions",
            headers=self.admin_headers,
            json={
                "question_code": "q1",
                "question_order": 1,
                "question_type": "true-false",
                "question_title": "TF",
                "question_text": "CSS styles HTML",
                "explanation": "Yes",
                "option_a": "True",
                "option_b": "False",
                "correct_option": "A",
            },
        )
        created = self.client.post(
            "/api/v1/admin/assessments/assignments",
            headers=self.admin_headers,
            json={
                "assignment_code": "css-cohort-a-1",
                "quiz_code": "css-basics",
                "batch_code": "cohort-a",
                "title": "CSS Week 1",
            },
        )
        self.assertEqual(created.status_code, 200, created.text)

        empty_publish = self.client.post(
            "/api/v1/admin/assessments/assignments/missing/publish",
            headers=self.admin_headers,
        )
        self.assertEqual(empty_publish.status_code, 404)

        published = self.client.post(
            "/api/v1/admin/assessments/assignments/css-cohort-a-1/publish",
            headers=self.admin_headers,
        )
        self.assertEqual(published.status_code, 200)
        self.assertEqual(published.json()["status"], "published")

        assigned = self.client.get("/api/v1/quiz/assigned", headers=self.student_headers)
        self.assertEqual(assigned.status_code, 200)
        codes = [row["assignment_code"] for row in assigned.json()]
        self.assertIn("css-cohort-a-1", codes)

        closed = self.client.post(
            "/api/v1/admin/assessments/assignments/css-cohort-a-1/close",
            headers=self.admin_headers,
        )
        self.assertEqual(closed.status_code, 200)
        self.assertEqual(closed.json()["status"], "closed")

        start_blocked = self.client.post(
            "/api/v1/quiz/catalog/css-basics/attempts/start",
            headers=self.student_headers,
            params={"assignment_code": "css-cohort-a-1"},
        )
        self.assertEqual(start_blocked.status_code, 409)

    def test_upload_preview_commit_idempotent(self) -> None:
        csv = (
            "action,quiz_code,quiz_title,description,difficulty,duration_minutes,status\n"
            "CREATE,js-basics,JS Basics,Intro,beginner,12,draft\n"
        ).encode("utf-8")
        preview = self.client.post(
            "/api/v1/admin/assessments/upload/preview",
            headers=self.admin_headers,
            files={"file": ("quiz_catalog.csv", io.BytesIO(csv), "text/csv")},
        )
        self.assertEqual(preview.status_code, 200, preview.text)
        token = preview.json()["preview_token"]
        self.assertEqual(preview.json()["forecast"]["insert"], 1)
        self.assertEqual(self.db.query(QuizCatalog).filter_by(slug="js-basics").count(), 0)

        commit = self.client.post(
            "/api/v1/admin/assessments/upload/commit",
            headers=self.admin_headers,
            json={"preview_token": token},
        )
        self.assertEqual(commit.status_code, 200, commit.text)
        self.assertEqual(commit.json()["inserted"], 1)
        self.assertEqual(self.db.query(QuizCatalog).filter_by(slug="js-basics").count(), 1)

        again = self.client.post(
            "/api/v1/admin/assessments/upload/commit",
            headers=self.admin_headers,
            json={"preview_token": token},
        )
        self.assertEqual(again.status_code, 200)
        self.assertEqual(again.json()["import_job_id"], commit.json()["import_job_id"])
        self.assertEqual(self.db.query(QuizCatalog).filter_by(slug="js-basics").count(), 1)

    def test_student_catalog_hides_answers(self) -> None:
        quiz = QuizCatalog(
            slug="leak-check",
            title="Leak Check",
            description="Should not leak",
            difficulty="beginner",
            estimated_time="5 min",
            status="published",
        )
        self.db.add(quiz)
        self.db.flush()
        self.db.add(
            QuizCatalogQuestion(
                quiz_id=quiz.id,
                question_code="q1",
                order=1,
                question_type="multiple-choice",
                title="Q",
                prompt="2+2?",
                explanation="Four",
                options_json='["3","4"]',
                correct_index=1,
                answer="4",
                is_active=True,
            )
        )
        self.db.commit()

        detail = self.client.get("/api/v1/quiz/catalog/leak-check")
        self.assertEqual(detail.status_code, 200)
        payload = detail.json()
        question = payload["questions"][0]
        self.assertNotIn("correctIndex", question)
        self.assertNotIn("answer", question)
        self.assertNotIn("explanation", question)
        self.assertEqual(question["options"], ["3", "4"])

        draft = QuizCatalog(
            slug="draft-hidden",
            title="Draft",
            description="Hidden",
            difficulty="beginner",
            estimated_time="5 min",
            status="draft",
        )
        self.db.add(draft)
        self.db.commit()
        listed = self.client.get("/api/v1/quiz/catalog")
        self.assertEqual(listed.status_code, 200)
        slugs = [item["id"] for item in listed.json()]
        self.assertIn("leak-check", slugs)
        self.assertNotIn("draft-hidden", slugs)

    def test_template_endpoint(self) -> None:
        res = self.client.get("/api/v1/admin/assessments/upload/template", headers=self.admin_headers)
        self.assertEqual(res.status_code, 200)
        self.assertIn(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            res.headers.get("content-type", ""),
        )
        self.assertEqual(res.headers.get("X-Template-Id"), "codequest-faculty-upload-v1")
        self.assertGreater(len(res.content), 100)

    def test_publish_blocked_without_questions(self) -> None:
        self.client.post(
            "/api/v1/admin/assessments/quizzes",
            headers=self.admin_headers,
            json={
                "quiz_code": "empty-quiz",
                "title": "Empty",
                "description": "No questions",
                "difficulty": "beginner",
                "duration_minutes": 5,
            },
        )
        self.client.post(
            "/api/v1/admin/assessments/assignments",
            headers=self.admin_headers,
            json={
                "assignment_code": "empty-assign",
                "quiz_code": "empty-quiz",
                "batch_code": "cohort-a",
                "title": "Empty Assign",
            },
        )
        res = self.client.post(
            "/api/v1/admin/assessments/assignments/empty-assign/publish",
            headers=self.admin_headers,
        )
        self.assertEqual(res.status_code, 409)


if __name__ == "__main__":
    unittest.main()
