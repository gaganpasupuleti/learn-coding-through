# Assessments — hidden capabilities

## Results / scores dashboard — HIDDEN

No admin results list or cohort scoring API under `/api/v1/admin/assessments/*`. Do not show dummy scores or fabricated completion rates. The Results tab is intentionally omitted until a real API ships.

## Legacy direct quiz-bank import — DEPRECATED in this UI

Faculty Assessments Upload uses `GET/POST /api/v1/admin/assessments/upload/{template,preview,commit}` only. Do not call `POST /api/v1/admin/quiz-bank/import` from this workspace. Commit must never bypass preview.
