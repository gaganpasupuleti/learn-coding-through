from __future__ import annotations

from datetime import date, time
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator


def _validate_meeting_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("meeting_url must be an http(s) URL")
    return cleaned


class UpcomingSessionResponse(BaseModel):
    id: int
    batch_name: str
    title: str
    topic: str | None
    session_date: date
    start_time: time
    end_time: time
    status: str
    meeting_url: str | None = None

    class Config:
        from_attributes = True


class DeadlineQuizItem(BaseModel):
    quiz_id: int
    title: str
    due_date: date
    passed: bool


class DeadlineStageItem(BaseModel):
    stage_id: int
    title: str
    due_date: date
    unlocked: bool


class UpcomingDeadlinesResponse(BaseModel):
    quizzes: list[DeadlineQuizItem]
    stages: list[DeadlineStageItem]


CalendarEventType = Literal["class", "quiz", "project"]


class CalendarEventResponse(BaseModel):
    """Unified event for the expanded week calendar (classes, quizzes, stage milestones)."""

    id: str
    event_type: CalendarEventType
    title: str
    subtitle: str | None = None
    event_date: date
    start_time: time
    end_time: time
    batch_name: str | None = None
    status: str | None = None
    entity_id: int
    stage_id: int | None = None
    all_day: bool = False
    description: str | None = None
    duration_minutes: int = 60
    meeting_url: str | None = None


class CalendarEventsResponse(BaseModel):
    start_date: date
    end_date: date
    events: list[CalendarEventResponse] = Field(default_factory=list)


class ClassSessionCreate(BaseModel):
    title: str
    topic: str | None = None
    session_date: date
    start_time: time
    end_time: time
    meeting_url: str | None = None

    @field_validator("meeting_url")
    @classmethod
    def validate_meeting_url(cls, value: str | None) -> str | None:
        return _validate_meeting_url(value)


class ClassSessionUpdate(BaseModel):
    title: str | None = None
    topic: str | None = None
    session_date: date | None = None
    start_time: time | None = None
    end_time: time | None = None
    status: str | None = None
    meeting_url: str | None = None

    @field_validator("meeting_url")
    @classmethod
    def validate_meeting_url(cls, value: str | None) -> str | None:
        return _validate_meeting_url(value)


class ClassSessionResponse(BaseModel):
    id: int
    batch_id: int
    title: str
    topic: str | None
    session_date: date
    start_time: time
    end_time: time
    status: str
    meeting_url: str | None = None

    class Config:
        from_attributes = True
