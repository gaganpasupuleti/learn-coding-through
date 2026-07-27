import { describe, expect, it } from 'vitest'

import type { AdminBatch, AdminStudent } from '@/lib/api'

import {
  STUDENT_IMPORT_HEADERS,
  buildAddTagsCsv,
  buildAssignBatchCsv,
  buildStudentTemplateCsv,
  parseTagInput,
  resolveBatchCodeForStudent,
} from './facultyStudentImport'

function student(partial: Partial<AdminStudent> & Pick<AdminStudent, 'id' | 'email' | 'full_name'>): AdminStudent {
  return {
    role: 'student',
    xp_points: 0,
    streak_days: 0,
    credit_balance: 0,
    selected_role_id: null,
    cohort_name: null,
    batch_name: null,
    is_active: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...partial,
  }
}

const batches: AdminBatch[] = [
  {
    id: 1,
    batch_code: 'cq-spring-26',
    name: 'Spring 26',
    track: 'FS',
    days: 'Mon',
    time_ist: '7pm',
    mode: 'online',
    mentor_name: null,
    start_date: '2026-01-01',
    seats_total: 30,
    seats_filled: 0,
  },
]

describe('facultyStudentImport', () => {
  it('builds a Student_Batch_Upload template with required headers', () => {
    const csv = buildStudentTemplateCsv()
    expect(csv.startsWith(`${STUDENT_IMPORT_HEADERS.join(',')}\n`)).toBe(true)
    expect(csv).toContain('batch_code')
    expect(csv).toContain('student_tags')
    expect(csv.toLowerCase()).not.toContain('password')
  })

  it('resolves batch_code from preferred code or batch name', () => {
    const row = student({ id: 1, email: 'a@b.com', full_name: 'A', batch_name: 'Spring 26' })
    expect(resolveBatchCodeForStudent(row, batches)).toBe('cq-spring-26')
    expect(resolveBatchCodeForStudent(row, batches, 'cq-other')).toBe('cq-other')
    expect(resolveBatchCodeForStudent(student({ id: 2, email: 'c@d.com', full_name: 'C' }), batches)).toBeNull()
  })

  it('builds assign-batch and add-tags CSV without inventing passwords', () => {
    const rows = [
      student({ id: 1, email: 'a@b.com', full_name: 'Ada', batch_name: 'Spring 26' }),
      student({ id: 2, email: 'b@c.com', full_name: 'Bea', batch_name: 'Spring 26' }),
    ]
    const assign = buildAssignBatchCsv(rows, 'cq-spring-26')
    expect(assign).toContain('UPDATE,a@b.com,Ada,cq-spring-26')
    expect(assign.toLowerCase()).not.toContain('password')

    expect(parseTagInput('alpha, beta|gamma')).toEqual(['alpha', 'beta', 'gamma'])
    const { csv, missingBatch } = buildAddTagsCsv(rows, batches, ['priority', 'mentor'])
    expect(missingBatch).toHaveLength(0)
    expect(csv).toContain('priority|mentor')
  })
})
