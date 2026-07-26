import { describe, expect, it } from 'vitest'

import type { AdminStudent } from '@/lib/api'

import { filterDirectoryStudents, uniqueBatchNames, type StagedStudent } from './filterStudents'

function student(partial: Partial<AdminStudent> & Pick<AdminStudent, 'id' | 'full_name'>): AdminStudent {
  return {
    email: `${partial.id}@example.com`,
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

function staged(
  partial: Partial<AdminStudent> & Pick<AdminStudent, 'id' | 'full_name'>,
  stage: StagedStudent['stage'],
): StagedStudent {
  return { ...student(partial), stage }
}

describe('filterDirectoryStudents', () => {
  const rows: StagedStudent[] = [
    staged({ id: 1, full_name: 'Ada Lovelace', batch_name: 'Batch A', is_active: true }, 'enrolled'),
    staged({ id: 2, full_name: 'Alan Turing', batch_name: 'Batch B', is_active: false }, 'needs_attention'),
    staged({ id: 3, full_name: 'Grace Hopper', batch_name: null, is_active: true }, 'new'),
  ]

  it('filters by search across name and batch', () => {
    const result = filterDirectoryStudents(rows, {
      search: 'batch a',
      active: 'all',
      batch: '',
      stage: 'all',
    })
    expect(result.map((r) => r.id)).toEqual([1])
  })

  it('filters by active / inactive', () => {
    expect(
      filterDirectoryStudents(rows, { search: '', active: 'inactive', batch: '', stage: 'all' }).map((r) => r.id),
    ).toEqual([2])
    expect(
      filterDirectoryStudents(rows, { search: '', active: 'active', batch: '', stage: 'all' }).map((r) => r.id),
    ).toEqual([1, 3])
  })

  it('filters by derived stage (no DnD board)', () => {
    expect(
      filterDirectoryStudents(rows, { search: '', active: 'all', batch: '', stage: 'new' }).map((r) => r.id),
    ).toEqual([3])
  })

  it('filters by batch substring', () => {
    expect(
      filterDirectoryStudents(rows, { search: '', active: 'all', batch: 'b', stage: 'all' }).map((r) => r.id),
    ).toEqual([1, 2])
  })
})

describe('uniqueBatchNames', () => {
  it('returns sorted unique batch names', () => {
    expect(
      uniqueBatchNames([
        student({ id: 1, full_name: 'A', batch_name: 'Zeta' }),
        student({ id: 2, full_name: 'B', batch_name: 'Alpha' }),
        student({ id: 3, full_name: 'C', batch_name: 'Alpha' }),
        student({ id: 4, full_name: 'D', batch_name: null }),
      ]),
    ).toEqual(['Alpha', 'Zeta'])
  })
})
