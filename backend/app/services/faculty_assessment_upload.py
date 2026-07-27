"""Faculty assessment upload template, preview (no domain writes), and commit."""

from __future__ import annotations

import hashlib
import io
import json
import secrets
from datetime import datetime, timezone
from typing import Any

import pandas as pd
from openpyxl import Workbook
from sqlalchemy.orm import Session

from app.models.models import (
    AdminImportJob,
    AdminImportRow,
    LearningBatch,
    QuizAssignment,
    QuizCatalog,
    QuizCatalogAttempt,
    QuizCatalogQuestion,
    User,
    UserRole,
)
from app.schemas.admin_assessments import (
    UploadCommitResponse,
    UploadForecast,
    UploadImpact,
    UploadKind,
    UploadPreviewResponse,
    UploadRowPreview,
)
from app.services.faculty_assessment_service import (
    FacultyAssessmentError,
    _correct_index_from_option,
    _estimated_time,
    _options_from_letters,
    _validate_question_fields,
    _validate_quiz_code,
)
from app.services.quiz_engine import split_pipe_list

TEMPLATE_ID = "codequest-faculty-upload-v1"
PAYLOAD_ENTITY_KEY = "__preview_payload__"

SHEET_KIND: dict[str, UploadKind] = {
    "quiz_catalog": "quiz_catalog",
    "quiz_questions": "quiz_questions",
    "quiz_assignments": "quiz_assignments",
}

CATALOG_COLUMNS = [
    "action",
    "quiz_code",
    "quiz_title",
    "description",
    "subject",
    "topic",
    "difficulty",
    "duration_minutes",
    "pass_percentage",
    "attempts_allowed",
    "shuffle_questions",
    "status",
    "existing_quiz_id",
    "notes",
]

QUESTION_COLUMNS = [
    "action",
    "quiz_code",
    "question_code",
    "question_order",
    "question_type",
    "question_title",
    "question_text",
    "option_a",
    "option_b",
    "option_c",
    "option_d",
    "option_e",
    "option_f",
    "correct_option",
    "answer_text",
    "acceptable_answers",
    "expected_output",
    "explanation",
    "marks",
    "code_snippet",
    "language",
    "topic",
    "difficulty",
    "existing_question_id",
]

ASSIGNMENT_COLUMNS = [
    "action",
    "assignment_code",
    "quiz_code",
    "batch_code",
    "assignment_title",
    "available_from",
    "due_at",
    "attempts_allowed",
    "pass_percentage",
    "shuffle_questions",
    "shuffle_options",
    "publish_status",
    "instructions",
    "existing_assignment_id",
    "faculty_email",
    "notes",
]

_HEADER_ALIASES = {
    "quiz_slug": "quiz_code",
    "order": "question_order",
    "title": "question_title",
    "prompt": "question_text",
    "answer": "answer_text",
    "options": "options_pipe",
    "correct_index": "correct_index",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _norm_header(value: Any) -> str:
    key = str(value or "").strip().lower().replace(" ", "_").replace("-", "_")
    while "__" in key:
        key = key.replace("__", "_")
    return _HEADER_ALIASES.get(key, key)


def _truthy(value: Any, default: bool = True) -> bool:
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return default
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "y"}:
        return True
    if text in {"0", "false", "no", "n"}:
        return False
    return default


def _cell(row: dict[str, Any], key: str) -> Any:
    value = row.get(key)
    if value is None or (isinstance(value, float) and pd.isna(value)):
        return None
    if isinstance(value, str):
        return value.strip()
    return value


def build_upload_template_xlsx() -> bytes:
    """Versioned template generated from frozen docs (physical XLSX missing locally)."""
    wb = Workbook()
    start = wb.active
    start.title = "START_HERE"
    start.append([TEMPLATE_ID])
    start.append(["Docs authoritative: docs/admin-ops/FACULTY_UPLOAD_SCHEMA.md"])
    start.append(["Sheets: Quiz_Catalog, Quiz_Questions, Quiz_Assignments"])

    catalog = wb.create_sheet("Quiz_Catalog")
    catalog.append(CATALOG_COLUMNS)
    questions = wb.create_sheet("Quiz_Questions")
    questions.append(QUESTION_COLUMNS)
    assignments = wb.create_sheet("Quiz_Assignments")
    assignments.append(ASSIGNMENT_COLUMNS)

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _checksum(raw: bytes) -> str:
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def _detect_kind(filename: str, frame_columns: list[str], sheet_name: str | None) -> UploadKind:
    if sheet_name:
        key = sheet_name.strip().lower().replace(" ", "_")
        if key in SHEET_KIND:
            return SHEET_KIND[key]
        if key == "quiz_catalog":
            return "quiz_catalog"
        if key.startswith("quiz_question"):
            return "quiz_questions"
        if key.startswith("quiz_assignment"):
            return "quiz_assignments"
    cols = set(frame_columns)
    if "assignment_code" in cols or "batch_code" in cols and "publish_status" in cols:
        return "quiz_assignments"
    if "question_code" in cols or "question_order" in cols or "question_type" in cols:
        return "quiz_questions"
    if "quiz_code" in cols or "quiz_slug" in cols:
        return "quiz_catalog"
    lower = filename.lower()
    if "assignment" in lower:
        return "quiz_assignments"
    if "question" in lower:
        return "quiz_questions"
    return "quiz_catalog"


def _read_frames(raw: bytes, filename: str) -> list[tuple[str | None, pd.DataFrame]]:
    lower = filename.lower()
    if lower.endswith(".csv"):
        frame = pd.read_csv(io.BytesIO(raw))
        frame.columns = [_norm_header(c) for c in frame.columns]
        return [(None, frame)]
    if lower.endswith(".xlsx") or lower.endswith(".xls"):
        book = pd.read_excel(io.BytesIO(raw), sheet_name=None)
        frames: list[tuple[str | None, pd.DataFrame]] = []
        for name, frame in book.items():
            if str(name).strip().upper() in {"START_HERE", "FIELD_DICTIONARY", "LISTS"}:
                continue
            if frame.empty and len(frame.columns) == 0:
                continue
            frame = frame.copy()
            frame.columns = [_norm_header(c) for c in frame.columns]
            frames.append((str(name), frame))
        if not frames:
            raise FacultyAssessmentError("Spreadsheet has no data sheets")
        return frames
    raise FacultyAssessmentError("Unsupported file type. Upload .csv or .xlsx")


def _legacy_options(row: dict[str, Any]) -> list[str]:
    options = _options_from_letters(row)
    if options:
        return options
    pipe = _cell(row, "options_pipe")
    if pipe:
        return split_pipe_list(str(pipe))
    return []


def _legacy_correct_index(row: dict[str, Any], options: list[str]) -> int | None:
    letter = _cell(row, "correct_option")
    if letter is not None:
        return _correct_index_from_option(str(letter), options)
    raw = _cell(row, "correct_index")
    if raw is None:
        return None
    try:
        index = int(raw)
    except (TypeError, ValueError) as exc:
        raise FacultyAssessmentError("correct_index must be an integer") from exc
    if index < 0 or index >= len(options):
        raise FacultyAssessmentError("correct_index out of range for options")
    return index


def _preview_catalog_row(db: Session, row: dict[str, Any], row_number: int) -> dict[str, Any]:
    action = str(_cell(row, "action") or "").strip().upper()
    if action not in {"CREATE", "UPDATE", "ARCHIVE", "DELETE", "RESTORE"}:
        return {"row_number": row_number, "action": action or "?", "status": "reject", "message": "invalid action", "payload": None}
    quiz_code_raw = _cell(row, "quiz_code")
    try:
        quiz_code = _validate_quiz_code(str(quiz_code_raw or ""))
    except FacultyAssessmentError as exc:
        return {"row_number": row_number, "action": action, "status": "reject", "message": exc.message, "payload": None}

    existing = db.query(QuizCatalog).filter_by(slug=quiz_code).first()
    entity_key = quiz_code
    if action == "CREATE":
        if existing:
            return {"row_number": row_number, "action": action, "status": "skip", "entity_key": entity_key, "message": "already exists", "payload": None}
        if not _cell(row, "quiz_title") or not _cell(row, "description") or _cell(row, "difficulty") is None or _cell(row, "duration_minutes") is None:
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "CREATE requires quiz_title, description, difficulty, duration_minutes", "payload": None}
        payload = {
            "action": action,
            "quiz_code": quiz_code,
            "title": str(_cell(row, "quiz_title")),
            "description": str(_cell(row, "description")),
            "subject": _cell(row, "subject"),
            "topic": _cell(row, "topic"),
            "difficulty": str(_cell(row, "difficulty") or "beginner"),
            "duration_minutes": int(_cell(row, "duration_minutes")),
            "pass_percentage": int(_cell(row, "pass_percentage") or 70),
            "attempts_allowed": int(_cell(row, "attempts_allowed")) if _cell(row, "attempts_allowed") is not None else None,
            "shuffle_questions": _truthy(_cell(row, "shuffle_questions"), True),
            "status": str(_cell(row, "status") or "draft").lower(),
        }
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}

    if not existing:
        return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "quiz not found", "payload": None}

    if action == "UPDATE":
        payload = {
            "action": action,
            "quiz_code": quiz_code,
            "title": _cell(row, "quiz_title"),
            "description": _cell(row, "description"),
            "subject": _cell(row, "subject"),
            "topic": _cell(row, "topic"),
            "difficulty": _cell(row, "difficulty"),
            "duration_minutes": int(_cell(row, "duration_minutes")) if _cell(row, "duration_minutes") is not None else None,
            "pass_percentage": int(_cell(row, "pass_percentage")) if _cell(row, "pass_percentage") is not None else None,
            "attempts_allowed": int(_cell(row, "attempts_allowed")) if _cell(row, "attempts_allowed") is not None else None,
            "shuffle_questions": _truthy(_cell(row, "shuffle_questions"), existing.shuffle_questions) if _cell(row, "shuffle_questions") is not None else None,
            "status": str(_cell(row, "status")).lower() if _cell(row, "status") is not None else None,
        }
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}

    if action == "ARCHIVE":
        if existing.status == "archived":
            return {"row_number": row_number, "action": action, "status": "skip", "entity_key": entity_key, "message": "already archived", "payload": None}
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "quiz_code": quiz_code}}

    if action == "RESTORE":
        if existing.status != "archived":
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "only archived quizzes can be restored", "payload": None}
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "quiz_code": quiz_code}}

    # DELETE
    attempts = db.query(QuizCatalogAttempt).filter_by(quiz_id=existing.id).count()
    assignments = db.query(QuizAssignment).filter_by(quiz_id=existing.id).count()
    if attempts or assignments:
        return {
            "row_number": row_number,
            "action": action,
            "status": "reject",
            "entity_key": entity_key,
            "message": "hard delete blocked; archive instead",
            "payload": None,
        }
    return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "quiz_code": quiz_code}}


def _preview_question_row(db: Session, row: dict[str, Any], row_number: int) -> dict[str, Any]:
    action = str(_cell(row, "action") or "CREATE").strip().upper()
    if action not in {"CREATE", "UPDATE", "DELETE", "RESTORE"}:
        return {"row_number": row_number, "action": action, "status": "reject", "message": "invalid action", "payload": None}
    try:
        quiz_code = _validate_quiz_code(str(_cell(row, "quiz_code") or ""))
    except FacultyAssessmentError as exc:
        return {"row_number": row_number, "action": action, "status": "reject", "message": exc.message, "payload": None}
    question_code = str(_cell(row, "question_code") or "").strip()
    if not question_code:
        return {"row_number": row_number, "action": action, "status": "reject", "message": "question_code is required", "payload": None}
    entity_key = f"{quiz_code}/{question_code}"
    quiz = db.query(QuizCatalog).filter_by(slug=quiz_code).first()
    existing_q = None
    if quiz:
        existing_q = (
            db.query(QuizCatalogQuestion)
            .filter_by(quiz_id=quiz.id, question_code=question_code)
            .first()
        )

    if action == "CREATE":
        if existing_q:
            return {"row_number": row_number, "action": action, "status": "skip", "entity_key": entity_key, "message": "question_code exists", "payload": None}
        try:
            options = _legacy_options(row)
            correct_index = _legacy_correct_index(row, options)
            acceptable = split_pipe_list(str(_cell(row, "acceptable_answers") or ""))
            answer = _cell(row, "answer_text")
            expected = _cell(row, "expected_output")
            qtype = _validate_question_fields(
                question_type=str(_cell(row, "question_type") or ""),
                options=options,
                correct_index=correct_index,
                answer=str(answer) if answer is not None else None,
                acceptable=acceptable,
                expected_output=str(expected) if expected is not None else None,
            )
            order = int(_cell(row, "question_order"))
            title = str(_cell(row, "question_title") or "")
            prompt = str(_cell(row, "question_text") or "")
            explanation = str(_cell(row, "explanation") or "")
            if not title or not prompt or not explanation:
                raise FacultyAssessmentError("question_title, question_text, explanation required")
        except (FacultyAssessmentError, TypeError, ValueError) as exc:
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": str(exc), "payload": None}
        payload = {
            "action": action,
            "quiz_code": quiz_code,
            "question_code": question_code,
            "order": order,
            "question_type": qtype,
            "title": title,
            "prompt": prompt,
            "explanation": explanation,
            "options": options,
            "correct_index": correct_index,
            "answer": str(answer) if answer is not None else None,
            "acceptable_answers": acceptable,
            "expected_output": str(expected) if expected is not None else None,
            "code_snippet": _cell(row, "code_snippet"),
            "language": _cell(row, "language"),
            "marks": int(_cell(row, "marks") or 1),
            "topic": _cell(row, "topic"),
            "difficulty": _cell(row, "difficulty"),
            "create_quiz_shell": quiz is None,
        }
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}

    if not quiz or not existing_q:
        return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "question not found", "payload": None}

    if action == "RESTORE":
        if existing_q.is_active:
            return {"row_number": row_number, "action": action, "status": "skip", "entity_key": entity_key, "message": "already active", "payload": None}
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "quiz_code": quiz_code, "question_code": question_code}}

    if action == "DELETE":
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "quiz_code": quiz_code, "question_code": question_code, "question_id": existing_q.id}}

    # UPDATE
    try:
        options = _legacy_options(row) if any(_cell(row, k) is not None for k in ("option_a", "options_pipe")) else (
            json.loads(existing_q.options_json) if existing_q.options_json else []
        )
        if _cell(row, "correct_option") is not None or _cell(row, "correct_index") is not None:
            correct_index = _legacy_correct_index(row, options)
        else:
            correct_index = existing_q.correct_index
        answer = _cell(row, "answer_text")
        acceptable = split_pipe_list(str(_cell(row, "acceptable_answers") or "")) if _cell(row, "acceptable_answers") is not None else (
            json.loads(existing_q.acceptable_answers_json) if existing_q.acceptable_answers_json else []
        )
        expected = _cell(row, "expected_output")
        qtype = _validate_question_fields(
            question_type=str(_cell(row, "question_type") or existing_q.question_type),
            options=options if options else (json.loads(existing_q.options_json) if existing_q.options_json else []),
            correct_index=correct_index,
            answer=str(answer) if answer is not None else existing_q.answer,
            acceptable=acceptable if _cell(row, "acceptable_answers") is not None else (
                json.loads(existing_q.acceptable_answers_json) if existing_q.acceptable_answers_json else []
            ),
            expected_output=str(expected) if expected is not None else existing_q.expected_output,
        )
    except FacultyAssessmentError as exc:
        return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": exc.message, "payload": None}
    payload = {
        "action": action,
        "quiz_code": quiz_code,
        "question_code": question_code,
        "question_id": existing_q.id,
        "order": int(_cell(row, "question_order")) if _cell(row, "question_order") is not None else existing_q.order,
        "question_type": qtype,
        "title": str(_cell(row, "question_title") or existing_q.title),
        "prompt": str(_cell(row, "question_text") or existing_q.prompt),
        "explanation": str(_cell(row, "explanation") or existing_q.explanation),
        "options": options if options else (json.loads(existing_q.options_json) if existing_q.options_json else []),
        "correct_index": correct_index,
        "answer": str(answer) if answer is not None else existing_q.answer,
        "acceptable_answers": acceptable if _cell(row, "acceptable_answers") is not None else (
            json.loads(existing_q.acceptable_answers_json) if existing_q.acceptable_answers_json else []
        ),
        "expected_output": str(expected) if expected is not None else existing_q.expected_output,
        "code_snippet": _cell(row, "code_snippet") if _cell(row, "code_snippet") is not None else existing_q.code_snippet,
        "language": _cell(row, "language") if _cell(row, "language") is not None else existing_q.language,
        "marks": int(_cell(row, "marks")) if _cell(row, "marks") is not None else existing_q.marks,
        "topic": _cell(row, "topic") if _cell(row, "topic") is not None else existing_q.topic,
        "difficulty": _cell(row, "difficulty") if _cell(row, "difficulty") is not None else existing_q.difficulty,
    }
    return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}


def _preview_assignment_row(db: Session, row: dict[str, Any], row_number: int) -> dict[str, Any]:
    action = str(_cell(row, "action") or "CREATE").strip().upper()
    if action not in {"CREATE", "UPDATE", "ARCHIVE", "DELETE"}:
        return {"row_number": row_number, "action": action, "status": "reject", "message": "invalid action", "payload": None}
    assignment_code = str(_cell(row, "assignment_code") or "").strip()
    if not assignment_code:
        return {"row_number": row_number, "action": action, "status": "reject", "message": "assignment_code required", "payload": None}
    entity_key = assignment_code
    existing = db.query(QuizAssignment).filter_by(assignment_code=assignment_code).first()
    if action == "CREATE":
        if existing:
            return {"row_number": row_number, "action": action, "status": "skip", "entity_key": entity_key, "message": "already exists", "payload": None}
        try:
            quiz_code = _validate_quiz_code(str(_cell(row, "quiz_code") or ""))
        except FacultyAssessmentError as exc:
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": exc.message, "payload": None}
        batch_code = str(_cell(row, "batch_code") or "").strip()
        title = str(_cell(row, "assignment_title") or "").strip()
        if not batch_code or not title:
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "batch_code and assignment_title required", "payload": None}
        if not db.query(QuizCatalog).filter_by(slug=quiz_code).first():
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "quiz_code not found", "payload": None}
        if not db.query(LearningBatch).filter_by(batch_code=batch_code).first():
            return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "batch_code not found", "payload": None}
        status = str(_cell(row, "publish_status") or "draft").strip().lower()
        payload = {
            "action": action,
            "assignment_code": assignment_code,
            "quiz_code": quiz_code,
            "batch_code": batch_code,
            "title": title,
            "available_from": str(_cell(row, "available_from")) if _cell(row, "available_from") is not None else None,
            "due_at": str(_cell(row, "due_at")) if _cell(row, "due_at") is not None else None,
            "attempts_allowed": int(_cell(row, "attempts_allowed")) if _cell(row, "attempts_allowed") is not None else None,
            "pass_percentage": int(_cell(row, "pass_percentage")) if _cell(row, "pass_percentage") is not None else None,
            "shuffle_questions": _truthy(_cell(row, "shuffle_questions"), True),
            "shuffle_options": _truthy(_cell(row, "shuffle_options"), True),
            "status": status,
            "instructions": _cell(row, "instructions"),
        }
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}

    if not existing:
        return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "assignment not found", "payload": None}
    if action == "ARCHIVE":
        return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": {"action": action, "assignment_code": assignment_code}}
    if action == "DELETE":
        return {"row_number": row_number, "action": action, "status": "reject", "entity_key": entity_key, "message": "assignment hard delete not allowed; archive instead", "payload": None}
    status = str(_cell(row, "publish_status")).strip().lower() if _cell(row, "publish_status") is not None else None
    payload = {
        "action": action,
        "assignment_code": assignment_code,
        "title": _cell(row, "assignment_title"),
        "available_from": str(_cell(row, "available_from")) if _cell(row, "available_from") is not None else None,
        "due_at": str(_cell(row, "due_at")) if _cell(row, "due_at") is not None else None,
        "attempts_allowed": int(_cell(row, "attempts_allowed")) if _cell(row, "attempts_allowed") is not None else None,
        "pass_percentage": int(_cell(row, "pass_percentage")) if _cell(row, "pass_percentage") is not None else None,
        "shuffle_questions": _truthy(_cell(row, "shuffle_questions"), existing.shuffle_questions) if _cell(row, "shuffle_questions") is not None else None,
        "shuffle_options": _truthy(_cell(row, "shuffle_options"), existing.shuffle_options) if _cell(row, "shuffle_options") is not None else None,
        "status": status,
        "instructions": _cell(row, "instructions"),
    }
    return {"row_number": row_number, "action": action, "status": "valid", "entity_key": entity_key, "message": None, "payload": payload}


def _forecast(rows: list[dict[str, Any]]) -> UploadForecast:
    forecast = UploadForecast()
    for row in rows:
        status = row["status"]
        action = row["action"]
        if status == "reject":
            forecast.reject += 1
        elif status == "skip":
            forecast.skip += 1
        elif action == "CREATE":
            forecast.insert += 1
        elif action == "UPDATE":
            forecast.update += 1
        elif action == "ARCHIVE":
            forecast.archive += 1
        elif action == "DELETE":
            forecast.delete += 1
        elif action == "RESTORE":
            forecast.update += 1
    return forecast


def preview_assessment_upload(
    db: Session, *, raw: bytes, filename: str, uploaded_by_user_id: int
) -> UploadPreviewResponse:
    frames = _read_frames(raw, filename)
    # Prefer first non-empty sheet; multi-sheet workbooks: first matching faculty sheet wins for v1.
    sheet_name, frame = frames[0]
    for name, candidate in frames:
        cols = [_norm_header(c) for c in candidate.columns]
        kind_guess = _detect_kind(filename, cols, name)
        if not candidate.empty:
            sheet_name, frame = name, candidate
            kind = kind_guess
            break
    else:
        kind = _detect_kind(filename, list(frame.columns), sheet_name)

    if frame.empty:
        raise FacultyAssessmentError("Spreadsheet is empty")

    preview_rows: list[dict[str, Any]] = []
    for index, record in enumerate(frame.to_dict(orient="records"), start=2):
        cleaned = {k: (None if isinstance(v, float) and pd.isna(v) else v) for k, v in record.items()}
        if kind == "quiz_catalog":
            preview_rows.append(_preview_catalog_row(db, cleaned, index))
        elif kind == "quiz_questions":
            preview_rows.append(_preview_question_row(db, cleaned, index))
        else:
            preview_rows.append(_preview_assignment_row(db, cleaned, index))

    forecast = _forecast(preview_rows)
    quizzes = {r["entity_key"].split("/")[0] for r in preview_rows if r.get("entity_key")}
    questions = {r["entity_key"] for r in preview_rows if r.get("entity_key") and "/" in str(r.get("entity_key"))}
    assignments = {r["entity_key"] for r in preview_rows if kind == "quiz_assignments" and r.get("entity_key")}
    impact = UploadImpact(
        quizzes_touched=len(quizzes),
        questions_touched=len(questions),
        assignments_touched=len(assignments),
    )

    token = secrets.token_urlsafe(24)
    checksum = _checksum(raw)
    job = AdminImportJob(
        kind=kind,
        phase="preview",
        status="ready",
        source_filename=filename,
        checksum=checksum,
        preview_token=token,
        uploaded_by_user_id=uploaded_by_user_id,
        inserted_count=forecast.insert,
        updated_count=forecast.update,
        skipped_count=forecast.skip,
        rejected_count=forecast.reject,
        archived_count=forecast.archive,
        deleted_count=forecast.delete,
        started_at=_utcnow(),
        completed_at=_utcnow(),
    )
    db.add(job)
    db.flush()

    durable_payload = [r for r in preview_rows if r.get("payload") is not None]
    db.add(
        AdminImportRow(
            job_id=job.id,
            row_number=0,
            row_status="payload",
            message=json.dumps(durable_payload),
            entity_key=PAYLOAD_ENTITY_KEY,
        )
    )
    for row in preview_rows:
        db.add(
            AdminImportRow(
                job_id=job.id,
                row_number=row["row_number"],
                row_status=row["status"],
                message=row.get("message"),
                entity_key=row.get("entity_key"),
            )
        )
    # Preview must not write durable domain rows; audit rows only.
    db.commit()

    return UploadPreviewResponse(
        preview_token=token,
        checksum=checksum,
        kind=kind,
        forecast=forecast,
        impact=impact,
        rows=[
            UploadRowPreview(
                row_number=r["row_number"],
                action=r["action"],
                status=r["status"],
                entity_key=r.get("entity_key"),
                message=r.get("message"),
            )
            for r in preview_rows
        ],
        errors=[{"row": r["row_number"], "detail": r["message"]} for r in preview_rows if r["status"] == "reject"],
    )


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return pd.to_datetime(text).to_pydatetime().replace(tzinfo=None)


def _apply_catalog(db: Session, payload: dict[str, Any]) -> str:
    action = payload["action"]
    quiz = db.query(QuizCatalog).filter_by(slug=payload["quiz_code"]).first()
    if action == "CREATE":
        db.add(
            QuizCatalog(
                slug=payload["quiz_code"],
                title=payload["title"],
                description=payload["description"],
                difficulty=payload["difficulty"],
                estimated_time=_estimated_time(payload["duration_minutes"]),
                subject=payload.get("subject"),
                topic=payload.get("topic"),
                duration_minutes=payload["duration_minutes"],
                pass_percentage=payload.get("pass_percentage") or 70,
                attempts_allowed=payload.get("attempts_allowed"),
                shuffle_questions=payload.get("shuffle_questions", True),
                status=payload.get("status") or "draft",
            )
        )
        return "inserted"
    assert quiz is not None
    if action == "UPDATE":
        for key, attr in (
            ("title", "title"),
            ("description", "description"),
            ("subject", "subject"),
            ("topic", "topic"),
            ("difficulty", "difficulty"),
            ("duration_minutes", "duration_minutes"),
            ("pass_percentage", "pass_percentage"),
            ("attempts_allowed", "attempts_allowed"),
            ("shuffle_questions", "shuffle_questions"),
            ("status", "status"),
        ):
            if payload.get(key) is not None:
                setattr(quiz, attr, payload[key])
        if payload.get("duration_minutes") is not None:
            quiz.estimated_time = _estimated_time(payload["duration_minutes"])
        quiz.updated_at = _utcnow()
        return "updated"
    if action == "ARCHIVE":
        quiz.status = "archived"
        quiz.archived_at = _utcnow()
        quiz.updated_at = _utcnow()
        return "archived"
    if action == "RESTORE":
        quiz.status = "draft"
        quiz.archived_at = None
        quiz.updated_at = _utcnow()
        return "updated"
    if action == "DELETE":
        db.delete(quiz)
        return "deleted"
    return "skipped"


def _ensure_quiz_shell(db: Session, quiz_code: str) -> QuizCatalog:
    quiz = db.query(QuizCatalog).filter_by(slug=quiz_code).first()
    if quiz:
        return quiz
    quiz = QuizCatalog(
        slug=quiz_code,
        title=quiz_code.replace("-", " ").title(),
        description=f"Imported quiz shell for {quiz_code}",
        difficulty="beginner",
        estimated_time="10 min",
        duration_minutes=10,
        status="draft",
    )
    db.add(quiz)
    db.flush()
    return quiz


def _apply_question(db: Session, payload: dict[str, Any]) -> str:
    action = payload["action"]
    quiz = _ensure_quiz_shell(db, payload["quiz_code"]) if action == "CREATE" else db.query(QuizCatalog).filter_by(slug=payload["quiz_code"]).one()
    if action == "CREATE":
        db.add(
            QuizCatalogQuestion(
                quiz_id=quiz.id,
                question_code=payload["question_code"],
                order=payload["order"],
                question_type=payload["question_type"],
                title=payload["title"],
                prompt=payload["prompt"],
                explanation=payload["explanation"],
                options_json=json.dumps(payload["options"]) if payload.get("options") else None,
                correct_index=payload.get("correct_index"),
                answer=payload.get("answer"),
                acceptable_answers_json=json.dumps(payload["acceptable_answers"]) if payload.get("acceptable_answers") else None,
                expected_output=payload.get("expected_output"),
                code_snippet=payload.get("code_snippet"),
                language=payload.get("language"),
                marks=payload.get("marks") or 1,
                topic=payload.get("topic"),
                difficulty=payload.get("difficulty"),
                is_active=True,
            )
        )
        quiz.updated_at = _utcnow()
        return "inserted"
    question = db.query(QuizCatalogQuestion).filter_by(id=payload["question_id"]).one()
    if action == "RESTORE":
        question.is_active = True
        question.updated_at = _utcnow()
        return "updated"
    if action == "DELETE":
        attempts = db.query(QuizCatalogAttempt).filter_by(quiz_id=quiz.id).count()
        if attempts:
            question.is_active = False
            question.updated_at = _utcnow()
            return "archived"
        db.delete(question)
        return "deleted"
    question.order = payload["order"]
    question.question_type = payload["question_type"]
    question.title = payload["title"]
    question.prompt = payload["prompt"]
    question.explanation = payload["explanation"]
    question.options_json = json.dumps(payload["options"]) if payload.get("options") else None
    question.correct_index = payload.get("correct_index")
    question.answer = payload.get("answer")
    question.acceptable_answers_json = json.dumps(payload["acceptable_answers"]) if payload.get("acceptable_answers") else None
    question.expected_output = payload.get("expected_output")
    question.code_snippet = payload.get("code_snippet")
    question.language = payload.get("language")
    question.marks = payload.get("marks") or 1
    question.topic = payload.get("topic")
    question.difficulty = payload.get("difficulty")
    question.updated_at = _utcnow()
    quiz.updated_at = _utcnow()
    return "updated"


def _apply_assignment(db: Session, payload: dict[str, Any], *, actor: User) -> str:
    action = payload["action"]
    if action == "CREATE":
        quiz = db.query(QuizCatalog).filter_by(slug=payload["quiz_code"]).one()
        batch = db.query(LearningBatch).filter_by(batch_code=payload["batch_code"]).one()
        db.add(
            QuizAssignment(
                assignment_code=payload["assignment_code"],
                quiz_id=quiz.id,
                batch_id=batch.id,
                title=payload["title"],
                available_from=_parse_dt(payload.get("available_from")),
                due_at=_parse_dt(payload.get("due_at")),
                attempts_allowed=payload.get("attempts_allowed"),
                pass_percentage=payload.get("pass_percentage"),
                shuffle_questions=payload.get("shuffle_questions", True),
                shuffle_options=payload.get("shuffle_options", True),
                status=payload.get("status") or "draft",
                instructions=payload.get("instructions"),
                created_by_user_id=actor.id,
            )
        )
        return "inserted"
    assignment = db.query(QuizAssignment).filter_by(assignment_code=payload["assignment_code"]).one()
    if action == "ARCHIVE":
        assignment.status = "archived"
        assignment.updated_at = _utcnow()
        return "archived"
    for key in ("title", "attempts_allowed", "pass_percentage", "shuffle_questions", "shuffle_options", "status", "instructions"):
        if payload.get(key) is not None:
            setattr(assignment, key, payload[key])
    if payload.get("available_from") is not None:
        assignment.available_from = _parse_dt(payload.get("available_from"))
    if payload.get("due_at") is not None:
        assignment.due_at = _parse_dt(payload.get("due_at"))
    assignment.updated_at = _utcnow()
    return "updated"


def commit_assessment_upload(
    db: Session,
    *,
    preview_token: str,
    actor: User,
) -> UploadCommitResponse:
    preview_job = (
        db.query(AdminImportJob)
        .filter_by(preview_token=preview_token, phase="preview")
        .order_by(AdminImportJob.id.desc())
        .first()
    )
    if not preview_job:
        raise FacultyAssessmentError("Invalid or unknown preview_token", status_code=404)

    prior = (
        db.query(AdminImportJob)
        .filter_by(preview_job_id=preview_job.id, phase="commit", status="committed")
        .first()
    )
    if prior:
        return UploadCommitResponse(
            import_job_id=prior.id,
            kind=preview_job.kind,  # type: ignore[arg-type]
            inserted=prior.inserted_count,
            updated=prior.updated_count,
            skipped=prior.skipped_count,
            rejected=prior.rejected_count,
            archived=prior.archived_count,
            deleted=prior.deleted_count,
        )

    payload_row = (
        db.query(AdminImportRow)
        .filter_by(job_id=preview_job.id, entity_key=PAYLOAD_ENTITY_KEY)
        .first()
    )
    if not payload_row or not payload_row.message:
        raise FacultyAssessmentError("Preview payload missing; run preview again", status_code=409)
    actions: list[dict[str, Any]] = json.loads(payload_row.message)

    destructive = any(a.get("action") == "DELETE" for a in actions)
    if destructive and actor.role != UserRole.SUPER_ADMIN:
        raise FacultyAssessmentError(
            "Destructive workbook DELETE requires super_admin",
            status_code=403,
        )

    counters = {"inserted": 0, "updated": 0, "skipped": 0, "rejected": 0, "archived": 0, "deleted": 0}
    commit_job = AdminImportJob(
        kind=preview_job.kind,
        phase="commit",
        status="running",
        source_filename=preview_job.source_filename,
        checksum=preview_job.checksum,
        preview_token=preview_token,
        uploaded_by_user_id=actor.id,
        preview_job_id=preview_job.id,
        started_at=_utcnow(),
    )
    db.add(commit_job)
    db.flush()

    try:
        for item in actions:
            payload = item["payload"]
            if preview_job.kind == "quiz_catalog":
                result = _apply_catalog(db, payload)
            elif preview_job.kind == "quiz_questions":
                result = _apply_question(db, payload)
            else:
                result = _apply_assignment(db, payload, actor=actor)
            counters[result if result in counters else "skipped"] += 1
            db.add(
                AdminImportRow(
                    job_id=commit_job.id,
                    row_number=item["row_number"],
                    row_status=result,
                    entity_key=item.get("entity_key"),
                    message=None,
                )
            )

        counters["skipped"] += preview_job.skipped_count
        counters["rejected"] += preview_job.rejected_count
        commit_job.inserted_count = counters["inserted"]
        commit_job.updated_count = counters["updated"]
        commit_job.skipped_count = counters["skipped"]
        commit_job.rejected_count = counters["rejected"]
        commit_job.archived_count = counters["archived"]
        commit_job.deleted_count = counters["deleted"]
        commit_job.status = "committed"
        commit_job.completed_at = _utcnow()
        db.commit()
    except FacultyAssessmentError:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise FacultyAssessmentError(f"Commit failed: {exc}", status_code=500) from exc

    return UploadCommitResponse(
        import_job_id=commit_job.id,
        kind=preview_job.kind,  # type: ignore[arg-type]
        inserted=counters["inserted"],
        updated=counters["updated"],
        skipped=counters["skipped"],
        rejected=counters["rejected"],
        archived=counters["archived"],
        deleted=counters["deleted"],
        errors=[],
    )
