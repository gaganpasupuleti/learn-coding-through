"""Faculty assessment admin APIs — QuizCatalog stack only (no QuizPack)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.core.database import get_db
from app.models.models import AdminActivityLog, User
from app.schemas.admin_assessments import (
    AssignmentCreateRequest,
    AssignmentListItem,
    AssignmentUpdateRequest,
    DeleteImpactOut,
    QuestionAdminOut,
    QuestionCreateRequest,
    QuestionReorderRequest,
    QuestionUpdateRequest,
    QuizCreateRequest,
    QuizDetailOut,
    QuizDuplicateRequest,
    QuizListItem,
    QuizUpdateRequest,
    UploadCommitRequest,
    UploadCommitResponse,
    UploadPreviewResponse,
)
from app.services import faculty_assessment_service as svc
from app.services.faculty_assessment_service import FacultyAssessmentError
from app.services.faculty_assessment_upload import (
    TEMPLATE_ID,
    build_upload_template_xlsx,
    commit_assessment_upload,
    preview_assessment_upload,
)

router = APIRouter(prefix="/admin/assessments", tags=["Admin Assessments"])


def _raise(exc: FacultyAssessmentError) -> None:
    detail: object = exc.message
    if exc.payload:
        detail = {"detail": exc.message, **exc.payload}
    raise HTTPException(status_code=exc.status_code, detail=detail)


def _log(db: Session, admin_user_id: int, action: str, details: str | None = None) -> None:
    db.add(
        AdminActivityLog(
            admin_user_id=admin_user_id,
            action=action,
            details=details,
        )
    )


@router.get("/quizzes", response_model=list[QuizListItem])
def list_quizzes(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    return svc.list_quizzes(db)


@router.get("/quizzes/{quiz_code}", response_model=QuizDetailOut)
def get_quiz(quiz_code: str, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    try:
        return svc.get_quiz_detail(db, quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)


@router.post("/quizzes", response_model=QuizDetailOut)
def create_quiz(
    payload: QuizCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.create_quiz(db, payload)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_created", details=result.quiz_code)
    db.commit()
    return result


@router.patch("/quizzes/{quiz_code}", response_model=QuizDetailOut)
def update_quiz(
    quiz_code: str,
    payload: QuizUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.update_quiz(db, quiz_code, payload)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_updated", details=result.quiz_code)
    db.commit()
    return result


@router.post("/quizzes/{quiz_code}/duplicate", response_model=QuizDetailOut)
def duplicate_quiz(
    quiz_code: str,
    payload: QuizDuplicateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.duplicate_quiz(db, quiz_code, payload.new_quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_duplicated", details=f"{quiz_code}->{result.quiz_code}")
    db.commit()
    return result


@router.post("/quizzes/{quiz_code}/archive", response_model=QuizDetailOut)
def archive_quiz(
    quiz_code: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.archive_quiz(db, quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_archived", details=quiz_code)
    db.commit()
    return result


@router.post("/quizzes/{quiz_code}/restore", response_model=QuizDetailOut)
def restore_quiz(
    quiz_code: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.restore_quiz(db, quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_restored", details=quiz_code)
    db.commit()
    return result


@router.get("/quizzes/{quiz_code}/delete-impact", response_model=DeleteImpactOut)
def quiz_delete_impact(
    quiz_code: str, db: Session = Depends(get_db), _: User = Depends(require_admin)
):
    try:
        return svc.delete_impact(db, quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)


@router.delete("/quizzes/{quiz_code}")
def delete_quiz(
    quiz_code: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        svc.delete_quiz(db, quiz_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_quiz_deleted", details=quiz_code)
    db.commit()
    return {"deleted": True, "quiz_code": quiz_code}


@router.post("/quizzes/{quiz_code}/questions", response_model=QuestionAdminOut)
def create_question(
    quiz_code: str,
    payload: QuestionCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.create_question(db, quiz_code, payload)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_question_created", details=f"{quiz_code}/{result.question_code}")
    db.commit()
    return result


@router.patch("/questions/{question_id}", response_model=QuestionAdminOut)
def update_question(
    question_id: int,
    payload: QuestionUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.update_question(db, question_id, payload)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_question_updated", details=str(question_id))
    db.commit()
    return result


@router.post("/questions/{question_id}/duplicate", response_model=QuestionAdminOut)
def duplicate_question(
    question_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.duplicate_question(db, question_id)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_question_duplicated", details=str(question_id))
    db.commit()
    return result


@router.delete("/questions/{question_id}")
def delete_question(
    question_id: int,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.delete_question(db, question_id)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_question_deleted", details=str(question_id))
    db.commit()
    return result


@router.put("/quizzes/{quiz_code}/questions/reorder", response_model=list[QuestionAdminOut])
def reorder_questions(
    quiz_code: str,
    payload: QuestionReorderRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.reorder_questions(db, quiz_code, payload.question_codes)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_questions_reordered", details=quiz_code)
    db.commit()
    return result


@router.get("/upload/template")
def download_upload_template(_: User = Depends(require_admin)):
    content = build_upload_template_xlsx()
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{TEMPLATE_ID}.xlsx"',
            "X-Template-Id": TEMPLATE_ID,
        },
    )


@router.post("/upload/preview", response_model=UploadPreviewResponse)
async def upload_preview(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    raw = await file.read()
    filename = file.filename or "upload.xlsx"
    try:
        return preview_assessment_upload(
            db, raw=raw, filename=filename, uploaded_by_user_id=admin_user.id
        )
    except FacultyAssessmentError as exc:
        _raise(exc)


@router.post("/upload/commit", response_model=UploadCommitResponse)
def upload_commit(
    payload: UploadCommitRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = commit_assessment_upload(db, preview_token=payload.preview_token, actor=admin_user)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_upload_committed", details=f"job={result.import_job_id}")
    db.commit()
    return result


@router.get("/assignments", response_model=list[AssignmentListItem])
def list_assignments(
    quiz_code: str | None = Query(default=None),
    batch_code: str | None = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    try:
        return svc.list_assignments(db, quiz_code=quiz_code, batch_code=batch_code)
    except FacultyAssessmentError as exc:
        _raise(exc)


@router.post("/assignments", response_model=AssignmentListItem)
def create_assignment(
    payload: AssignmentCreateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.create_assignment(db, payload, created_by_user_id=admin_user.id)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_assignment_created", details=result.assignment_code)
    db.commit()
    return result


@router.patch("/assignments/{assignment_code}", response_model=AssignmentListItem)
def update_assignment(
    assignment_code: str,
    payload: AssignmentUpdateRequest,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.update_assignment(db, assignment_code, payload)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_assignment_updated", details=assignment_code)
    db.commit()
    return result


@router.post("/assignments/{assignment_code}/publish", response_model=AssignmentListItem)
def publish_assignment(
    assignment_code: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.publish_assignment(db, assignment_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_assignment_published", details=assignment_code)
    db.commit()
    return result


@router.post("/assignments/{assignment_code}/close", response_model=AssignmentListItem)
def close_assignment(
    assignment_code: str,
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin),
):
    try:
        result = svc.close_assignment(db, assignment_code)
    except FacultyAssessmentError as exc:
        _raise(exc)
    _log(db, admin_user.id, "assessment_assignment_closed", details=assignment_code)
    db.commit()
    return result
