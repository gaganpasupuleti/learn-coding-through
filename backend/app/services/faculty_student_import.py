"""Faculty Student_Batch_Upload preview/commit with tags and post-commit invites."""

from __future__ import annotations

import logging
import secrets
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.models import (
    BatchEnrollment,
    EnrollmentRole,
    LearningBatch,
    Role,
    StudentTag,
    StudentTagLink,
    User,
    UserRole,
)
from app.schemas.faculty_batch_roster import (
    FacultyImportCommitResponse,
    FacultyImportPreviewResponse,
    ImportForecast,
    ImportRowError,
    ImportRowResult,
)
from app.services.email_brevo import brevo_configured, send_brevo_email
from app.services.faculty_batch_import import sync_seats_filled
from app.services.faculty_import_common import (
    add_import_row,
    create_import_job,
    load_preview_job,
    new_preview_token,
    normalize_email,
    parse_bool,
    parse_tabular_file,
    parse_tag_list,
    sha256_hex,
    slugify_code,
)

logger = logging.getLogger(__name__)

KIND = "student_batch"
STUDENT_ACTIONS = frozenset({"CREATE", "UPDATE"})


@dataclass
class ValidatedStudentRow:
    row_number: int
    action: str
    status: str
    entity_key: str | None = None
    message: str | None = None
    forecast_bucket: str = "reject"
    payload: dict[str, Any] | None = None


def _resolve_role_id(db: Session, selected_role_code: str | None) -> tuple[int | None, str | None]:
    if not selected_role_code:
        return None, None
    code = selected_role_code.strip()
    if not code:
        return None, None
    # Role table has name (no slug); accept numeric id or name / slugified name.
    if code.isdigit():
        role = db.query(Role).filter(Role.id == int(code)).first()
        if role is None:
            return None, f"Unknown selected_role_code: {code}"
        return role.id, None
    slug = slugify_code(code)
    roles = db.query(Role).all()
    for role in roles:
        if slugify_code(role.name) == slug or role.name.strip().lower() == code.lower():
            return role.id, None
    return None, f"Unknown selected_role_code: {code}"


def _resolve_batch(db: Session, batch_code: str) -> LearningBatch | None:
    code = slugify_code(batch_code) if batch_code else ""
    if not code:
        return None
    return db.query(LearningBatch).filter(LearningBatch.batch_code == code).first()


def _upsert_tags(db: Session, user: User, labels: list[str]) -> None:
    for label in labels:
        slug = slugify_code(label, "tag")
        tag = db.query(StudentTag).filter(StudentTag.slug == slug).first()
        if tag is None:
            tag = StudentTag(slug=slug, label=label.strip())
            db.add(tag)
            db.flush()
        link = (
            db.query(StudentTagLink)
            .filter(StudentTagLink.user_id == user.id, StudentTagLink.tag_id == tag.id)
            .first()
        )
        if link is None:
            db.add(StudentTagLink(user_id=user.id, tag_id=tag.id))


def _validate_rows(db: Session, rows: list[dict[str, str]]) -> list[ValidatedStudentRow]:
    validated: list[ValidatedStudentRow] = []
    seen_keys: set[str] = set()

    for idx, row in enumerate(rows, start=2):
        action = (row.get("action") or "CREATE").strip().upper() or "CREATE"
        email = normalize_email(row.get("email"))
        batch_code_raw = (row.get("batch_code") or "").strip()
        batch_code = slugify_code(batch_code_raw) if batch_code_raw else ""
        entity_key = f"{email}+{batch_code}" if email and batch_code else f"row-{idx}"
        errors: list[str] = []

        if action not in STUDENT_ACTIONS:
            errors.append("action must be CREATE or UPDATE")
        if not email or "@" not in email or "." not in email.split("@")[-1]:
            errors.append("email is required and must be valid")
        if not batch_code:
            errors.append("batch_code is required")
        batch = _resolve_batch(db, batch_code) if batch_code else None
        if batch_code and batch is None:
            errors.append(f"Unknown batch_code: {batch_code_raw}")
        if entity_key in seen_keys:
            errors.append("Duplicate email+batch_code in upload")
        if email and batch_code:
            seen_keys.add(entity_key)

        existing_user = db.query(User).filter(func.lower(User.email) == email).first() if email else None
        if action == "CREATE" and not existing_user and not (row.get("full_name") or "").strip():
            errors.append("full_name is required on CREATE for new users")

        enrollment_role_raw = (row.get("enrollment_role") or "student").strip().lower() or "student"
        if enrollment_role_raw not in {"student", "faculty"}:
            errors.append("enrollment_role must be student or faculty")

        role_id, role_err = _resolve_role_id(db, (row.get("selected_role_code") or "").strip() or None)
        if role_err:
            errors.append(role_err)

        send_invite = parse_bool(row.get("send_invite"), default=False)
        if send_invite is None:
            errors.append("send_invite must be true/false/yes/no")
            send_invite = False

        is_active_raw = row.get("is_active")
        is_active = True
        if (is_active_raw or "").strip() != "":
            parsed = parse_bool(is_active_raw, default=True)
            if parsed is None:
                errors.append("is_active must be true/false/yes/no")
            else:
                is_active = parsed

        tags = parse_tag_list(row.get("student_tags"))

        if errors:
            validated.append(
                ValidatedStudentRow(
                    row_number=idx,
                    action=action,
                    status="reject",
                    entity_key=entity_key,
                    message="; ".join(errors),
                    forecast_bucket="reject",
                )
            )
            continue

        assert batch is not None
        enrollment = None
        if existing_user:
            enrollment = (
                db.query(BatchEnrollment)
                .filter(
                    BatchEnrollment.batch_id == batch.id,
                    BatchEnrollment.user_id == existing_user.id,
                )
                .first()
            )

        # Idempotent unchanged detection
        if existing_user and enrollment:
            unchanged = True
            full_name = (row.get("full_name") or "").strip()
            if full_name and full_name != existing_user.full_name:
                unchanged = False
            cohort = (row.get("cohort_name") or "").strip()
            if cohort and cohort != (existing_user.cohort_name or ""):
                unchanged = False
            college = (row.get("college_info") or "").strip()
            if college and college != (enrollment.college_info or ""):
                unchanged = False
            year = (row.get("year_or_grad") or "").strip()
            if year and year != (enrollment.year_or_grad or ""):
                unchanged = False
            if role_id is not None and role_id != existing_user.selected_role_id:
                unchanged = False
            if tags:
                existing_slugs = {
                    link.tag.slug
                    for link in db.query(StudentTagLink)
                    .filter(StudentTagLink.user_id == existing_user.id)
                    .all()
                    if link.tag is not None
                }
                wanted = {slugify_code(label, "tag") for label in tags}
                if not wanted.issubset(existing_slugs):
                    unchanged = False
            if enrollment_role_raw != enrollment.enrollment_role.value:
                unchanged = False
            if is_active != existing_user.is_active:
                unchanged = False
            if send_invite:
                unchanged = False
            if unchanged:
                validated.append(
                    ValidatedStudentRow(
                        row_number=idx,
                        action=action,
                        status="skip",
                        entity_key=entity_key,
                        message="unchanged",
                        forecast_bucket="skip",
                        payload={
                            "email": email,
                            "batch_id": batch.id,
                            "batch_code": batch.batch_code,
                            "user_id": existing_user.id,
                            "enrollment_id": enrollment.id,
                        },
                    )
                )
                continue

        forecast = "insert" if (existing_user is None or enrollment is None) else "update"
        validated.append(
            ValidatedStudentRow(
                row_number=idx,
                action=action,
                status="valid",
                entity_key=entity_key,
                forecast_bucket=forecast,
                payload={
                    "email": email,
                    "full_name": (row.get("full_name") or "").strip()
                    or (existing_user.full_name if existing_user else ""),
                    "batch_id": batch.id,
                    "batch_code": batch.batch_code,
                    "batch_name": batch.name,
                    "cohort_name": (row.get("cohort_name") or "").strip() or None,
                    "enrollment_role": enrollment_role_raw,
                    "college_info": (row.get("college_info") or "").strip() or None,
                    "year_or_grad": (row.get("year_or_grad") or "").strip() or None,
                    "selected_role_id": role_id,
                    "student_tags": tags,
                    "send_invite": bool(send_invite),
                    "is_active": is_active,
                    "existing_user_id": existing_user.id if existing_user else None,
                    "existing_enrollment_id": enrollment.id if enrollment else None,
                },
            )
        )

    return validated


def _forecast(validated: list[ValidatedStudentRow]) -> ImportForecast:
    counts = ImportForecast()
    for row in validated:
        if row.forecast_bucket == "insert":
            counts.insert += 1
        elif row.forecast_bucket == "update":
            counts.update += 1
        elif row.forecast_bucket == "skip":
            counts.skip += 1
        else:
            counts.reject += 1
    return counts


def _row_results(validated: list[ValidatedStudentRow]) -> list[ImportRowResult]:
    return [
        ImportRowResult(
            row_number=row.row_number,
            action=row.action,
            status=row.status,
            entity_key=row.entity_key,
            message=row.message,
        )
        for row in validated
    ]


def _errors(validated: list[ValidatedStudentRow]) -> list[ImportRowError]:
    return [
        ImportRowError(row=row.row_number, detail=row.message or "rejected")
        for row in validated
        if row.status == "reject"
    ]


def preview_student_import(
    db: Session,
    *,
    raw: bytes,
    filename: str,
    uploaded_by_user_id: int,
) -> FacultyImportPreviewResponse:
    # parse_tabular_file rejects password columns for the whole file
    _, rows = parse_tabular_file(raw, filename)
    validated = _validate_rows(db, rows)
    forecast = _forecast(validated)
    checksum = sha256_hex(raw)
    token = new_preview_token()
    job = create_import_job(
        db,
        kind=KIND,
        phase="preview",
        status="preview_ready",
        uploaded_by_user_id=uploaded_by_user_id,
        source_filename=filename,
        checksum=checksum,
        preview_token=token,
        inserted=forecast.insert,
        updated=forecast.update,
        skipped=forecast.skip,
        rejected=forecast.reject,
    )
    for row in validated:
        add_import_row(
            db,
            job,
            row_number=row.row_number,
            row_status=row.status,
            message=row.message,
            entity_key=row.entity_key,
            raw_reference=row.action,
        )
    db.commit()
    return FacultyImportPreviewResponse(
        preview_token=token,
        checksum=checksum,
        kind=KIND,
        forecast=forecast,
        impact={
            "users_touched": forecast.insert + forecast.update,
            "enrollments_touched": forecast.insert + forecast.update,
        },
        rows=_row_results(validated),
        errors=_errors(validated),
    )


def _send_invite_email(email: str, full_name: str) -> bool:
    if not brevo_configured():
        return False
    subject = "You're invited to Code Quest"
    text = (
        f"Hi {full_name},\n\n"
        "Your Code Quest account has been created. Sign in with Google or use "
        "password reset to set a password, then join your enrolled batch.\n\n"
        "— Code Quest"
    )
    html = f"<p>Hi {full_name},</p><p>{text.replace(chr(10), '<br/>')}</p>"
    try:
        sent, failed = send_brevo_email(
            to_addrs=[email],
            subject=subject,
            html_body=html,
            text_body=text,
        )
        return sent > 0 and not failed
    except Exception:
        logger.exception("Invite email failed for %s", email)
        return False


def commit_student_import(
    db: Session,
    *,
    raw: bytes,
    filename: str,
    preview_token: str,
    uploaded_by: User,
) -> FacultyImportCommitResponse:
    if uploaded_by.role != UserRole.SUPER_ADMIN:
        raise PermissionError("Student import commit requires super_admin")

    preview_job = load_preview_job(db, preview_token, KIND)
    checksum = sha256_hex(raw)
    if preview_job.checksum and preview_job.checksum != checksum:
        raise ValueError("Uploaded file does not match preview checksum")

    _, rows = parse_tabular_file(raw, filename)
    validated = _validate_rows(db, rows)

    inserted = updated = skipped = rejected = 0
    invites_queued = invites_sent = invites_failed = 0
    results: list[ImportRowResult] = []
    errors: list[ImportRowError] = []
    touched_batch_ids: set[int] = set()
    invite_queue: list[tuple[str, str]] = []
    enrollment_ids: list[int] = []

    for row in validated:
        if row.status == "reject":
            rejected += 1
            results.append(
                ImportRowResult(
                    row_number=row.row_number,
                    action=row.action,
                    status="reject",
                    entity_key=row.entity_key,
                    message=row.message,
                )
            )
            errors.append(ImportRowError(row=row.row_number, detail=row.message or "rejected"))
            continue
        if row.status == "skip":
            skipped += 1
            results.append(
                ImportRowResult(
                    row_number=row.row_number,
                    action=row.action,
                    status="skip",
                    entity_key=row.entity_key,
                    message=row.message,
                )
            )
            continue

        assert row.payload is not None
        payload = row.payload
        email = payload["email"]
        user = db.query(User).filter(func.lower(User.email) == email).first()
        created_user = False
        if user is None:
            user = User(
                email=email,
                full_name=payload["full_name"],
                password_hash=get_password_hash(secrets.token_urlsafe(32)),
                role=UserRole.STUDENT,
                is_active=bool(payload["is_active"]),
                password_setup_required=True,
                cohort_name=payload.get("cohort_name"),
                batch_name=payload.get("batch_name"),
                selected_role_id=payload.get("selected_role_id"),
            )
            db.add(user)
            db.flush()
            created_user = True
        else:
            if payload.get("full_name"):
                user.full_name = payload["full_name"]
            if payload.get("cohort_name") is not None:
                user.cohort_name = payload.get("cohort_name")
            if payload.get("batch_name"):
                user.batch_name = payload.get("batch_name")
            if payload.get("selected_role_id") is not None:
                user.selected_role_id = payload.get("selected_role_id")
            user.is_active = bool(payload["is_active"])
            user.updated_at = datetime.utcnow()

        enrollment = (
            db.query(BatchEnrollment)
            .filter(
                BatchEnrollment.batch_id == payload["batch_id"],
                BatchEnrollment.user_id == user.id,
            )
            .first()
        )
        created_enrollment = False
        enroll_status = "invited" if payload.get("send_invite") and created_user else "active"
        if enrollment is None:
            enrollment = BatchEnrollment(
                batch_id=payload["batch_id"],
                user_id=user.id,
                enrollment_role=EnrollmentRole(payload["enrollment_role"]),
                status=enroll_status,
                college_info=payload.get("college_info"),
                year_or_grad=payload.get("year_or_grad"),
                source_import_job_id=None,
            )
            db.add(enrollment)
            db.flush()
            created_enrollment = True
        else:
            enrollment.enrollment_role = EnrollmentRole(payload["enrollment_role"])
            if payload.get("college_info") is not None:
                enrollment.college_info = payload.get("college_info")
            if payload.get("year_or_grad") is not None:
                enrollment.year_or_grad = payload.get("year_or_grad")
            enrollment.updated_at = datetime.utcnow()

        _upsert_tags(db, user, list(payload.get("student_tags") or []))
        touched_batch_ids.add(int(payload["batch_id"]))
        enrollment_ids.append(enrollment.id)

        if created_user or created_enrollment:
            inserted += 1
            status = "inserted"
        else:
            updated += 1
            status = "updated"

        if payload.get("send_invite"):
            invites_queued += 1
            invite_queue.append((email, user.full_name))

        results.append(
            ImportRowResult(
                row_number=row.row_number,
                action=row.action,
                status=status,
                entity_key=row.entity_key,
            )
        )

    for batch_id in touched_batch_ids:
        batch = db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
        if batch:
            sync_seats_filled(db, batch)

    job = create_import_job(
        db,
        kind=KIND,
        phase="commit",
        status="committed",
        uploaded_by_user_id=uploaded_by.id,
        source_filename=filename,
        checksum=checksum,
        preview_token=preview_token,
        preview_job_id=preview_job.id,
        inserted=inserted,
        updated=updated,
        skipped=skipped,
        rejected=rejected,
    )
    for row in results:
        add_import_row(
            db,
            job,
            row_number=row.row_number,
            row_status=row.status,
            message=row.message,
            entity_key=row.entity_key,
            raw_reference=row.action,
        )
    if enrollment_ids:
        (
            db.query(BatchEnrollment)
            .filter(
                BatchEnrollment.id.in_(enrollment_ids),
                BatchEnrollment.source_import_job_id.is_(None),
            )
            .update({BatchEnrollment.source_import_job_id: job.id}, synchronize_session=False)
        )

    db.commit()

    # Invites only after durable commit
    for email, full_name in invite_queue:
        if _send_invite_email(email, full_name):
            invites_sent += 1
        else:
            invites_failed += 1

    return FacultyImportCommitResponse(
        import_job_id=job.id,
        preview_token=preview_token,
        checksum=checksum,
        kind=KIND,
        inserted=inserted,
        updated=updated,
        skipped=skipped,
        rejected=rejected,
        invites_queued=invites_queued,
        invites_sent=invites_sent,
        invites_failed=invites_failed,
        rows=results,
        errors=errors,
    )
