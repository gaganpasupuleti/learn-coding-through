# Students — capability notes (Phase 31b Agent F)

## Bulk Upload tab — ENABLED

Uses Agent D APIs:

- `POST /api/v1/admin/students/import/preview`
- `POST /api/v1/admin/students/import/commit` (**super_admin**)

Template is generated client-side to match the Student_Batch_Upload columns (no dedicated template endpoint in D).

## Tags — persisted via import only

- CSV `student_tags` and directory **Add tags** go through student import upsert (server `student_tags` / `student_tag_links`).
- **No localStorage tags.**
- **Remove tags** is not supported by the import upsert (add-only). UI surfaces that honestly until a tag DELETE/sync API exists.

## Assign batch — enrollment via import

Directory **Assign batch** previews/commits a Student_Batch_Upload UPDATE with `batch_code` so enrollments are written. Activate/deactivate still use `PATCH /students/{id}`.

## Workflow board / drag-and-drop — REMOVED

Stage remains a derived status column/filter only. No Kanban and no drag-and-drop.

## Import history

Shows persisted import commits only (admin activity rows for `student_import_commit` with `job=` ids). Preview-only jobs are not listed.
