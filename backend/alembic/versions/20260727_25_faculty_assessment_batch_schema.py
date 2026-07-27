"""Faculty assessment and batch schema (Phase 31b Agent B).

Revision ID: 20260727_25
Revises: 20260712_24
Create Date: 2026-07-27

Adds batch_code, quiz/assignment faculty fields, student tags, reusable
import audit tables, and nullable quiz_catalog_attempts.assignment_id.
"""

from __future__ import annotations

import re
from datetime import datetime

import sqlalchemy as sa
from alembic import op


revision = "20260727_25"
down_revision = "20260712_24"
branch_labels = None
depends_on = None


def _column_names(inspector: sa.Inspector, table: str) -> set[str]:
    if table not in set(inspector.get_table_names()):
        return set()
    return {c["name"] for c in inspector.get_columns(table)}


def _index_names(inspector: sa.Inspector, table: str) -> set[str]:
    if table not in set(inspector.get_table_names()):
        return set()
    return {idx["name"] for idx in inspector.get_indexes(table) if idx.get("name")}


def _slugify(value: str, fallback: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-")
    slug = re.sub(r"-{2,}", "-", slug)[:48].strip("-")
    return slug or fallback


def _parse_duration_minutes(estimated_time: str | None) -> int:
    if not estimated_time:
        return 10
    match = re.search(r"(\d+)", str(estimated_time))
    if not match:
        return 10
    minutes = int(match.group(1))
    return minutes if minutes > 0 else 10


def _add_column_if_missing(table: str, column: sa.Column) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if column.name not in _column_names(inspector, table):
        op.add_column(table, column)


def _add_not_null_timestamp(table: str, column_name: str, now: datetime) -> None:
    """SQLite rejects ADD COLUMN ... DEFAULT CURRENT_TIMESTAMP NOT NULL; backfill instead."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if column_name in _column_names(inspector, table):
        return
    op.add_column(table, sa.Column(column_name, sa.DateTime(), nullable=True))
    bind.execute(
        sa.text(f"UPDATE {table} SET {column_name} = :now WHERE {column_name} IS NULL"),
        {"now": now},
    )
    with op.batch_alter_table(table) as batch_op:
        batch_op.alter_column(column_name, existing_type=sa.DateTime(), nullable=False)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    now = datetime.now()

    # ── admin_import_jobs / rows (before enrollment FK) ─────────────────────
    if "admin_import_jobs" not in tables:
        op.create_table(
            "admin_import_jobs",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("kind", sa.String(length=64), nullable=False),
            sa.Column("phase", sa.String(length=16), nullable=False),
            sa.Column("status", sa.String(length=32), nullable=False),
            sa.Column("source_filename", sa.String(length=255), nullable=True),
            sa.Column("checksum", sa.String(length=128), nullable=True),
            sa.Column("preview_token", sa.String(length=128), nullable=True),
            sa.Column("uploaded_by_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
            sa.Column("inserted_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("updated_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("skipped_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("rejected_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("archived_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("deleted_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "preview_job_id",
                sa.Integer(),
                sa.ForeignKey("admin_import_jobs.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("error_summary", sa.Text(), nullable=True),
            sa.Column("started_at", sa.DateTime(), nullable=True),
            sa.Column("completed_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.create_index("ix_admin_import_jobs_kind_created", "admin_import_jobs", ["kind", "created_at"])
        op.create_index("ix_admin_import_jobs_preview_token", "admin_import_jobs", ["preview_token"])

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "admin_import_rows" not in tables:
        op.create_table(
            "admin_import_rows",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column(
                "job_id",
                sa.Integer(),
                sa.ForeignKey("admin_import_jobs.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("row_number", sa.Integer(), nullable=False),
            sa.Column("row_status", sa.String(length=32), nullable=False),
            sa.Column("message", sa.Text(), nullable=True),
            sa.Column("raw_reference", sa.String(length=255), nullable=True),
            sa.Column("entity_key", sa.String(length=255), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.create_index("ix_admin_import_rows_job_row", "admin_import_rows", ["job_id", "row_number"])

    # ── learning_batches ────────────────────────────────────────────────────
    _add_column_if_missing("learning_batches", sa.Column("batch_code", sa.String(length=64), nullable=True))
    _add_column_if_missing("learning_batches", sa.Column("end_date", sa.Date(), nullable=True))
    _add_column_if_missing(
        "learning_batches",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
    )
    _add_column_if_missing("learning_batches", sa.Column("cohort_name", sa.String(length=120), nullable=True))
    _add_not_null_timestamp("learning_batches", "updated_at", now)

    rows = bind.execute(sa.text("SELECT id, name, batch_code FROM learning_batches")).fetchall()
    used_codes: set[str] = set()
    for row in rows:
        batch_id, name, existing = row[0], row[1], row[2]
        if existing:
            used_codes.add(existing)
            continue
        base = _slugify(name, f"batch-{batch_id}")
        code = f"{base}-{batch_id}"
        if code in used_codes:
            code = f"batch-{batch_id}"
        used_codes.add(code)
        bind.execute(
            sa.text("UPDATE learning_batches SET batch_code = :code, updated_at = :now WHERE id = :id"),
            {"code": code, "now": now, "id": batch_id},
        )

    inspector = sa.inspect(bind)
    if "ix_learning_batches_batch_code" not in _index_names(inspector, "learning_batches"):
        op.create_index("ix_learning_batches_batch_code", "learning_batches", ["batch_code"], unique=True)

    with op.batch_alter_table("learning_batches") as batch_op:
        batch_op.alter_column("batch_code", existing_type=sa.String(length=64), nullable=False)

    # ── batch_enrollments ───────────────────────────────────────────────────
    _add_column_if_missing(
        "batch_enrollments",
        sa.Column("status", sa.String(length=32), nullable=False, server_default="active"),
    )
    _add_column_if_missing(
        "batch_enrollments",
        sa.Column("source_import_job_id", sa.Integer(), nullable=True),
    )
    _add_not_null_timestamp("batch_enrollments", "updated_at", now)
    inspector = sa.inspect(bind)
    fks = {fk["name"] for fk in inspector.get_foreign_keys("batch_enrollments") if fk.get("name")}
    if "fk_batch_enrollments_source_import_job_id" not in fks:
        # SQLite batch mode for FK add when needed
        with op.batch_alter_table("batch_enrollments") as batch_op:
            batch_op.create_foreign_key(
                "fk_batch_enrollments_source_import_job_id",
                "admin_import_jobs",
                ["source_import_job_id"],
                ["id"],
                ondelete="SET NULL",
            )

    # ── quiz_catalog ────────────────────────────────────────────────────────
    _add_column_if_missing("quiz_catalog", sa.Column("subject", sa.String(length=120), nullable=True))
    _add_column_if_missing("quiz_catalog", sa.Column("topic", sa.String(length=120), nullable=True))
    _add_column_if_missing("quiz_catalog", sa.Column("duration_minutes", sa.Integer(), nullable=True))
    _add_column_if_missing(
        "quiz_catalog",
        sa.Column("pass_percentage", sa.Integer(), nullable=False, server_default="70"),
    )
    _add_column_if_missing("quiz_catalog", sa.Column("attempts_allowed", sa.Integer(), nullable=True))
    _add_column_if_missing(
        "quiz_catalog",
        sa.Column("shuffle_questions", sa.Boolean(), nullable=False, server_default=sa.text("1")),
    )
    _add_column_if_missing(
        "quiz_catalog",
        sa.Column("status", sa.String(length=32), nullable=False, server_default="draft"),
    )
    _add_column_if_missing("quiz_catalog", sa.Column("archived_at", sa.DateTime(), nullable=True))
    _add_not_null_timestamp("quiz_catalog", "created_at", now)
    _add_not_null_timestamp("quiz_catalog", "updated_at", now)

    quiz_rows = bind.execute(
        sa.text("SELECT id, estimated_time, duration_minutes, status FROM quiz_catalog")
    ).fetchall()
    for quiz_id, estimated_time, duration_minutes, status in quiz_rows:
        minutes = duration_minutes if duration_minutes is not None else _parse_duration_minutes(estimated_time)
        # Existing catalog rows are live student content → published
        new_status = status if status and status != "draft" else "published"
        bind.execute(
            sa.text(
                "UPDATE quiz_catalog SET duration_minutes = :minutes, status = :status, "
                "updated_at = :now WHERE id = :id"
            ),
            {"minutes": minutes, "status": new_status, "now": now, "id": quiz_id},
        )

    # ── quiz_catalog_questions ──────────────────────────────────────────────
    _add_column_if_missing(
        "quiz_catalog_questions", sa.Column("question_code", sa.String(length=80), nullable=True)
    )
    _add_column_if_missing(
        "quiz_catalog_questions",
        sa.Column("marks", sa.Integer(), nullable=False, server_default="1"),
    )
    _add_column_if_missing("quiz_catalog_questions", sa.Column("topic", sa.String(length=120), nullable=True))
    _add_column_if_missing(
        "quiz_catalog_questions", sa.Column("difficulty", sa.String(length=50), nullable=True)
    )
    _add_column_if_missing(
        "quiz_catalog_questions",
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
    )
    _add_not_null_timestamp("quiz_catalog_questions", "updated_at", now)

    q_rows = bind.execute(
        sa.text("SELECT id, quiz_id, \"order\", question_code FROM quiz_catalog_questions")
    ).fetchall()
    used_qcodes: dict[int, set[str]] = {}
    for qid, quiz_id, order, existing_code in q_rows:
        used_qcodes.setdefault(quiz_id, set())
        if existing_code:
            used_qcodes[quiz_id].add(existing_code)
            continue
        candidate = f"q-{order}" if order is not None else f"q-{qid}"
        if candidate in used_qcodes[quiz_id]:
            candidate = f"q-{qid}"
        used_qcodes[quiz_id].add(candidate)
        bind.execute(
            sa.text(
                "UPDATE quiz_catalog_questions SET question_code = :code, updated_at = :now WHERE id = :id"
            ),
            {"code": candidate, "now": now, "id": qid},
        )

    inspector = sa.inspect(bind)
    uqs = {
        uq.get("name")
        for uq in inspector.get_unique_constraints("quiz_catalog_questions")
        if uq.get("name")
    }
    if "uq_quiz_catalog_questions_quiz_code" not in uqs:
        with op.batch_alter_table("quiz_catalog_questions") as batch_op:
            batch_op.create_unique_constraint(
                "uq_quiz_catalog_questions_quiz_code", ["quiz_id", "question_code"]
            )

    # ── quiz_assignments ────────────────────────────────────────────────────
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "quiz_assignments" not in tables:
        op.create_table(
            "quiz_assignments",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("assignment_code", sa.String(length=80), nullable=False),
            sa.Column("quiz_id", sa.Integer(), sa.ForeignKey("quiz_catalog.id", ondelete="RESTRICT"), nullable=False),
            sa.Column(
                "batch_id",
                sa.Integer(),
                sa.ForeignKey("learning_batches.id", ondelete="RESTRICT"),
                nullable=False,
            ),
            sa.Column("title", sa.String(length=255), nullable=False),
            sa.Column("available_from", sa.DateTime(), nullable=True),
            sa.Column("due_at", sa.DateTime(), nullable=True),
            sa.Column("attempts_allowed", sa.Integer(), nullable=True),
            sa.Column("pass_percentage", sa.Integer(), nullable=True),
            sa.Column("shuffle_questions", sa.Boolean(), nullable=False, server_default=sa.text("1")),
            sa.Column("shuffle_options", sa.Boolean(), nullable=False, server_default=sa.text("1")),
            sa.Column("status", sa.String(length=32), nullable=False, server_default="draft"),
            sa.Column("instructions", sa.Text(), nullable=True),
            sa.Column("created_by_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
            sa.Column("updated_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        )
        op.create_index("ix_quiz_assignments_assignment_code", "quiz_assignments", ["assignment_code"], unique=True)
        op.create_index("ix_quiz_assignments_batch_status", "quiz_assignments", ["batch_id", "status"])
        op.create_index("ix_quiz_assignments_quiz_status", "quiz_assignments", ["quiz_id", "status"])

    # ── student tags ────────────────────────────────────────────────────────
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "student_tags" not in tables:
        op.create_table(
            "student_tags",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("slug", sa.String(length=80), nullable=False),
            sa.Column("label", sa.String(length=120), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
            sa.UniqueConstraint("slug", name="uq_student_tags_slug"),
        )
        op.create_index("ix_student_tags_slug", "student_tags", ["slug"], unique=True)

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "student_tag_links" not in tables:
        op.create_table(
            "student_tag_links",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("tag_id", sa.Integer(), sa.ForeignKey("student_tags.id", ondelete="CASCADE"), nullable=False),
            sa.UniqueConstraint("user_id", "tag_id", name="uq_student_tag_links_user_tag"),
        )

    # ── attempts.assignment_id (nullable) ───────────────────────────────────
    _add_column_if_missing(
        "quiz_catalog_attempts",
        sa.Column("assignment_id", sa.Integer(), nullable=True),
    )
    inspector = sa.inspect(bind)
    attempt_fks = {
        fk["name"] for fk in inspector.get_foreign_keys("quiz_catalog_attempts") if fk.get("name")
    }
    if "fk_quiz_catalog_attempts_assignment_id" not in attempt_fks:
        with op.batch_alter_table("quiz_catalog_attempts") as batch_op:
            batch_op.create_foreign_key(
                "fk_quiz_catalog_attempts_assignment_id",
                "quiz_assignments",
                ["assignment_id"],
                ["id"],
                ondelete="RESTRICT",
            )
    if "ix_quiz_catalog_attempts_assignment_id" not in _index_names(inspector, "quiz_catalog_attempts"):
        op.create_index(
            "ix_quiz_catalog_attempts_assignment_id",
            "quiz_catalog_attempts",
            ["assignment_id"],
        )


def downgrade() -> None:
    """Reverse additive schema. Drops new tables/columns; no domain data restore."""
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "quiz_catalog_attempts" in tables:
        if "ix_quiz_catalog_attempts_assignment_id" in _index_names(inspector, "quiz_catalog_attempts"):
            op.drop_index("ix_quiz_catalog_attempts_assignment_id", table_name="quiz_catalog_attempts")
        with op.batch_alter_table("quiz_catalog_attempts") as batch_op:
            try:
                batch_op.drop_constraint("fk_quiz_catalog_attempts_assignment_id", type_="foreignkey")
            except Exception:
                pass
            if "assignment_id" in _column_names(inspector, "quiz_catalog_attempts"):
                batch_op.drop_column("assignment_id")

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "student_tag_links" in tables:
        op.drop_table("student_tag_links")
    if "student_tags" in tables:
        op.drop_index("ix_student_tags_slug", table_name="student_tags")
        op.drop_table("student_tags")

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "quiz_assignments" in tables:
        op.drop_index("ix_quiz_assignments_quiz_status", table_name="quiz_assignments")
        op.drop_index("ix_quiz_assignments_batch_status", table_name="quiz_assignments")
        op.drop_index("ix_quiz_assignments_assignment_code", table_name="quiz_assignments")
        op.drop_table("quiz_assignments")

    with op.batch_alter_table("quiz_catalog_questions") as batch_op:
        try:
            batch_op.drop_constraint("uq_quiz_catalog_questions_quiz_code", type_="unique")
        except Exception:
            pass
        for col in ("updated_at", "is_active", "difficulty", "topic", "marks", "question_code"):
            inspector = sa.inspect(bind)
            if col in _column_names(inspector, "quiz_catalog_questions"):
                batch_op.drop_column(col)

    with op.batch_alter_table("quiz_catalog") as batch_op:
        for col in (
            "updated_at",
            "created_at",
            "archived_at",
            "status",
            "shuffle_questions",
            "attempts_allowed",
            "pass_percentage",
            "duration_minutes",
            "topic",
            "subject",
        ):
            inspector = sa.inspect(bind)
            if col in _column_names(inspector, "quiz_catalog"):
                batch_op.drop_column(col)

    with op.batch_alter_table("batch_enrollments") as batch_op:
        try:
            batch_op.drop_constraint("fk_batch_enrollments_source_import_job_id", type_="foreignkey")
        except Exception:
            pass
        for col in ("updated_at", "source_import_job_id", "status"):
            inspector = sa.inspect(bind)
            if col in _column_names(inspector, "batch_enrollments"):
                batch_op.drop_column(col)

    inspector = sa.inspect(bind)
    if "ix_learning_batches_batch_code" in _index_names(inspector, "learning_batches"):
        op.drop_index("ix_learning_batches_batch_code", table_name="learning_batches")
    with op.batch_alter_table("learning_batches") as batch_op:
        for col in ("updated_at", "cohort_name", "is_active", "end_date", "batch_code"):
            inspector = sa.inspect(bind)
            if col in _column_names(inspector, "learning_batches"):
                batch_op.drop_column(col)

    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "admin_import_rows" in tables:
        op.drop_index("ix_admin_import_rows_job_row", table_name="admin_import_rows")
        op.drop_table("admin_import_rows")
    if "admin_import_jobs" in tables:
        op.drop_index("ix_admin_import_jobs_preview_token", table_name="admin_import_jobs")
        op.drop_index("ix_admin_import_jobs_kind_created", table_name="admin_import_jobs")
        op.drop_table("admin_import_jobs")
