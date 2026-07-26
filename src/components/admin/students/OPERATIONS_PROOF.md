# Students operations — output proof

**Branch:** `phase-31-ui-b2-students-operations`  
**Worktree:** `learn-coding-through-phase-31-ui-b2`  
**Agent:** B — Students operations (faculty)

| Gate | Evidence |
|------|----------|
| Student table | `StudentsView` + `StudentDirectoryTable` — searchable table with name/email/batch/active/status/actions |
| Multi-select | Row + header checkboxes; selection drives `StudentBulkBar` |
| Persisted bulk/manual op | `applyBulkStudentPatch` → `PATCH /api/v1/admin/students/{id}`; confirmation via `ConfirmBulkDialog`; before/after captured in `data-testid="students-bulk-proof"` and covered by `bulkStudentOps.test.ts` (activate + batch assign) |
| Empty state | `data-testid="students-directory-empty"` when filters/list empty |
| Error state | Banner `students-directory-error` + empty error `students-directory-error-empty` on load/bulk failure (no fake success) |
| No drag-and-drop | `BoardView` re-exports `StudentsView`; no `draggable` / drop handlers in students UI |
| Bulk Upload hidden | Documented in `HIDDEN_CAPABILITIES.md` — preview/commit APIs missing |
| Groups/tags hidden | Same note — no persistent backend |
| Workflow stage | Status column + filter only (derived); not a Kanban board |

## Test commands

```bash
npx vitest run src/components/admin/students/filterStudents.test.ts src/components/admin/students/bulkStudentOps.test.ts
```

## Result (2026-07-26)

`8 passed` across `filterStudents.test.ts` + `bulkStudentOps.test.ts` (directory filters, multi-id activate before→after merge, batch assign with partial failure / no fake success).
