"""Schemas for faculty batch catalog and student roster import APIs."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ImportForecast(BaseModel):
    insert: int = 0
    update: int = 0
    archive: int = 0
    delete: int = 0
    skip: int = 0
    reject: int = 0


class ImportRowResult(BaseModel):
    row_number: int
    action: str
    status: str
    entity_key: str | None = None
    message: str | None = None


class ImportRowError(BaseModel):
    row: int
    detail: str


class FacultyImportPreviewResponse(BaseModel):
    preview_token: str
    checksum: str
    kind: str
    forecast: ImportForecast
    impact: dict[str, int] = Field(default_factory=dict)
    rows: list[ImportRowResult] = Field(default_factory=list)
    errors: list[ImportRowError] = Field(default_factory=list)


class FacultyImportCommitResponse(BaseModel):
    import_job_id: int
    preview_token: str | None = None
    checksum: str | None = None
    kind: str
    inserted: int = 0
    updated: int = 0
    skipped: int = 0
    rejected: int = 0
    archived: int = 0
    deleted: int = 0
    invites_queued: int = 0
    invites_sent: int = 0
    invites_failed: int = 0
    rows: list[ImportRowResult] = Field(default_factory=list)
    errors: list[ImportRowError] = Field(default_factory=list)


class BatchDeleteImpactResponse(BaseModel):
    batch_id: int
    batch_code: str
    enrollment_count: int
    session_count: int
    assignment_count: int
    delete_allowed: bool
    recommended_action: str
    blocking_reasons: list[str] = Field(default_factory=list)


class BatchExportRow(BaseModel):
    existing_batch_id: int
    batch_code: str
    batch_name: str
    track: str
    days: str
    time_ist: str
    mode: str
    mentor_email: str | None = None
    start_date: str
    end_date: str | None = None
    seats_total: int
    seats_filled: int
    enrollment_count: int
    status: str
    cohort_name: str | None = None
    is_active: bool
