# Students + Batches bulk ops — output proof

**Branch:** `phase-31b-f-batches-students-ui`  
**Worktree:** `learn-coding-through-phase-31b-f`  
**Agent:** F — Batches / Students UI (faculty)

| Gate | Evidence |
|------|----------|
| Batches template / export / preview / commit | `BatchCatalogImportPanel` → D APIs |
| Batches show `batch_code` | `formatBatchCode` / list + detail panes |
| Import history (persisted jobs) | `ImportHistoryPanel` filters `*_import_commit` activity |
| Students Bulk Upload tab | `StudentBulkUploadPanel` preview → confirm → commit |
| Downloadable row errors | `downloadRowErrorsCsv` |
| Manual checkbox + activate/deactivate | existing PATCH bulk path |
| Assign batch by `batch_code` | import UPDATE preview/commit |
| Add tags (persisted) | import UPDATE with `student_tags` |
| No DnD / no localStorage tags | documented; remove tags blocked honestly |

## Test commands

```bash
npx vitest run src/components/admin/batches/batchWorkspaceModel.test.ts src/components/admin/batches/facultyRosterApi.test.ts src/components/admin/students/filterStudents.test.ts src/components/admin/students/bulkStudentOps.test.ts src/components/admin/students/facultyStudentImport.test.ts
```
