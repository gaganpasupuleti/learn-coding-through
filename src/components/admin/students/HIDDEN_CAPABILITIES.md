# Students — hidden capabilities

## Bulk Upload tab — HIDDEN

`POST /api/v1/admin/students/import-preview` and `import-commit` are **not implemented** on the backend (see capability matrix). Do not expose a Bulk Upload UI or fake client-side CSV persistence.

## Groups / tags — HIDDEN

No admin courses/tags/groups APIs or durable membership store. Free-text `cohort_name` / `batch_name` on the user record remain the only assignable fields.

## Workflow board / drag-and-drop — REMOVED

Stage is a **derived status** (`resolveStudentWorkflowStage` + optional local override history) shown as a table column and filter only. No Kanban UI and no drag-and-drop. Manual stage overrides are not treated as server truth.

## Manual assignment scope

Bulk/manual assignment patches `batch_name` / `cohort_name` / `is_active` via `PATCH /api/v1/admin/students/{id}` only. This does **not** create `BatchEnrollment` rows (enrollment write APIs are missing).
