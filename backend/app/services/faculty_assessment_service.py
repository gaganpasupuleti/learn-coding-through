"""Faculty assessment library / question / assignment services (QuizCatalog stack only)."""

from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import (
    BatchEnrollment,
    LearningBatch,
    QuizAssignment,
    QuizCatalog,
    QuizCatalogAttempt,
    QuizCatalogQuestion,
)
from app.schemas.admin_assessments import (
    AssignedQuizOut,
    AssignmentCreateRequest,
    AssignmentListItem,
    AssignmentUpdateRequest,
    DeleteImpactOut,
    QuestionAdminOut,
    QuestionCreateRequest,
    QuestionUpdateRequest,
    QuizCreateRequest,
    QuizDetailOut,
    QuizListItem,
    QuizUpdateRequest,
)
from app.services.quiz_engine import normalize_question_type, split_pipe_list

QUIZ_CODE_RE = re.compile(r"^[a-z0-9-]+$")
CORRECT_OPTION_MAP = {"A": 0, "B": 1, "C": 2, "D": 3, "E": 4, "F": 5}


class FacultyAssessmentError(Exception):
    def __init__(self, message: str, *, status_code: int = 400, payload: dict[str, Any] | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.payload = payload


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _estimated_time(minutes: int | None) -> str:
    n = minutes if minutes and minutes > 0 else 10
    return f"{n} min"


def _validate_quiz_code(code: str) -> str:
    normalized = (code or "").strip().lower()
    if not QUIZ_CODE_RE.fullmatch(normalized):
        raise FacultyAssessmentError("quiz_code must match [a-z0-9-]+")
    return normalized


def _options_from_letters(payload: Any) -> list[str]:
    options: list[str] = []
    for key in ("option_a", "option_b", "option_c", "option_d", "option_e", "option_f"):
        value = getattr(payload, key, None) if not isinstance(payload, dict) else payload.get(key)
        if value is None:
            continue
        text = str(value).strip()
        if text:
            options.append(text)
    return options


def _correct_index_from_option(raw: str | None, options: list[str]) -> int | None:
    if raw is None or str(raw).strip() == "":
        return None
    letter = str(raw).strip().upper()
    if letter not in CORRECT_OPTION_MAP:
        raise FacultyAssessmentError("correct_option must be A–F")
    index = CORRECT_OPTION_MAP[letter]
    if index >= len(options):
        raise FacultyAssessmentError("correct_option out of range for provided options")
    return index


def _validate_question_fields(
    *,
    question_type: str,
    options: list[str],
    correct_index: int | None,
    answer: str | None,
    acceptable: list[str],
    expected_output: str | None,
) -> str:
    qtype = normalize_question_type(question_type)
    if not qtype:
        raise FacultyAssessmentError(f"Unsupported question_type '{question_type}'")

    if qtype in {"multiple-choice", "true-false"} or (qtype == "scenario" and options):
        if len(options) < 2:
            raise FacultyAssessmentError("choice questions require at least 2 options")
        if correct_index is None:
            raise FacultyAssessmentError("correct_option is required for choice questions")
        if correct_index < 0 or correct_index >= len(options):
            raise FacultyAssessmentError("correct_option out of range for options")
    elif qtype == "code-output":
        if not expected_output:
            raise FacultyAssessmentError("expected_output is required for code-output questions")
    elif qtype in {"fill-blank", "code-completion", "sql-query", "python-debug"}:
        if not (answer or acceptable):
            raise FacultyAssessmentError("answer_text or acceptable_answers is required")
    elif qtype == "scenario" and not options and not (answer or acceptable):
        raise FacultyAssessmentError("scenario questions need options or an expected answer")
    return qtype


def _question_out(q: QuizCatalogQuestion) -> QuestionAdminOut:
    return QuestionAdminOut(
        id=q.id,
        question_code=q.question_code,
        order=q.order,
        question_type=q.question_type,
        title=q.title,
        prompt=q.prompt,
        options=json.loads(q.options_json) if q.options_json else None,
        correct_index=q.correct_index,
        answer=q.answer,
        acceptable_answers=json.loads(q.acceptable_answers_json) if q.acceptable_answers_json else None,
        expected_output=q.expected_output,
        code_snippet=q.code_snippet,
        language=q.language,
        explanation=q.explanation,
        marks=q.marks,
        topic=q.topic,
        difficulty=q.difficulty,
        is_active=q.is_active,
    )


def _attempt_count(db: Session, quiz_id: int) -> int:
    return db.query(func.count(QuizCatalogAttempt.id)).filter(QuizCatalogAttempt.quiz_id == quiz_id).scalar() or 0


def _assignment_count(db: Session, quiz_id: int) -> int:
    return db.query(func.count(QuizAssignment.id)).filter(QuizAssignment.quiz_id == quiz_id).scalar() or 0


def _active_question_count(db: Session, quiz_id: int) -> int:
    return (
        db.query(func.count(QuizCatalogQuestion.id))
        .filter(QuizCatalogQuestion.quiz_id == quiz_id, QuizCatalogQuestion.is_active.is_(True))
        .scalar()
        or 0
    )


def _question_attempt_refs(db: Session, question_id: int) -> int:
    # Attempts store answers by question id in JSON; count attempts for parent quiz as proxy.
    # Soft-delete path uses quiz-level attempts for safety.
    question = db.query(QuizCatalogQuestion).filter_by(id=question_id).first()
    if not question:
        return 0
    return _attempt_count(db, question.quiz_id)


def get_quiz_or_404(db: Session, quiz_code: str) -> QuizCatalog:
    code = _validate_quiz_code(quiz_code)
    quiz = db.query(QuizCatalog).filter_by(slug=code).first()
    if not quiz:
        raise FacultyAssessmentError("Quiz not found", status_code=404)
    return quiz


def list_quizzes(db: Session) -> list[QuizListItem]:
    quizzes = db.query(QuizCatalog).order_by(QuizCatalog.updated_at.desc(), QuizCatalog.id.desc()).all()
    items: list[QuizListItem] = []
    for quiz in quizzes:
        items.append(
            QuizListItem(
                quiz_code=quiz.slug,
                title=quiz.title,
                subject=quiz.subject,
                topic=quiz.topic,
                difficulty=quiz.difficulty,
                question_count=_active_question_count(db, quiz.id),
                assignment_count=_assignment_count(db, quiz.id),
                status=quiz.status,
                updated_at=quiz.updated_at,
            )
        )
    return items


def get_quiz_detail(db: Session, quiz_code: str) -> QuizDetailOut:
    quiz = get_quiz_or_404(db, quiz_code)
    questions = (
        db.query(QuizCatalogQuestion)
        .filter_by(quiz_id=quiz.id)
        .order_by(QuizCatalogQuestion.order, QuizCatalogQuestion.id)
        .all()
    )
    return QuizDetailOut(
        quiz_code=quiz.slug,
        title=quiz.title,
        description=quiz.description,
        subject=quiz.subject,
        topic=quiz.topic,
        difficulty=quiz.difficulty,
        duration_minutes=quiz.duration_minutes,
        estimated_time=quiz.estimated_time,
        pass_percentage=quiz.pass_percentage,
        attempts_allowed=quiz.attempts_allowed,
        shuffle_questions=quiz.shuffle_questions,
        status=quiz.status,
        archived_at=quiz.archived_at,
        question_count=len([q for q in questions if q.is_active]),
        assignment_count=_assignment_count(db, quiz.id),
        created_at=quiz.created_at,
        updated_at=quiz.updated_at,
        questions=[_question_out(q) for q in questions],
    )


def create_quiz(db: Session, payload: QuizCreateRequest) -> QuizDetailOut:
    code = _validate_quiz_code(payload.quiz_code)
    if db.query(QuizCatalog).filter_by(slug=code).first():
        raise FacultyAssessmentError("quiz_code already exists", status_code=409)
    quiz = QuizCatalog(
        slug=code,
        title=payload.title.strip(),
        description=payload.description.strip(),
        difficulty=(payload.difficulty or "beginner").strip() or "beginner",
        estimated_time=_estimated_time(payload.duration_minutes),
        subject=payload.subject,
        topic=payload.topic,
        duration_minutes=payload.duration_minutes,
        pass_percentage=payload.pass_percentage,
        attempts_allowed=payload.attempts_allowed,
        shuffle_questions=payload.shuffle_questions,
        status=payload.status,
    )
    db.add(quiz)
    db.commit()
    return get_quiz_detail(db, code)


def update_quiz(db: Session, quiz_code: str, payload: QuizUpdateRequest) -> QuizDetailOut:
    quiz = get_quiz_or_404(db, quiz_code)
    data = payload.model_dump(exclude_unset=True)
    if "quiz_code" in data and data["quiz_code"] is not None:
        new_code = _validate_quiz_code(data["quiz_code"])
        if new_code != quiz.slug:
            if _attempt_count(db, quiz.id) > 0 or _assignment_count(db, quiz.id) > 0:
                raise FacultyAssessmentError(
                    "quiz_code is immutable after attempts or assignments exist",
                    status_code=409,
                )
            if db.query(QuizCatalog).filter_by(slug=new_code).first():
                raise FacultyAssessmentError("quiz_code already exists", status_code=409)
            quiz.slug = new_code
        data.pop("quiz_code", None)

    for field in (
        "title",
        "description",
        "difficulty",
        "subject",
        "topic",
        "duration_minutes",
        "pass_percentage",
        "attempts_allowed",
        "shuffle_questions",
        "status",
    ):
        if field in data:
            setattr(quiz, field, data[field])
    if "duration_minutes" in data and data["duration_minutes"] is not None:
        quiz.estimated_time = _estimated_time(data["duration_minutes"])
    if data.get("status") == "archived" and quiz.archived_at is None:
        quiz.archived_at = _utcnow()
    if data.get("status") in {"draft", "published"}:
        quiz.archived_at = None
    quiz.updated_at = _utcnow()
    db.commit()
    return get_quiz_detail(db, quiz.slug)


def duplicate_quiz(db: Session, quiz_code: str, new_quiz_code: str) -> QuizDetailOut:
    source = get_quiz_or_404(db, quiz_code)
    code = _validate_quiz_code(new_quiz_code)
    if db.query(QuizCatalog).filter_by(slug=code).first():
        raise FacultyAssessmentError("new_quiz_code already exists", status_code=409)
    clone = QuizCatalog(
        slug=code,
        title=f"{source.title} (Copy)",
        description=source.description,
        difficulty=source.difficulty,
        estimated_time=source.estimated_time,
        subject=source.subject,
        topic=source.topic,
        duration_minutes=source.duration_minutes,
        pass_percentage=source.pass_percentage,
        attempts_allowed=source.attempts_allowed,
        shuffle_questions=source.shuffle_questions,
        status="draft",
    )
    db.add(clone)
    db.flush()
    for q in source.questions:
        db.add(
            QuizCatalogQuestion(
                quiz_id=clone.id,
                question_code=q.question_code,
                order=q.order,
                question_type=q.question_type,
                title=q.title,
                prompt=q.prompt,
                options_json=q.options_json,
                correct_index=q.correct_index,
                answer=q.answer,
                acceptable_answers_json=q.acceptable_answers_json,
                expected_output=q.expected_output,
                code_snippet=q.code_snippet,
                language=q.language,
                explanation=q.explanation,
                marks=q.marks,
                topic=q.topic,
                difficulty=q.difficulty,
                is_active=q.is_active,
            )
        )
    db.commit()
    return get_quiz_detail(db, code)


def archive_quiz(db: Session, quiz_code: str) -> QuizDetailOut:
    quiz = get_quiz_or_404(db, quiz_code)
    quiz.status = "archived"
    quiz.archived_at = _utcnow()
    quiz.updated_at = _utcnow()
    db.commit()
    return get_quiz_detail(db, quiz.slug)


def restore_quiz(db: Session, quiz_code: str) -> QuizDetailOut:
    quiz = get_quiz_or_404(db, quiz_code)
    if quiz.status != "archived":
        raise FacultyAssessmentError("Only archived quizzes can be restored", status_code=409)
    quiz.status = "draft"
    quiz.archived_at = None
    quiz.updated_at = _utcnow()
    db.commit()
    return get_quiz_detail(db, quiz.slug)


def delete_impact(db: Session, quiz_code: str) -> DeleteImpactOut:
    quiz = get_quiz_or_404(db, quiz_code)
    attempts = _attempt_count(db, quiz.id)
    assignments = _assignment_count(db, quiz.id)
    questions = db.query(func.count(QuizCatalogQuestion.id)).filter_by(quiz_id=quiz.id).scalar() or 0
    blocking: list[str] = []
    if attempts:
        blocking.append("has_attempts")
    if assignments:
        blocking.append("has_assignments")
    allowed = not blocking
    return DeleteImpactOut(
        quiz_code=quiz.slug,
        attempt_count=attempts,
        assignment_count=assignments,
        question_count=questions,
        delete_allowed=allowed,
        recommended_action="delete" if allowed else "archive",
        blocking_reasons=blocking,
    )


def delete_quiz(db: Session, quiz_code: str) -> None:
    impact = delete_impact(db, quiz_code)
    if not impact.delete_allowed:
        raise FacultyAssessmentError(
            "Hard delete blocked; archive instead",
            status_code=409,
            payload={"impact": impact.model_dump()},
        )
    quiz = get_quiz_or_404(db, quiz_code)
    db.delete(quiz)
    db.commit()


def create_question(db: Session, quiz_code: str, payload: QuestionCreateRequest) -> QuestionAdminOut:
    quiz = get_quiz_or_404(db, quiz_code)
    code = payload.question_code.strip()
    if db.query(QuizCatalogQuestion).filter_by(quiz_id=quiz.id, question_code=code).first():
        raise FacultyAssessmentError("question_code already exists on this quiz", status_code=409)
    options = _options_from_letters(payload)
    correct_index = _correct_index_from_option(payload.correct_option, options)
    acceptable = split_pipe_list(payload.acceptable_answers)
    qtype = _validate_question_fields(
        question_type=payload.question_type,
        options=options,
        correct_index=correct_index,
        answer=payload.answer_text,
        acceptable=acceptable,
        expected_output=payload.expected_output,
    )
    question = QuizCatalogQuestion(
        quiz_id=quiz.id,
        question_code=code,
        order=payload.question_order,
        question_type=qtype,
        title=payload.question_title.strip(),
        prompt=payload.question_text,
        explanation=payload.explanation,
        options_json=json.dumps(options) if options else None,
        correct_index=correct_index,
        answer=payload.answer_text,
        acceptable_answers_json=json.dumps(acceptable) if acceptable else None,
        expected_output=payload.expected_output,
        code_snippet=payload.code_snippet,
        language=payload.language,
        marks=payload.marks,
        topic=payload.topic,
        difficulty=payload.difficulty,
        is_active=True,
    )
    db.add(question)
    quiz.updated_at = _utcnow()
    db.commit()
    db.refresh(question)
    return _question_out(question)


def _get_question_or_404(db: Session, question_id: int) -> QuizCatalogQuestion:
    question = db.query(QuizCatalogQuestion).filter_by(id=question_id).first()
    if not question:
        raise FacultyAssessmentError("Question not found", status_code=404)
    return question


def update_question(db: Session, question_id: int, payload: QuestionUpdateRequest) -> QuestionAdminOut:
    question = _get_question_or_404(db, question_id)
    data = payload.model_dump(exclude_unset=True)
    options = _options_from_letters(payload) if any(k.startswith("option_") for k in data) else (
        json.loads(question.options_json) if question.options_json else []
    )
    if "correct_option" in data:
        correct_index = _correct_index_from_option(payload.correct_option, options)
    else:
        correct_index = question.correct_index
    answer = payload.answer_text if "answer_text" in data else question.answer
    acceptable = (
        split_pipe_list(payload.acceptable_answers)
        if "acceptable_answers" in data
        else (json.loads(question.acceptable_answers_json) if question.acceptable_answers_json else [])
    )
    expected = payload.expected_output if "expected_output" in data else question.expected_output
    qtype_raw = payload.question_type if "question_type" in data else question.question_type
    qtype = _validate_question_fields(
        question_type=qtype_raw,
        options=options,
        correct_index=correct_index,
        answer=answer,
        acceptable=acceptable,
        expected_output=expected,
    )
    if "question_order" in data and payload.question_order is not None:
        question.order = payload.question_order
    if "question_title" in data and payload.question_title is not None:
        question.title = payload.question_title
    if "question_text" in data and payload.question_text is not None:
        question.prompt = payload.question_text
    if "explanation" in data and payload.explanation is not None:
        question.explanation = payload.explanation
    question.question_type = qtype
    question.options_json = json.dumps(options) if options else None
    question.correct_index = correct_index
    question.answer = answer
    question.acceptable_answers_json = json.dumps(acceptable) if acceptable else None
    question.expected_output = expected
    for field in ("code_snippet", "language", "marks", "topic", "difficulty", "is_active"):
        if field in data:
            setattr(question, field, data[field])
    question.updated_at = _utcnow()
    quiz = db.query(QuizCatalog).filter_by(id=question.quiz_id).first()
    if quiz:
        quiz.updated_at = _utcnow()
    db.commit()
    db.refresh(question)
    return _question_out(question)


def duplicate_question(db: Session, question_id: int) -> QuestionAdminOut:
    source = _get_question_or_404(db, question_id)
    base = (source.question_code or f"q-{source.order}").strip()
    suffix = 2
    new_code = f"{base}-copy"
    while db.query(QuizCatalogQuestion).filter_by(quiz_id=source.quiz_id, question_code=new_code).first():
        new_code = f"{base}-copy-{suffix}"
        suffix += 1
    max_order = (
        db.query(func.max(QuizCatalogQuestion.order)).filter_by(quiz_id=source.quiz_id).scalar() or 0
    )
    clone = QuizCatalogQuestion(
        quiz_id=source.quiz_id,
        question_code=new_code,
        order=max_order + 1,
        question_type=source.question_type,
        title=f"{source.title} (Copy)",
        prompt=source.prompt,
        options_json=source.options_json,
        correct_index=source.correct_index,
        answer=source.answer,
        acceptable_answers_json=source.acceptable_answers_json,
        expected_output=source.expected_output,
        code_snippet=source.code_snippet,
        language=source.language,
        explanation=source.explanation,
        marks=source.marks,
        topic=source.topic,
        difficulty=source.difficulty,
        is_active=True,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return _question_out(clone)


def delete_question(db: Session, question_id: int) -> dict[str, Any]:
    question = _get_question_or_404(db, question_id)
    refs = _question_attempt_refs(db, question_id)
    if refs > 0:
        question.is_active = False
        question.updated_at = _utcnow()
        db.commit()
        return {"deleted": False, "soft_deleted": True, "question_id": question_id}
    db.delete(question)
    db.commit()
    return {"deleted": True, "soft_deleted": False, "question_id": question_id}


def reorder_questions(db: Session, quiz_code: str, question_codes: list[str]) -> list[QuestionAdminOut]:
    quiz = get_quiz_or_404(db, quiz_code)
    questions = (
        db.query(QuizCatalogQuestion)
        .filter(QuizCatalogQuestion.quiz_id == quiz.id, QuizCatalogQuestion.is_active.is_(True))
        .all()
    )
    by_code = {q.question_code: q for q in questions if q.question_code}
    if len(question_codes) != len(by_code) or set(question_codes) != set(by_code):
        raise FacultyAssessmentError("question_codes must list every active question exactly once")
    for index, code in enumerate(question_codes, start=1):
        by_code[code].order = index
        by_code[code].updated_at = _utcnow()
    quiz.updated_at = _utcnow()
    db.commit()
    return [
        _question_out(q)
        for q in db.query(QuizCatalogQuestion)
        .filter_by(quiz_id=quiz.id)
        .order_by(QuizCatalogQuestion.order)
        .all()
    ]


def _assignment_out(db: Session, assignment: QuizAssignment) -> AssignmentListItem:
    quiz = db.query(QuizCatalog).filter_by(id=assignment.quiz_id).first()
    batch = db.query(LearningBatch).filter_by(id=assignment.batch_id).first()
    return AssignmentListItem(
        assignment_code=assignment.assignment_code,
        quiz_code=quiz.slug if quiz else "",
        batch_code=batch.batch_code if batch else "",
        title=assignment.title,
        status=assignment.status,
        available_from=assignment.available_from,
        due_at=assignment.due_at,
        attempts_allowed=assignment.attempts_allowed,
        pass_percentage=assignment.pass_percentage,
        shuffle_questions=assignment.shuffle_questions,
        shuffle_options=assignment.shuffle_options,
        instructions=assignment.instructions,
        created_at=assignment.created_at,
        updated_at=assignment.updated_at,
    )


def _resolve_batch(db: Session, batch_code: str) -> LearningBatch:
    code = (batch_code or "").strip()
    batch = db.query(LearningBatch).filter_by(batch_code=code).first()
    if not batch:
        raise FacultyAssessmentError(f"batch_code '{code}' not found", status_code=404)
    return batch


def list_assignments(
    db: Session, *, quiz_code: str | None = None, batch_code: str | None = None
) -> list[AssignmentListItem]:
    query = db.query(QuizAssignment)
    if quiz_code:
        quiz = get_quiz_or_404(db, quiz_code)
        query = query.filter(QuizAssignment.quiz_id == quiz.id)
    if batch_code:
        batch = _resolve_batch(db, batch_code)
        query = query.filter(QuizAssignment.batch_id == batch.id)
    rows = query.order_by(QuizAssignment.updated_at.desc(), QuizAssignment.id.desc()).all()
    return [_assignment_out(db, row) for row in rows]


def create_assignment(
    db: Session, payload: AssignmentCreateRequest, *, created_by_user_id: int
) -> AssignmentListItem:
    code = payload.assignment_code.strip()
    if db.query(QuizAssignment).filter_by(assignment_code=code).first():
        raise FacultyAssessmentError("assignment_code already exists", status_code=409)
    quiz = get_quiz_or_404(db, payload.quiz_code)
    batch = _resolve_batch(db, payload.batch_code)
    if payload.available_from and payload.due_at and payload.available_from >= payload.due_at:
        raise FacultyAssessmentError("available_from must be before due_at")
    assignment = QuizAssignment(
        assignment_code=code,
        quiz_id=quiz.id,
        batch_id=batch.id,
        title=payload.title.strip(),
        available_from=payload.available_from,
        due_at=payload.due_at,
        attempts_allowed=payload.attempts_allowed,
        pass_percentage=payload.pass_percentage,
        shuffle_questions=payload.shuffle_questions,
        shuffle_options=payload.shuffle_options,
        status=payload.status,
        instructions=payload.instructions,
        created_by_user_id=created_by_user_id,
    )
    db.add(assignment)
    db.commit()
    db.refresh(assignment)
    return _assignment_out(db, assignment)


def update_assignment(
    db: Session, assignment_code: str, payload: AssignmentUpdateRequest
) -> AssignmentListItem:
    assignment = db.query(QuizAssignment).filter_by(assignment_code=assignment_code.strip()).first()
    if not assignment:
        raise FacultyAssessmentError("Assignment not found", status_code=404)
    data = payload.model_dump(exclude_unset=True)
    if "available_from" in data or "due_at" in data:
        available = data.get("available_from", assignment.available_from)
        due = data.get("due_at", assignment.due_at)
        if available and due and available >= due:
            raise FacultyAssessmentError("available_from must be before due_at")
    for field, value in data.items():
        setattr(assignment, field, value)
    assignment.updated_at = _utcnow()
    db.commit()
    db.refresh(assignment)
    return _assignment_out(db, assignment)


def publish_assignment(db: Session, assignment_code: str) -> AssignmentListItem:
    assignment = db.query(QuizAssignment).filter_by(assignment_code=assignment_code.strip()).first()
    if not assignment:
        raise FacultyAssessmentError("Assignment not found", status_code=404)
    if _active_question_count(db, assignment.quiz_id) == 0:
        raise FacultyAssessmentError(
            "Cannot publish assignment: quiz has zero active questions",
            status_code=409,
        )
    assignment.status = "published"
    assignment.updated_at = _utcnow()
    db.commit()
    db.refresh(assignment)
    return _assignment_out(db, assignment)


def close_assignment(db: Session, assignment_code: str) -> AssignmentListItem:
    assignment = db.query(QuizAssignment).filter_by(assignment_code=assignment_code.strip()).first()
    if not assignment:
        raise FacultyAssessmentError("Assignment not found", status_code=404)
    assignment.status = "closed"
    assignment.updated_at = _utcnow()
    db.commit()
    db.refresh(assignment)
    return _assignment_out(db, assignment)


def list_assigned_for_student(db: Session, user_id: int) -> list[AssignedQuizOut]:
    now = _utcnow()
    enrollments = (
        db.query(BatchEnrollment)
        .filter(BatchEnrollment.user_id == user_id, BatchEnrollment.status == "active")
        .all()
    )
    batch_ids = [e.batch_id for e in enrollments]
    if not batch_ids:
        return []
    assignments = (
        db.query(QuizAssignment)
        .filter(QuizAssignment.batch_id.in_(batch_ids), QuizAssignment.status == "published")
        .all()
    )
    out: list[AssignedQuizOut] = []
    for assignment in assignments:
        if assignment.available_from and assignment.available_from > now:
            continue
        if assignment.due_at and assignment.due_at < now:
            continue
        quiz = db.query(QuizCatalog).filter_by(id=assignment.quiz_id).first()
        batch = db.query(LearningBatch).filter_by(id=assignment.batch_id).first()
        if not quiz or not batch:
            continue
        out.append(
            AssignedQuizOut(
                assignment_code=assignment.assignment_code,
                quiz_code=quiz.slug,
                title=assignment.title or quiz.title,
                batch_code=batch.batch_code,
                available_from=assignment.available_from,
                due_at=assignment.due_at,
                attempts_allowed=assignment.attempts_allowed if assignment.attempts_allowed is not None else quiz.attempts_allowed,
                pass_percentage=assignment.pass_percentage if assignment.pass_percentage is not None else quiz.pass_percentage,
                instructions=assignment.instructions,
                difficulty=quiz.difficulty,
                estimated_time=quiz.estimated_time,
                question_count=_active_question_count(db, quiz.id),
            )
        )
    return out
