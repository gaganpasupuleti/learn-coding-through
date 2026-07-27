import { describe, expect, it } from 'vitest'

import type { AdminActivityLog } from '@/lib/api'

import {
  canCommitFacultyImport,
  importHistoryKindFromAction,
  mapActivityToImportHistory,
  parseImportJobId,
  previewHasBlockingRejects,
  rowErrorsToCsv,
  type FacultyImportPreview,
} from './facultyRosterApi'

function preview(partial: Partial<FacultyImportPreview> = {}): FacultyImportPreview {
  return {
    preview_token: 'tok-1',
    checksum: 'sha256:abc',
    kind: 'batch_catalog',
    forecast: { insert: 1, update: 0, archive: 0, delete: 0, skip: 0, reject: 0 },
    impact: {},
    rows: [],
    errors: [],
    ...partial,
  }
}

describe('facultyRosterApi helpers', () => {
  it('allows commit only after a successful preview token is current', () => {
    expect(canCommitFacultyImport(preview(), true)).toBe(true)
    expect(canCommitFacultyImport(preview({ preview_token: '' }), true)).toBe(false)
    expect(canCommitFacultyImport(preview(), false)).toBe(false)
    expect(canCommitFacultyImport(null, true)).toBe(false)
  })

  it('flags preview rejects and builds downloadable row-error CSV', () => {
    expect(previewHasBlockingRejects(preview({ forecast: { ...preview().forecast, reject: 2 } }))).toBe(true)
    expect(previewHasBlockingRejects(preview({ errors: [{ row: 3, detail: 'bad' }] }))).toBe(true)
    expect(previewHasBlockingRejects(preview())).toBe(false)
    expect(rowErrorsToCsv([{ row: 4, detail: 'missing batch_code' }])).toContain('4,"missing batch_code"')
  })

  it('maps persisted import-commit activity only (not localStorage)', () => {
    expect(parseImportJobId('job=42 inserted=1 updated=0')).toBe(42)
    expect(importHistoryKindFromAction('batch_import_commit')).toBe('batch_catalog')
    expect(importHistoryKindFromAction('student_import_commit')).toBe('student_batch')

    const logs: AdminActivityLog[] = [
      {
        id: 1,
        admin_user_id: 9,
        target_user_id: null,
        action: 'batch_import_commit',
        details: 'job=7 inserted=2 updated=1',
        created_at: '2026-07-27T00:00:00Z',
      },
      {
        id: 2,
        admin_user_id: 9,
        target_user_id: null,
        action: 'student_created',
        details: 'not an import job',
        created_at: '2026-07-27T00:01:00Z',
      },
      {
        id: 3,
        admin_user_id: 9,
        target_user_id: null,
        action: 'student_import_commit',
        details: 'job=8 inserted=3 updated=0',
        created_at: '2026-07-27T00:02:00Z',
      },
    ]

    const history = mapActivityToImportHistory(logs)
    expect(history).toHaveLength(2)
    expect(history[0]?.import_job_id).toBe(7)
    expect(history[1]?.kind).toBe('student_batch')
  })
})
