"""Shared helpers for faculty batch/student preview-commit imports."""

from __future__ import annotations

import hashlib
import io
import re
import secrets
from datetime import datetime
from typing import Any

import pandas as pd
from sqlalchemy.orm import Session

from app.models.models import AdminImportJob, AdminImportRow

PASSWORD_LIKE_HEADERS = frozenset(
    {
        "password",
        "password_hash",
        "temp_password",
        "temporary_password",
        "passwd",
        "pwd",
        "secret",
        "credential",
        "credentials",
    }
)

_CODE_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


def normalize_email(value: str | None) -> str:
    return (value or "").strip().lower()


def slugify_code(value: str, fallback: str = "item") -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:64].strip("-")
    return slug or fallback


def is_valid_code(value: str) -> bool:
    return bool(value) and bool(_CODE_RE.match(value)) and len(value) <= 64


def sha256_hex(raw: bytes) -> str:
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def new_preview_token() -> str:
    return secrets.token_urlsafe(32)


def normalize_header(value: Any) -> str:
    key = str(value or "").strip().lower().replace(" ", "_").replace("-", "_")
    while "__" in key:
        key = key.replace("__", "_")
    return key


def parse_tabular_file(raw: bytes, filename: str) -> tuple[list[str], list[dict[str, str]]]:
    lower = (filename or "").lower()
    if lower.endswith(".csv"):
        # index_col=False: trailing commas must not promote action into the index
        frame = pd.read_csv(io.BytesIO(raw), index_col=False)
    elif lower.endswith(".xlsx") or lower.endswith(".xls"):
        frame = pd.read_excel(io.BytesIO(raw))
    else:
        raise ValueError("Unsupported file type. Upload .csv or .xlsx")

    if frame.empty:
        raise ValueError("Spreadsheet is empty")

    headers = [normalize_header(col) for col in frame.columns]
    frame.columns = headers

    password_hits = [h for h in headers if h in PASSWORD_LIKE_HEADERS or "password" in h]
    if password_hits:
        raise ValueError(
            "Password/credential columns are forbidden: "
            + ", ".join(sorted(set(password_hits)))
        )

    rows: list[dict[str, str]] = []
    for record in frame.to_dict(orient="records"):
        cleaned: dict[str, str] = {}
        for key, value in record.items():
            if pd.isna(value):
                cleaned[str(key)] = ""
            else:
                cleaned[str(key)] = str(value).strip()
        rows.append(cleaned)
    return headers, rows


def parse_bool(value: str | None, default: bool = False) -> bool | None:
    if value is None or str(value).strip() == "":
        return default
    text = str(value).strip().lower()
    if text in {"1", "true", "yes", "y", "on"}:
        return True
    if text in {"0", "false", "no", "n", "off"}:
        return False
    return None


def parse_tag_list(value: str | None) -> list[str]:
    if not value:
        return []
    parts = re.split(r"[|,;]", value)
    out: list[str] = []
    seen: set[str] = set()
    for part in parts:
        label = part.strip()
        if not label:
            continue
        slug = slugify_code(label, "tag")
        if slug in seen:
            continue
        seen.add(slug)
        out.append(label)
    return out


def create_import_job(
    db: Session,
    *,
    kind: str,
    phase: str,
    status: str,
    uploaded_by_user_id: int | None,
    source_filename: str | None,
    checksum: str | None,
    preview_token: str | None = None,
    preview_job_id: int | None = None,
    inserted: int = 0,
    updated: int = 0,
    skipped: int = 0,
    rejected: int = 0,
    archived: int = 0,
    deleted: int = 0,
    error_summary: str | None = None,
) -> AdminImportJob:
    now = datetime.utcnow()
    job = AdminImportJob(
        kind=kind,
        phase=phase,
        status=status,
        source_filename=source_filename,
        checksum=checksum,
        preview_token=preview_token,
        uploaded_by_user_id=uploaded_by_user_id,
        inserted_count=inserted,
        updated_count=updated,
        skipped_count=skipped,
        rejected_count=rejected,
        archived_count=archived,
        deleted_count=deleted,
        preview_job_id=preview_job_id,
        error_summary=error_summary,
        started_at=now,
        completed_at=now,
        created_at=now,
    )
    db.add(job)
    db.flush()
    return job


def add_import_row(
    db: Session,
    job: AdminImportJob,
    *,
    row_number: int,
    row_status: str,
    message: str | None,
    entity_key: str | None,
    raw_reference: str | None = None,
) -> None:
    db.add(
        AdminImportRow(
            job_id=job.id,
            row_number=row_number,
            row_status=row_status,
            message=message,
            entity_key=entity_key,
            raw_reference=raw_reference,
        )
    )


def load_preview_job(db: Session, preview_token: str, kind: str) -> AdminImportJob:
    token = (preview_token or "").strip()
    if not token:
        raise ValueError("preview_token is required")
    job = (
        db.query(AdminImportJob)
        .filter(
            AdminImportJob.preview_token == token,
            AdminImportJob.kind == kind,
            AdminImportJob.phase == "preview",
        )
        .first()
    )
    if job is None:
        raise ValueError("Unknown or expired preview_token")
    return job
