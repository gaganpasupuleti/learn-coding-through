"""Add meeting_url to class_sessions for Zoom/Meet/Teams join links.

Revision ID: 20260725_25
Revises: 20260712_24
Create Date: 2026-07-25
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "20260725_25"
down_revision = "20260712_24"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("class_sessions", sa.Column("meeting_url", sa.String(length=1000), nullable=True))


def downgrade() -> None:
    op.drop_column("class_sessions", "meeting_url")
