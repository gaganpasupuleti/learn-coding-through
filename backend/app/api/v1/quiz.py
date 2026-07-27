import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.models import (
    BatchEnrollment,
    Quiz,
    QuizAssignment,
    QuizCatalog,
    QuizCatalogAttempt,
    QuizCatalogQuestion,
    QuizQuestion,
    Submission,
    SubmissionStatus,
    User,
)
from app.schemas.admin_assessments import AssignedQuizOut
from app.schemas.quiz import (
    QuizAttemptStartResponse,
    QuizAttemptSubmitRequest,
    QuizAttemptSubmitResponse,
)
from app.services.faculty_assessment_service import list_assigned_for_student
from app.services.quiz_engine import start_catalog_attempt, submit_catalog_attempt


router = APIRouter(prefix="/quiz", tags=["Quiz"])


def _student_question_payload(q: QuizCatalogQuestion) -> dict:
    """Public/student payload — never include answer keys or explanations."""
    return {
        "id": q.id,
        "type": q.question_type,
        "title": q.title,
        "prompt": q.prompt,
        "options": json.loads(q.options_json) if q.options_json else None,
        "code": q.code_snippet,
        "language": q.language,
        "marks": q.marks,
    }


# ── Public catalog endpoints (no auth required) ───────────────────────────────

@router.get("/catalog")
def list_quiz_catalog(db: Session = Depends(get_db)):
    """Return published open-library quizzes (answers never included)."""
    quizzes = (
        db.query(QuizCatalog)
        .filter(QuizCatalog.status == "published")
        .order_by(QuizCatalog.id)
        .all()
    )
    return [
        {
            "id": q.slug,
            "title": q.title,
            "description": q.description,
            "difficulty": q.difficulty,
            "estimatedTime": q.estimated_time,
            "questionCount": db.query(QuizCatalogQuestion)
            .filter_by(quiz_id=q.id, is_active=True)
            .count(),
        }
        for q in quizzes
    ]


@router.get("/catalog/{slug}")
def get_quiz_catalog(slug: str, db: Session = Depends(get_db)):
    """Return a published catalog quiz without answer keys."""
    quiz = db.query(QuizCatalog).filter_by(slug=slug).first()
    if not quiz or quiz.status != "published":
        raise HTTPException(status_code=404, detail="Quiz not found")
    questions = (
        db.query(QuizCatalogQuestion)
        .filter_by(quiz_id=quiz.id, is_active=True)
        .order_by(QuizCatalogQuestion.order)
        .all()
    )
    return {
        "id": quiz.slug,
        "title": quiz.title,
        "description": quiz.description,
        "difficulty": quiz.difficulty,
        "estimatedTime": quiz.estimated_time,
        "questions": [_student_question_payload(q) for q in questions],
    }


@router.get("/assigned", response_model=list[AssignedQuizOut])
def list_assigned_quizzes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Published assignments for the student's active batch enrollments within window."""
    return list_assigned_for_student(db, current_user.id)


class QuizAnswer(BaseModel):
    question_id: int
    answer: str


class QuizSubmitRequest(BaseModel):
    quiz_id: int
    answers: list[QuizAnswer]


class QuizSubmitResponse(BaseModel):
    score: int
    passed: bool


@router.get("/{quiz_id}")
def get_quiz(quiz_id: str, db: Session = Depends(get_db)):
    """Return a quiz by catalog slug or legacy integer ID."""
    # Try catalog slug first (public, no auth)
    catalog = db.query(QuizCatalog).filter_by(slug=quiz_id).first()
    if catalog:
        return get_quiz_catalog(quiz_id, db)

    # Fall back to legacy integer ID
    try:
        qid = int(quiz_id)
    except ValueError:
        raise HTTPException(status_code=404, detail="Quiz not found")

    quiz = db.query(Quiz).filter(Quiz.id == qid).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = db.query(QuizQuestion).filter(QuizQuestion.quiz_id == quiz.id).all()
    return {
        "id": quiz.id,
        "title": quiz.title,
        "timer_seconds": quiz.timer_seconds,
        "pass_percentage": quiz.pass_percentage,
        "questions": [
            {
                "id": q.id,
                "question_text": q.question_text,
                "options_json": q.options_json,
            }
            for q in questions
        ],
    }


@router.post("/submit", response_model=QuizSubmitResponse)
def submit_quiz(
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(Quiz).filter(Quiz.id == payload.quiz_id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = db.query(QuizQuestion).filter(QuizQuestion.quiz_id == quiz.id).all()
    question_map = {question.id: question.correct_answer for question in questions}
    total_questions = len(questions)

    if total_questions == 0:
        raise HTTPException(status_code=400, detail="Quiz has no questions")

    correct = 0
    for item in payload.answers:
        if question_map.get(item.question_id) == item.answer:
            correct += 1

    score = int((correct / total_questions) * 100)
    passed = score >= quiz.pass_percentage

    submission = Submission(
        user_id=current_user.id,
        quiz_id=quiz.id,
        score=score,
        status=SubmissionStatus.PASSED if passed else SubmissionStatus.FAILED,
    )
    db.add(submission)
    db.commit()

    return QuizSubmitResponse(score=score, passed=passed)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _resolve_assignment_for_start(
    db: Session, *, user_id: int, quiz: QuizCatalog, assignment_code: str | None
) -> QuizAssignment | None:
    if not assignment_code:
        return None
    assignment = db.query(QuizAssignment).filter_by(assignment_code=assignment_code.strip()).first()
    if not assignment or assignment.quiz_id != quiz.id:
        raise HTTPException(status_code=404, detail="Assignment not found for quiz")
    if assignment.status == "closed":
        raise HTTPException(status_code=409, detail="Assignment is closed; new attempts blocked")
    if assignment.status != "published":
        raise HTTPException(status_code=409, detail="Assignment is not published")
    now = _utcnow()
    if assignment.available_from and assignment.available_from > now:
        raise HTTPException(status_code=409, detail="Assignment is not available yet")
    if assignment.due_at and assignment.due_at < now:
        raise HTTPException(status_code=409, detail="Assignment due date has passed")
    enrolled = (
        db.query(BatchEnrollment)
        .filter_by(batch_id=assignment.batch_id, user_id=user_id, status="active")
        .first()
    )
    if not enrolled:
        raise HTTPException(status_code=403, detail="Not enrolled in assignment batch")
    limit = assignment.attempts_allowed if assignment.attempts_allowed is not None else quiz.attempts_allowed
    if limit is not None:
        used = (
            db.query(QuizCatalogAttempt)
            .filter_by(user_id=user_id, assignment_id=assignment.id)
            .count()
        )
        if used >= limit:
            raise HTTPException(status_code=409, detail="Attempt limit reached for assignment")
    return assignment


@router.post("/catalog/{slug}/attempts/start", response_model=QuizAttemptStartResponse)
def start_quiz_attempt(
    slug: str,
    assignment_code: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    quiz = db.query(QuizCatalog).filter_by(slug=slug).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    assignment = _resolve_assignment_for_start(
        db, user_id=current_user.id, quiz=quiz, assignment_code=assignment_code
    )
    if assignment is None and quiz.status != "published":
        raise HTTPException(status_code=404, detail="Quiz not found")
    if assignment is None and quiz.attempts_allowed is not None:
        used = (
            db.query(QuizCatalogAttempt)
            .filter_by(user_id=current_user.id, quiz_id=quiz.id, assignment_id=None)
            .count()
        )
        if used >= quiz.attempts_allowed:
            raise HTTPException(status_code=409, detail="Attempt limit reached for quiz")
    try:
        payload = start_catalog_attempt(
            db,
            user_id=current_user.id,
            quiz_slug=slug,
            assignment_id=assignment.id if assignment else None,
            shuffle_questions=assignment.shuffle_questions if assignment else quiz.shuffle_questions,
            shuffle_options=assignment.shuffle_options if assignment else True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return QuizAttemptStartResponse(**payload)


@router.post("/catalog/attempts/{attempt_id}/submit", response_model=QuizAttemptSubmitResponse)
def submit_quiz_attempt(
    attempt_id: str,
    payload: QuizAttemptSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        answers = [item.model_dump() for item in payload.answers]
        return submit_catalog_attempt(
            db,
            attempt_id=attempt_id,
            user_id=current_user.id,
            answers=answers,
            time_taken_seconds=payload.time_taken_seconds,
        )
    except ValueError as exc:
        message = str(exc)
        status = 409 if "already submitted" in message else 404
        raise HTTPException(status_code=status, detail=message) from exc
