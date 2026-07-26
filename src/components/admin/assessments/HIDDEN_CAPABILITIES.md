# Assessments — hidden capabilities

## Import preview / commit split — NOT AVAILABLE

Quiz bank upload is **direct-only**: `POST /api/v1/admin/quiz-bank/import` inserts valid rows immediately. There is no preview/dry-run API. The UI must not fake a preview step.

## Batch / group assignment — HIDDEN

No admin API assigns quizzes to batches, groups, or students. Student catalog attempt routes exist for learners who open a quiz by slug; faculty cannot assign packs from Admin.

## Results / scores dashboard — HIDDEN

No admin results list or cohort scoring API. Do not show dummy scores or fabricated completion rates.
