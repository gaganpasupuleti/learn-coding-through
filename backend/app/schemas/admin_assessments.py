"""Snake_case schemas for faculty assessment admin APIs (Phase 31b Agent C)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


QuizStatus = Literal["draft", "published", "archived"]
AssignmentStatus = Literal["draft", "published", "closed", "archived"]
UploadKind = Literal["quiz_catalog", "quiz_questions", "quiz_assignments"]


class QuizListItem(BaseModel):
    quiz_code: str
    title: str
    subject: str | None = None
    topic: str | None = None
    difficulty: str
    question_count: int
    assignment_count: int
    status: str
    updated_at: datetime | None = None


class QuestionAdminOut(BaseModel):
    id: int
    question_code: str | None = None
    order: int
    question_type: str
    title: str
    prompt: str
    options: list[str] | None = None
    correct_index: int | None = None
    answer: str | None = None
    acceptable_answers: list[str] | None = None
    expected_output: str | None = None
    code_snippet: str | None = None
    language: str | None = None
    explanation: str
    marks: int = 1
    topic: str | None = None
    difficulty: str | None = None
    is_active: bool = True


class QuizDetailOut(BaseModel):
    quiz_code: str
    title: str
    description: str
    subject: str | None = None
    topic: str | None = None
    difficulty: str
    duration_minutes: int | None = None
    estimated_time: str
    pass_percentage: int
    attempts_allowed: int | None = None
    shuffle_questions: bool
    status: str
    archived_at: datetime | None = None
    question_count: int
    assignment_count: int
    created_at: datetime | None = None
    updated_at: datetime | None = None
    questions: list[QuestionAdminOut] = Field(default_factory=list)


class QuizCreateRequest(BaseModel):
    quiz_code: str = Field(..., min_length=1, max_length=120)
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(..., min_length=1)
    difficulty: str = "beginner"
    subject: str | None = None
    topic: str | None = None
    duration_minutes: int = Field(default=10, ge=1)
    pass_percentage: int = Field(default=70, ge=0, le=100)
    attempts_allowed: int | None = Field(default=None, ge=1)
    shuffle_questions: bool = True
    status: QuizStatus = "draft"

    @field_validator("quiz_code", mode="before")
    @classmethod
    def normalize_code(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value).strip().lower()


class QuizUpdateRequest(BaseModel):
    title: str | None = None
    description: str | None = None
    difficulty: str | None = None
    subject: str | None = None
    topic: str | None = None
    duration_minutes: int | None = Field(default=None, ge=1)
    pass_percentage: int | None = Field(default=None, ge=0, le=100)
    attempts_allowed: int | None = Field(default=None, ge=1)
    shuffle_questions: bool | None = None
    status: QuizStatus | None = None
    quiz_code: str | None = None


class QuizDuplicateRequest(BaseModel):
    new_quiz_code: str = Field(..., min_length=1, max_length=120)

    @field_validator("new_quiz_code", mode="before")
    @classmethod
    def normalize_code(cls, value: Any) -> Any:
        if value is None:
            return value
        return str(value).strip().lower()


class DeleteImpactOut(BaseModel):
    quiz_code: str
    attempt_count: int
    assignment_count: int
    question_count: int
    delete_allowed: bool
    recommended_action: str
    blocking_reasons: list[str] = Field(default_factory=list)


class QuestionCreateRequest(BaseModel):
    question_code: str = Field(..., min_length=1, max_length=80)
    question_order: int = Field(..., ge=1)
    question_type: str
    question_title: str = Field(..., min_length=1, max_length=255)
    question_text: str = Field(..., min_length=1)
    explanation: str = Field(..., min_length=1)
    option_a: str | None = None
    option_b: str | None = None
    option_c: str | None = None
    option_d: str | None = None
    option_e: str | None = None
    option_f: str | None = None
    correct_option: str | None = None
    answer_text: str | None = None
    acceptable_answers: str | None = None
    expected_output: str | None = None
    code_snippet: str | None = None
    language: str | None = None
    marks: int = Field(default=1, ge=1)
    topic: str | None = None
    difficulty: str | None = None


class QuestionUpdateRequest(BaseModel):
    question_order: int | None = Field(default=None, ge=1)
    question_type: str | None = None
    question_title: str | None = None
    question_text: str | None = None
    explanation: str | None = None
    option_a: str | None = None
    option_b: str | None = None
    option_c: str | None = None
    option_d: str | None = None
    option_e: str | None = None
    option_f: str | None = None
    correct_option: str | None = None
    answer_text: str | None = None
    acceptable_answers: str | None = None
    expected_output: str | None = None
    code_snippet: str | None = None
    language: str | None = None
    marks: int | None = Field(default=None, ge=1)
    topic: str | None = None
    difficulty: str | None = None
    is_active: bool | None = None


class QuestionReorderRequest(BaseModel):
    question_codes: list[str] = Field(..., min_length=1)


class AssignmentListItem(BaseModel):
    assignment_code: str
    quiz_code: str
    batch_code: str
    title: str
    status: str
    available_from: datetime | None = None
    due_at: datetime | None = None
    attempts_allowed: int | None = None
    pass_percentage: int | None = None
    shuffle_questions: bool
    shuffle_options: bool
    instructions: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class AssignmentCreateRequest(BaseModel):
    assignment_code: str = Field(..., min_length=1, max_length=80)
    quiz_code: str = Field(..., min_length=1, max_length=120)
    batch_code: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=255)
    available_from: datetime | None = None
    due_at: datetime | None = None
    attempts_allowed: int | None = Field(default=None, ge=1)
    pass_percentage: int | None = Field(default=None, ge=0, le=100)
    shuffle_questions: bool = True
    shuffle_options: bool = True
    instructions: str | None = None
    status: AssignmentStatus = "draft"


class AssignmentUpdateRequest(BaseModel):
    title: str | None = None
    available_from: datetime | None = None
    due_at: datetime | None = None
    attempts_allowed: int | None = Field(default=None, ge=1)
    pass_percentage: int | None = Field(default=None, ge=0, le=100)
    shuffle_questions: bool | None = None
    shuffle_options: bool | None = None
    instructions: str | None = None
    status: AssignmentStatus | None = None


class UploadForecast(BaseModel):
    insert: int = 0
    update: int = 0
    archive: int = 0
    delete: int = 0
    skip: int = 0
    reject: int = 0


class UploadImpact(BaseModel):
    quizzes_touched: int = 0
    questions_touched: int = 0
    assignments_touched: int = 0


class UploadRowPreview(BaseModel):
    row_number: int
    action: str
    status: str
    entity_key: str | None = None
    message: str | None = None


class UploadPreviewResponse(BaseModel):
    preview_token: str
    checksum: str
    kind: UploadKind
    forecast: UploadForecast
    impact: UploadImpact
    rows: list[UploadRowPreview]
    errors: list[dict[str, Any]] = Field(default_factory=list)


class UploadCommitRequest(BaseModel):
    preview_token: str


class UploadCommitResponse(BaseModel):
    import_job_id: int
    kind: UploadKind
    inserted: int = 0
    updated: int = 0
    skipped: int = 0
    rejected: int = 0
    archived: int = 0
    deleted: int = 0
    errors: list[dict[str, Any]] = Field(default_factory=list)


class AssignedQuizOut(BaseModel):
    assignment_code: str
    quiz_code: str
    title: str
    batch_code: str
    available_from: datetime | None = None
    due_at: datetime | None = None
    attempts_allowed: int | None = None
    pass_percentage: int | None = None
    instructions: str | None = None
    difficulty: str | None = None
    estimated_time: str | None = None
    question_count: int = 0
