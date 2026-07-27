"""Faculty Batch_Catalog template, export, preview, and commit."""

from __future__ import annotations

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import (
    BatchEnrollment,
    BatchMode,
    ClassSession,
    LearningBatch,
    QuizAssignment,
    User,
    UserRole,
)
from app.schemas.faculty_batch_roster import (
    BatchDeleteImpactResponse,
    BatchExportRow,
    FacultyImportCommitResponse,
    FacultyImportPreviewResponse,
    ImportForecast,
    ImportRowError,
    ImportRowResult,
)
from app.services.faculty_import_common import (
    add_import_row,
    create_import_job,
    is_valid_code,
    load_preview_job,
    new_preview_token,
    parse_tabular_file,
    sha256_hex,
    slugify_code,
)

KIND = "batch_catalog"
TEMPLATE_HEADERS = (
    "action",
    "batch_code",
    "batch_name",
    "track",
    "days",
    "time_ist",
    "mode",
    "mentor_email",
    "start_date",
    "end_date",
    "seats_total",
    "status",
    "existing_batch_id",
    "cohort_name",
    "notes",
)
BATCH_ACTIONS = frozenset({"CREATE", "UPDATE", "ARCHIVE", "DELETE"})


@dataclass
class ValidatedBatchRow:
    row_number: int
    action: str
    status: str  # valid | reject | skip
    entity_key: str | None = None
    message: str | None = None
    forecast_bucket: str = "reject"  # insert|update|archive|delete|skip|reject
    payload: dict[str, Any] | None = None
    batch: LearningBatch | None = None


def build_batch_template_csv() -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(TEMPLATE_HEADERS)
    writer.writerow(
        [
            "CREATE",
            "cq-demo-batch",
            "Demo Cohort",
            "Full Stack",
            "Mon-Wed-Fri",
            "7:00 PM - 9:00 PM",
            "online",
            "",
            date.today().isoformat(),
            "",
            "30",
            "active",
            "",
            "",
            "example row — delete before upload",
        ]
    )
    return buf.getvalue().encode("utf-8-sig")


def sync_seats_filled(db: Session, batch: LearningBatch) -> int:
    count = (
        db.query(func.count(BatchEnrollment.id))
        .filter(
            BatchEnrollment.batch_id == batch.id,
            BatchEnrollment.status.in_(("active", "invited")),
        )
        .scalar()
        or 0
    )
    batch.seats_filled = int(count)
    return batch.seats_filled


def batch_delete_impact(db: Session, batch: LearningBatch) -> BatchDeleteImpactResponse:
    enrollment_count = (
        db.query(func.count(BatchEnrollment.id)).filter(BatchEnrollment.batch_id == batch.id).scalar() or 0
    )
    session_count = (
        db.query(func.count(ClassSession.id)).filter(ClassSession.batch_id == batch.id).scalar() or 0
    )
    assignment_count = (
        db.query(func.count(QuizAssignment.id)).filter(QuizAssignment.batch_id == batch.id).scalar() or 0
    )
    blocking: list[str] = []
    if enrollment_count:
        blocking.append("has_enrollments")
    if session_count:
        blocking.append("has_sessions")
    if assignment_count:
        blocking.append("has_assignments")
    delete_allowed = not blocking
    return BatchDeleteImpactResponse(
        batch_id=batch.id,
        batch_code=batch.batch_code,
        enrollment_count=int(enrollment_count),
        session_count=int(session_count),
        assignment_count=int(assignment_count),
        delete_allowed=delete_allowed,
        recommended_action="delete" if delete_allowed else "archive",
        blocking_reasons=blocking,
    )


def export_batches(db: Session) -> list[BatchExportRow]:
    batches = db.query(LearningBatch).order_by(LearningBatch.id.asc()).all()
    out: list[BatchExportRow] = []
    for batch in batches:
        enrollment_count = (
            db.query(func.count(BatchEnrollment.id))
            .filter(BatchEnrollment.batch_id == batch.id)
            .scalar()
            or 0
        )
        out.append(
            BatchExportRow(
                existing_batch_id=batch.id,
                batch_code=batch.batch_code,
                batch_name=batch.name,
                track=batch.track,
                days=batch.days,
                time_ist=batch.time_ist,
                mode=batch.mode.value if hasattr(batch.mode, "value") else str(batch.mode),
                mentor_email=batch.mentor.email if batch.mentor else None,
                start_date=batch.start_date.isoformat(),
                end_date=batch.end_date.isoformat() if batch.end_date else None,
                seats_total=batch.seats_total,
                seats_filled=batch.seats_filled,
                enrollment_count=int(enrollment_count),
                status="active" if batch.is_active else "archived",
                cohort_name=batch.cohort_name,
                is_active=batch.is_active,
            )
        )
    return out


def export_batches_csv(db: Session) -> bytes:
    rows = export_batches(db)
    buf = io.StringIO()
    writer = csv.DictWriter(
        buf,
        fieldnames=[
            "action",
            "batch_code",
            "batch_name",
            "track",
            "days",
            "time_ist",
            "mode",
            "mentor_email",
            "start_date",
            "end_date",
            "seats_total",
            "status",
            "existing_batch_id",
            "cohort_name",
            "enrollment_count",
            "notes",
        ],
    )
    writer.writeheader()
    for row in rows:
        writer.writerow(
            {
                "action": "UPDATE",
                "batch_code": row.batch_code,
                "batch_name": row.batch_name,
                "track": row.track,
                "days": row.days,
                "time_ist": row.time_ist,
                "mode": row.mode,
                "mentor_email": row.mentor_email or "",
                "start_date": row.start_date,
                "end_date": row.end_date or "",
                "seats_total": row.seats_total,
                "status": row.status,
                "existing_batch_id": row.existing_batch_id,
                "cohort_name": row.cohort_name or "",
                "enrollment_count": row.enrollment_count,
                "notes": "",
            }
        )
    return buf.getvalue().encode("utf-8-sig")


def ensure_batch_code(db: Session, name: str, explicit: str | None = None) -> str:
    if explicit:
        code = slugify_code(explicit)
        if not is_valid_code(code):
            raise ValueError(f"Invalid batch_code: {explicit}")
        exists = db.query(LearningBatch.id).filter(LearningBatch.batch_code == code).first()
        if exists:
            raise ValueError(f"batch_code already exists: {code}")
        return code
    base = slugify_code(name, "batch")
    candidate = base
    suffix = 1
    while db.query(LearningBatch.id).filter(LearningBatch.batch_code == candidate).first():
        suffix += 1
        candidate = f"{base}-{suffix}"[:64]
    return candidate


def _resolve_mentor(db: Session, email: str | None) -> tuple[int | None, str | None]:
    if not email:
        return None, None
    mentor = (
        db.query(User)
        .filter(
            func.lower(User.email) == email.lower(),
            User.role.in_((UserRole.ADMIN, UserRole.SUPER_ADMIN)),
            User.is_active.is_(True),
        )
        .first()
    )
    if mentor is None:
        return None, f"mentor_email not found or not an active admin: {email}"
    return mentor.id, None


def _parse_iso_date(value: str, field_name: str) -> tuple[date | None, str | None]:
    if not value:
        return None, None
    try:
        return date.fromisoformat(value), None
    except ValueError:
        return None, f"Invalid {field_name} (use YYYY-MM-DD)"


def _status_to_active(status: str | None) -> bool:
    if not status:
        return True
    return status.strip().lower() not in {"archived", "inactive", "false", "0"}


def _find_batch(
    db: Session,
    *,
    batch_code: str,
    existing_batch_id: str,
) -> LearningBatch | None:
    if existing_batch_id:
        try:
            batch_id = int(existing_batch_id)
        except ValueError:
            return None
        return db.query(LearningBatch).filter(LearningBatch.id == batch_id).first()
    if batch_code:
        return db.query(LearningBatch).filter(LearningBatch.batch_code == batch_code).first()
    return None


def _validate_rows(db: Session, rows: list[dict[str, str]]) -> list[ValidatedBatchRow]:
    validated: list[ValidatedBatchRow] = []
    seen_codes: set[str] = set()

    for idx, row in enumerate(rows, start=2):
        action = (row.get("action") or "").strip().upper()
        batch_code = slugify_code(row.get("batch_code") or "") if (row.get("batch_code") or "").strip() else ""
        entity_key = batch_code or (row.get("existing_batch_id") or f"row-{idx}")
        errors: list[str] = []

        if action not in BATCH_ACTIONS:
            errors.append("action must be CREATE, UPDATE, ARCHIVE, or DELETE")

        if action == "DELETE":
            # Batch_Catalog freeze prefers ARCHIVE; DELETE only via impact-gated path for unused.
            pass

        if action == "CREATE":
            if not batch_code:
                errors.append("batch_code is required")
            elif not is_valid_code(batch_code):
                errors.append("batch_code must be lowercase alphanumeric with hyphens")
            if batch_code and batch_code in seen_codes:
                errors.append("Duplicate batch_code in upload")
            if batch_code:
                seen_codes.add(batch_code)
            if not (row.get("batch_name") or "").strip():
                errors.append("batch_name is required on CREATE")
            if not (row.get("track") or "").strip():
                errors.append("track is required on CREATE")
            if not (row.get("days") or "").strip():
                errors.append("days is required on CREATE")
            if not (row.get("time_ist") or "").strip():
                errors.append("time_ist is required on CREATE")
            mode = (row.get("mode") or "online").strip().lower()
            if mode not in {"online", "hybrid"}:
                errors.append("mode must be online or hybrid")
            start, start_err = _parse_iso_date((row.get("start_date") or "").strip(), "start_date")
            if start_err:
                errors.append(start_err)
            elif start is None:
                errors.append("start_date is required on CREATE")
            end, end_err = _parse_iso_date((row.get("end_date") or "").strip(), "end_date")
            if end_err:
                errors.append(end_err)
            elif start and end and end < start:
                errors.append("end_date must be >= start_date")
            seats_raw = (row.get("seats_total") or "").strip()
            try:
                seats_total = int(seats_raw) if seats_raw else 30
                if seats_total < 1:
                    errors.append("seats_total must be >= 1")
            except ValueError:
                seats_total = 0
                errors.append("seats_total must be an integer")
            existing = _find_batch(db, batch_code=batch_code, existing_batch_id="")
            if existing:
                errors.append(f"batch_code already exists: {batch_code}")
            mentor_id, mentor_err = _resolve_mentor(db, (row.get("mentor_email") or "").strip() or None)
            if mentor_err:
                errors.append(mentor_err)

            if errors:
                validated.append(
                    ValidatedBatchRow(
                        row_number=idx,
                        action=action or "CREATE",
                        status="reject",
                        entity_key=entity_key,
                        message="; ".join(errors),
                        forecast_bucket="reject",
                    )
                )
                continue

            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action="CREATE",
                    status="valid",
                    entity_key=batch_code,
                    message=None,
                    forecast_bucket="insert",
                    payload={
                        "batch_code": batch_code,
                        "name": (row.get("batch_name") or "").strip(),
                        "track": (row.get("track") or "").strip(),
                        "days": (row.get("days") or "").strip(),
                        "time_ist": (row.get("time_ist") or "").strip(),
                        "mode": mode,
                        "mentor_user_id": mentor_id,
                        "start_date": start,
                        "end_date": end,
                        "seats_total": seats_total,
                        "is_active": _status_to_active(row.get("status")),
                        "cohort_name": (row.get("cohort_name") or "").strip() or None,
                    },
                )
            )
            continue

        # UPDATE / ARCHIVE / DELETE
        batch = _find_batch(
            db,
            batch_code=batch_code,
            existing_batch_id=(row.get("existing_batch_id") or "").strip(),
        )
        if batch is None:
            errors.append("Batch not found for UPDATE/ARCHIVE/DELETE")
        elif batch_code and batch.batch_code != batch_code:
            # existing_batch_id wins for resolve; code mismatch is an error
            if (row.get("existing_batch_id") or "").strip():
                errors.append("existing_batch_id does not match batch_code")
        if batch_code and batch_code in seen_codes:
            errors.append("Duplicate batch_code in upload")
        if batch_code:
            seen_codes.add(batch_code)

        if action == "ARCHIVE":
            if errors or batch is None:
                validated.append(
                    ValidatedBatchRow(
                        row_number=idx,
                        action=action,
                        status="reject",
                        entity_key=entity_key,
                        message="; ".join(errors) or "Batch not found",
                        forecast_bucket="reject",
                    )
                )
                continue
            if not batch.is_active:
                validated.append(
                    ValidatedBatchRow(
                        row_number=idx,
                        action=action,
                        status="skip",
                        entity_key=batch.batch_code,
                        message="already archived",
                        forecast_bucket="skip",
                        batch=batch,
                    )
                )
                continue
            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action=action,
                    status="valid",
                    entity_key=batch.batch_code,
                    forecast_bucket="archive",
                    batch=batch,
                    payload={"is_active": False},
                )
            )
            continue

        if action == "DELETE":
            if errors or batch is None:
                validated.append(
                    ValidatedBatchRow(
                        row_number=idx,
                        action=action,
                        status="reject",
                        entity_key=entity_key,
                        message="; ".join(errors) or "Batch not found",
                        forecast_bucket="reject",
                    )
                )
                continue
            impact = batch_delete_impact(db, batch)
            if not impact.delete_allowed:
                validated.append(
                    ValidatedBatchRow(
                        row_number=idx,
                        action=action,
                        status="reject",
                        entity_key=batch.batch_code,
                        message=(
                            "Hard delete blocked ("
                            + ", ".join(impact.blocking_reasons)
                            + "); use ARCHIVE"
                        ),
                        forecast_bucket="reject",
                        batch=batch,
                    )
                )
                continue
            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action=action,
                    status="valid",
                    entity_key=batch.batch_code,
                    forecast_bucket="delete",
                    batch=batch,
                    message="unused batch — hard delete allowed for super_admin commit",
                )
            )
            continue

        # UPDATE
        if errors or batch is None:
            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action=action or "UPDATE",
                    status="reject",
                    entity_key=entity_key,
                    message="; ".join(errors) or "Batch not found",
                    forecast_bucket="reject",
                )
            )
            continue

        payload: dict[str, Any] = {}
        if (row.get("batch_name") or "").strip():
            payload["name"] = row["batch_name"].strip()
        if (row.get("track") or "").strip():
            payload["track"] = row["track"].strip()
        if (row.get("days") or "").strip():
            payload["days"] = row["days"].strip()
        if (row.get("time_ist") or "").strip():
            payload["time_ist"] = row["time_ist"].strip()
        if (row.get("mode") or "").strip():
            mode = row["mode"].strip().lower()
            if mode not in {"online", "hybrid"}:
                errors.append("mode must be online or hybrid")
            else:
                payload["mode"] = mode
        if (row.get("start_date") or "").strip():
            start, start_err = _parse_iso_date(row["start_date"].strip(), "start_date")
            if start_err:
                errors.append(start_err)
            else:
                payload["start_date"] = start
        if (row.get("end_date") or "").strip():
            end, end_err = _parse_iso_date(row["end_date"].strip(), "end_date")
            if end_err:
                errors.append(end_err)
            else:
                payload["end_date"] = end
        start_for_cmp = payload.get("start_date", batch.start_date)
        end_for_cmp = payload.get("end_date", batch.end_date)
        if start_for_cmp and end_for_cmp and end_for_cmp < start_for_cmp:
            errors.append("end_date must be >= start_date")
        if (row.get("seats_total") or "").strip():
            try:
                seats_total = int(row["seats_total"].strip())
                active_count = (
                    db.query(func.count(BatchEnrollment.id))
                    .filter(
                        BatchEnrollment.batch_id == batch.id,
                        BatchEnrollment.status.in_(("active", "invited")),
                    )
                    .scalar()
                    or 0
                )
                if seats_total < int(active_count):
                    errors.append("seats_total cannot be below active enrollment count")
                else:
                    payload["seats_total"] = seats_total
            except ValueError:
                errors.append("seats_total must be an integer")
        if (row.get("cohort_name") or "").strip() or "cohort_name" in row:
            payload["cohort_name"] = (row.get("cohort_name") or "").strip() or None
        if (row.get("status") or "").strip():
            payload["is_active"] = _status_to_active(row.get("status"))
        if (row.get("mentor_email") or "").strip():
            mentor_id, mentor_err = _resolve_mentor(db, row["mentor_email"].strip())
            if mentor_err:
                errors.append(mentor_err)
            else:
                payload["mentor_user_id"] = mentor_id
        if (row.get("batch_code") or "").strip() and batch.batch_code != batch_code:
            # immutable once referenced
            impact = batch_delete_impact(db, batch)
            if impact.enrollment_count or impact.session_count or impact.assignment_count:
                errors.append("batch_code is immutable once referenced")
            elif db.query(LearningBatch.id).filter(LearningBatch.batch_code == batch_code).first():
                errors.append(f"batch_code already exists: {batch_code}")
            else:
                payload["batch_code"] = batch_code

        if errors:
            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action="UPDATE",
                    status="reject",
                    entity_key=batch.batch_code,
                    message="; ".join(errors),
                    forecast_bucket="reject",
                    batch=batch,
                )
            )
            continue

        if not payload:
            validated.append(
                ValidatedBatchRow(
                    row_number=idx,
                    action="UPDATE",
                    status="skip",
                    entity_key=batch.batch_code,
                    message="unchanged",
                    forecast_bucket="skip",
                    batch=batch,
                )
            )
            continue

        validated.append(
            ValidatedBatchRow(
                row_number=idx,
                action="UPDATE",
                status="valid",
                entity_key=batch.batch_code,
                forecast_bucket="update",
                batch=batch,
                payload=payload,
            )
        )

    return validated


def _forecast(validated: list[ValidatedBatchRow]) -> ImportForecast:
    counts = ImportForecast()
    for row in validated:
        bucket = row.forecast_bucket
        if bucket == "insert":
            counts.insert += 1
        elif bucket == "update":
            counts.update += 1
        elif bucket == "archive":
            counts.archive += 1
        elif bucket == "delete":
            counts.delete += 1
        elif bucket == "skip":
            counts.skip += 1
        else:
            counts.reject += 1
    return counts


def _row_results(validated: list[ValidatedBatchRow]) -> list[ImportRowResult]:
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


def _errors(validated: list[ValidatedBatchRow]) -> list[ImportRowError]:
    return [
        ImportRowError(row=row.row_number, detail=row.message or "rejected")
        for row in validated
        if row.status == "reject"
    ]


def preview_batch_import(
    db: Session,
    *,
    raw: bytes,
    filename: str,
    uploaded_by_user_id: int,
) -> FacultyImportPreviewResponse:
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
        archived=forecast.archive,
        deleted=forecast.delete,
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
        impact={"batches_touched": forecast.insert + forecast.update + forecast.archive + forecast.delete},
        rows=_row_results(validated),
        errors=_errors(validated),
    )


def commit_batch_import(
    db: Session,
    *,
    raw: bytes,
    filename: str,
    preview_token: str,
    uploaded_by: User,
) -> FacultyImportCommitResponse:
    preview_job = load_preview_job(db, preview_token, KIND)
    checksum = sha256_hex(raw)
    if preview_job.checksum and preview_job.checksum != checksum:
        raise ValueError("Uploaded file does not match preview checksum")

    _, rows = parse_tabular_file(raw, filename)
    validated = _validate_rows(db, rows)

    is_super = uploaded_by.role == UserRole.SUPER_ADMIN
    inserted = updated = skipped = rejected = archived = deleted = 0
    results: list[ImportRowResult] = []
    errors: list[ImportRowError] = []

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

        if row.action == "DELETE":
            if not is_super:
                rejected += 1
                msg = "Destructive DELETE requires super_admin"
                results.append(
                    ImportRowResult(
                        row_number=row.row_number,
                        action=row.action,
                        status="reject",
                        entity_key=row.entity_key,
                        message=msg,
                    )
                )
                errors.append(ImportRowError(row=row.row_number, detail=msg))
                continue
            assert row.batch is not None
            impact = batch_delete_impact(db, row.batch)
            if not impact.delete_allowed:
                rejected += 1
                msg = "Hard delete blocked; use ARCHIVE"
                results.append(
                    ImportRowResult(
                        row_number=row.row_number,
                        action=row.action,
                        status="reject",
                        entity_key=row.entity_key,
                        message=msg,
                    )
                )
                errors.append(ImportRowError(row=row.row_number, detail=msg))
                continue
            db.delete(row.batch)
            deleted += 1
            results.append(
                ImportRowResult(
                    row_number=row.row_number,
                    action=row.action,
                    status="deleted",
                    entity_key=row.entity_key,
                )
            )
            continue

        if row.action == "CREATE":
            assert row.payload is not None
            payload = dict(row.payload)
            mode = BatchMode(payload.pop("mode"))
            batch = LearningBatch(mode=mode, seats_filled=0, **payload)
            db.add(batch)
            db.flush()
            inserted += 1
            results.append(
                ImportRowResult(
                    row_number=row.row_number,
                    action=row.action,
                    status="inserted",
                    entity_key=batch.batch_code,
                )
            )
            continue

        assert row.batch is not None
        assert row.payload is not None
        for key, value in row.payload.items():
            if key == "mode":
                row.batch.mode = BatchMode(value)
            else:
                setattr(row.batch, key, value)
        row.batch.updated_at = datetime.utcnow()
        if row.action == "ARCHIVE":
            archived += 1
            status = "archived"
        else:
            updated += 1
            status = "updated"
        sync_seats_filled(db, row.batch)
        results.append(
            ImportRowResult(
                row_number=row.row_number,
                action=row.action,
                status=status,
                entity_key=row.batch.batch_code,
            )
        )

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
        archived=archived,
        deleted=deleted,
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
    db.commit()
    return FacultyImportCommitResponse(
        import_job_id=job.id,
        preview_token=preview_token,
        checksum=checksum,
        kind=KIND,
        inserted=inserted,
        updated=updated,
        skipped=skipped,
        rejected=rejected,
        archived=archived,
        deleted=deleted,
        rows=results,
        errors=errors,
    )
