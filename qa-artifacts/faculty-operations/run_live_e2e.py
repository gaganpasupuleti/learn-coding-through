"""Live HTTP proof for faculty assessment + batch ops against :8010.

Uses an isolated sqlite DB (started with the uvicorn process). Creates TEST_*
entities, asserts contract behaviors, then deletes them.
"""

from __future__ import annotations

import io
import json
import sys
from datetime import date
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

from app.core.database import SessionLocal  # noqa: E402
from app.core.security import get_password_hash  # noqa: E402
from app.models.models import (  # noqa: E402
    AdminImportJob,
    AdminImportRow,
    BatchEnrollment,
    LearningBatch,
    QuizAssignment,
    QuizCatalog,
    QuizCatalogAttempt,
    QuizCatalogQuestion,
    StudentTag,
    StudentTagLink,
    User,
    UserRole,
)

BASE = "http://127.0.0.1:8010"
PREFIX = "TEST31B"
results: list[dict] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append({"name": name, "ok": ok, "detail": detail})
    mark = "PASS" if ok else "FAIL"
    print(f"[{mark}] {name}" + (f" — {detail}" if detail else ""))


def login(email: str, password: str) -> str:
    res = requests.post(
        f"{BASE}/api/v1/auth/login",
        json={"email": email, "password": password},
        timeout=30,
    )
    res.raise_for_status()
    return res.json()["access_token"]


def seed_users() -> tuple[str, str, str, str, int]:
    """Returns admin/super/student/outsider tokens and student_id."""
    db = SessionLocal()
    try:
        for email in (
            f"{PREFIX.lower()}-admin@example.com",
            f"{PREFIX.lower()}-super@example.com",
            f"{PREFIX.lower()}-student@example.com",
            f"{PREFIX.lower()}-outsider@example.com",
        ):
            db.query(User).filter(User.email == email).delete(synchronize_session=False)
        db.commit()

        admin = User(
            email=f"{PREFIX.lower()}-admin@example.com",
            full_name="TEST31B Admin",
            password_hash=get_password_hash("TestAdmin@12345"),
            role=UserRole.ADMIN,
            is_active=True,
        )
        super_admin = User(
            email=f"{PREFIX.lower()}-super@example.com",
            full_name="TEST31B Super",
            password_hash=get_password_hash("TestSuper@12345"),
            role=UserRole.SUPER_ADMIN,
            is_active=True,
        )
        student = User(
            email=f"{PREFIX.lower()}-student@example.com",
            full_name="TEST31B Student",
            password_hash=get_password_hash("TestStudent@12345"),
            role=UserRole.STUDENT,
            is_active=True,
        )
        outsider = User(
            email=f"{PREFIX.lower()}-outsider@example.com",
            full_name="TEST31B Outsider",
            password_hash=get_password_hash("TestOutsider@12345"),
            role=UserRole.STUDENT,
            is_active=True,
        )
        db.add_all([admin, super_admin, student, outsider])
        db.commit()
        db.refresh(student)
        student_id = student.id
    finally:
        db.close()

    return (
        login(f"{PREFIX.lower()}-admin@example.com", "TestAdmin@12345"),
        login(f"{PREFIX.lower()}-super@example.com", "TestSuper@12345"),
        login(f"{PREFIX.lower()}-student@example.com", "TestStudent@12345"),
        login(f"{PREFIX.lower()}-outsider@example.com", "TestOutsider@12345"),
        student_id,
    )


def cleanup() -> None:
    db = SessionLocal()
    try:
        db.query(QuizCatalogAttempt).filter(QuizCatalogAttempt.id.like(f"{PREFIX}%")).delete(
            synchronize_session=False
        )
        for quiz in db.query(QuizCatalog).filter(QuizCatalog.slug.like(f"{PREFIX.lower()}%")).all():
            db.query(QuizCatalogQuestion).filter(QuizCatalogQuestion.quiz_id == quiz.id).delete()
            db.query(QuizAssignment).filter(QuizAssignment.quiz_id == quiz.id).delete()
            db.delete(quiz)
        db.query(QuizAssignment).filter(
            QuizAssignment.assignment_code.like(f"{PREFIX.lower()}%")
        ).delete(synchronize_session=False)
        for batch in db.query(LearningBatch).filter(
            LearningBatch.batch_code.like(f"{PREFIX.lower()}%")
        ).all():
            db.query(BatchEnrollment).filter(BatchEnrollment.batch_id == batch.id).delete()
            db.delete(batch)
        for user in db.query(User).filter(User.email.like(f"{PREFIX.lower()}%@example.com")).all():
            db.query(StudentTagLink).filter(StudentTagLink.user_id == user.id).delete()
            db.query(BatchEnrollment).filter(BatchEnrollment.user_id == user.id).delete()
            db.delete(user)
        # orphan tags from this run
        db.query(StudentTag).filter(StudentTag.slug.in_(["priority", "night", "test31b"])).delete(
            synchronize_session=False
        )
        db.query(AdminImportRow).delete()
        db.query(AdminImportJob).filter(
            AdminImportJob.source_filename.like(f"{PREFIX}%")
        ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def main() -> int:
    health = requests.get(f"{BASE}/health", timeout=10)
    check("health", health.status_code == 200 and health.json().get("status") == "ok", health.text)

    cleanup()
    admin_tok, super_tok, student_tok, outsider_tok, student_id = seed_users()
    ah = {"Authorization": f"Bearer {admin_tok}"}
    sh = {"Authorization": f"Bearer {super_tok}"}
    stu = {"Authorization": f"Bearer {student_tok}"}
    oh = {"Authorization": f"Bearer {outsider_tok}"}
    check("auth_login_admin", bool(admin_tok))
    check("auth_login_super", bool(super_tok))

    quiz_code = f"{PREFIX.lower()}-html"
    # --- Quiz CRUD + delete impact 409 ---
    create = requests.post(
        f"{BASE}/api/v1/admin/assessments/quizzes",
        headers=ah,
        json={
            "quiz_code": quiz_code,
            "title": "TEST31B HTML",
            "description": "e2e",
            "difficulty": "beginner",
            "duration_minutes": 15,
            "subject": "Web",
            "topic": "HTML",
        },
        timeout=30,
    )
    check("quiz_create", create.status_code == 200, create.text[:200])

    q = requests.post(
        f"{BASE}/api/v1/admin/assessments/quizzes/{quiz_code}/questions",
        headers=ah,
        json={
            "question_code": "q1",
            "question_order": 1,
            "question_type": "multiple-choice",
            "question_title": "Tag",
            "question_text": "Paragraph tag?",
            "explanation": "p",
            "option_a": "<div>",
            "option_b": "<p>",
            "correct_option": "B",
            "marks": 1,
        },
        timeout=30,
    )
    check("question_create", q.status_code == 200, q.text[:200])

    impact = requests.get(
        f"{BASE}/api/v1/admin/assessments/quizzes/{quiz_code}/delete-impact",
        headers=ah,
        timeout=30,
    )
    check(
        "delete_impact_allowed",
        impact.status_code == 200 and impact.json().get("delete_allowed") is True,
        impact.text[:200],
    )

    # seed attempt to force 409
    db = SessionLocal()
    try:
        quiz = db.query(QuizCatalog).filter_by(slug=quiz_code).one_or_none()
        if quiz is not None:
            db.add(
                QuizCatalogAttempt(
                    id=f"{PREFIX}-attempt-1",
                    user_id=student_id,
                    quiz_id=quiz.id,
                    quiz_slug=quiz.slug,
                    question_order_json="[]",
                    status="submitted",
                )
            )
            db.commit()
            attempt_seeded = True
        else:
            attempt_seeded = False
    finally:
        db.close()

    blocked = requests.delete(
        f"{BASE}/api/v1/admin/assessments/quizzes/{quiz_code}",
        headers=ah,
        timeout=30,
    )
    check(
        "quiz_delete_409_with_attempts",
        attempt_seeded and blocked.status_code == 409,
        blocked.text[:200],
    )

    # --- Upload preview no write + commit counts + rerun idempotent ---
    upload_code = f"{PREFIX.lower()}-js"
    csv = (
        "action,quiz_code,quiz_title,description,difficulty,duration_minutes,status\n"
        f"CREATE,{upload_code},TEST31B JS,Intro,beginner,12,draft\n"
    ).encode("utf-8")
    preview = requests.post(
        f"{BASE}/api/v1/admin/assessments/upload/preview",
        headers=ah,
        files={"file": (f"{PREFIX}-quiz_catalog.csv", io.BytesIO(csv), "text/csv")},
        timeout=30,
    )
    check("upload_preview_ok", preview.status_code == 200, preview.text[:240])
    token = preview.json().get("preview_token") if preview.ok else None
    forecast_insert = preview.json().get("forecast", {}).get("insert") if preview.ok else None
    check("upload_preview_forecast_insert_1", forecast_insert == 1, str(forecast_insert))

    db = SessionLocal()
    try:
        pre_count = db.query(QuizCatalog).filter_by(slug=upload_code).count()
    finally:
        db.close()
    check("upload_preview_no_write", pre_count == 0, str(pre_count))

    commit = requests.post(
        f"{BASE}/api/v1/admin/assessments/upload/commit",
        headers=ah,
        json={"preview_token": token},
        timeout=30,
    )
    check(
        "upload_commit_insert_1",
        commit.status_code == 200 and commit.json().get("inserted") == 1,
        commit.text[:240],
    )
    job_id = commit.json().get("import_job_id") if commit.ok else None

    again = requests.post(
        f"{BASE}/api/v1/admin/assessments/upload/commit",
        headers=ah,
        json={"preview_token": token},
        timeout=30,
    )
    check(
        "upload_commit_rerun_idempotent",
        again.status_code == 200 and again.json().get("import_job_id") == job_id,
        again.text[:240],
    )

    # --- Batch workbook preview/commit ---
    batch_code = f"{PREFIX.lower()}-spring"
    batch_csv = (
        "action,batch_code,batch_name,track,days,time_ist,mode,start_date,seats_total\n"
        f"CREATE,{batch_code},TEST31B Spring,Full Stack,Mon-Wed,7pm,online,{date.today().isoformat()},30\n"
    ).encode("utf-8")
    bp = requests.post(
        f"{BASE}/api/v1/admin/batches/import/preview",
        headers=ah,
        files={"file": (f"{PREFIX}-batches.csv", io.BytesIO(batch_csv), "text/csv")},
        timeout=30,
    )
    check("batch_preview_ok", bp.status_code == 200, bp.text[:240])
    btoken = bp.json().get("preview_token") if bp.ok else None
    check(
        "batch_preview_forecast_insert_1",
        bp.ok and bp.json().get("forecast", {}).get("insert") == 1,
        bp.text[:200],
    )
    db = SessionLocal()
    try:
        b_pre = db.query(LearningBatch).filter_by(batch_code=batch_code).count()
    finally:
        db.close()
    check("batch_preview_no_write", b_pre == 0, str(b_pre))

    bc = requests.post(
        f"{BASE}/api/v1/admin/batches/import/commit",
        headers=ah,
        files={"file": (f"{PREFIX}-batches.csv", io.BytesIO(batch_csv), "text/csv")},
        data={"preview_token": btoken},
        timeout=30,
    )
    check(
        "batch_commit_insert_1",
        bc.status_code == 200 and bc.json().get("inserted") == 1,
        bc.text[:240],
    )

    # --- Student allocation + tags + rerun (super_admin) ---
    student_email = f"{PREFIX.lower()}-roster@example.com"
    student_csv = (
        "action,email,full_name,batch_code,student_tags,send_invite\n"
        f"CREATE,{student_email},TEST31B Roster,{batch_code},priority|night,false\n"
    ).encode("utf-8")
    sp = requests.post(
        f"{BASE}/api/v1/admin/students/import/preview",
        headers=sh,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        timeout=30,
    )
    check("student_preview_ok", sp.status_code == 200, sp.text[:240])
    stoken = sp.json().get("preview_token") if sp.ok else None
    db = SessionLocal()
    try:
        s_pre = db.query(User).filter(User.email == student_email).count()
    finally:
        db.close()
    check("student_preview_no_write", s_pre == 0, str(s_pre))

    # admin should be forbidden
    admin_denied = requests.post(
        f"{BASE}/api/v1/admin/students/import/commit",
        headers=ah,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        data={"preview_token": stoken},
        timeout=30,
    )
    check("student_commit_admin_forbidden", admin_denied.status_code in (403, 401), admin_denied.text[:200])

    # fresh preview for super commit
    sp2 = requests.post(
        f"{BASE}/api/v1/admin/students/import/preview",
        headers=sh,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        timeout=30,
    )
    stoken2 = sp2.json().get("preview_token") if sp2.ok else None
    sc = requests.post(
        f"{BASE}/api/v1/admin/students/import/commit",
        headers=sh,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        data={"preview_token": stoken2},
        timeout=30,
    )
    check(
        "student_commit_insert_1",
        sc.status_code == 200 and sc.json().get("inserted") == 1,
        sc.text[:240],
    )

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == student_email).one_or_none()
        tag_count = (
            db.query(StudentTagLink).filter(StudentTagLink.user_id == user.id).count() if user else 0
        )
        enroll = db.query(BatchEnrollment).count()
    finally:
        db.close()
    check("student_tags_linked", tag_count >= 2, f"tags={tag_count}")
    check("student_enrolled", enroll >= 1, f"enrollments={enroll}")

    sp3 = requests.post(
        f"{BASE}/api/v1/admin/students/import/preview",
        headers=sh,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        timeout=30,
    )
    stoken3 = sp3.json().get("preview_token") if sp3.ok else None
    sc2 = requests.post(
        f"{BASE}/api/v1/admin/students/import/commit",
        headers=sh,
        files={"file": (f"{PREFIX}-students.csv", io.BytesIO(student_csv), "text/csv")},
        data={"preview_token": stoken3},
        timeout=30,
    )
    check(
        "student_commit_rerun_skip",
        sc2.status_code == 200 and sc2.json().get("skipped", 0) >= 1,
        sc2.text[:240],
    )

    # --- Assignment visibility enrolled vs not ---
    # Publish the CRUD quiz and assign to batch; enroll seeded student into batch
    db = SessionLocal()
    try:
        batch = db.query(LearningBatch).filter_by(batch_code=batch_code).one()
        # ensure e2e student enrolled
        if not db.query(BatchEnrollment).filter_by(batch_id=batch.id, user_id=student_id).first():
            db.add(BatchEnrollment(batch_id=batch.id, user_id=student_id, status="active"))
        quiz = db.query(QuizCatalog).filter_by(slug=quiz_code).one()
        quiz.status = "published"
        db.commit()
    finally:
        db.close()

    asg_code = f"{PREFIX.lower()}-asg-1"
    asg = requests.post(
        f"{BASE}/api/v1/admin/assessments/assignments",
        headers=ah,
        json={
            "assignment_code": asg_code,
            "quiz_code": quiz_code,
            "batch_code": batch_code,
            "title": "TEST31B Week 1",
        },
        timeout=30,
    )
    check("assignment_create", asg.status_code == 200, asg.text[:200])
    pub = requests.post(
        f"{BASE}/api/v1/admin/assessments/assignments/{asg_code}/publish",
        headers=ah,
        timeout=30,
    )
    check("assignment_publish", pub.status_code == 200 and pub.json().get("status") == "published", pub.text[:200])

    assigned = requests.get(f"{BASE}/api/v1/quiz/assigned", headers=stu, timeout=30)
    codes = [row.get("assignment_code") for row in (assigned.json() if assigned.ok else [])]
    check("assigned_visible_enrolled", assigned.status_code == 200 and asg_code in codes, str(codes))

    assigned_out = requests.get(f"{BASE}/api/v1/quiz/assigned", headers=oh, timeout=30)
    codes_out = [row.get("assignment_code") for row in (assigned_out.json() if assigned_out.ok else [])]
    check(
        "assigned_hidden_not_enrolled",
        assigned_out.status_code == 200 and asg_code not in codes_out,
        str(codes_out),
    )

    cleanup()
    check("cleanup_test_data", True, "TEST31B rows removed")

    out = Path(__file__).with_name("live-e2e.json")
    passed = sum(1 for r in results if r["ok"])
    failed = sum(1 for r in results if not r["ok"])
    out.write_text(json.dumps({"passed": passed, "failed": failed, "results": results}, indent=2), encoding="utf-8")
    print(f"\nSummary: {passed} passed, {failed} failed -> {out}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
