import { describe, expect, it, vi } from 'vitest'

import type { AdminStudent } from '@/lib/api'

import {
  applyBulkStudentPatch,
  describeBulkPayload,
  mergeStudentsAfterBulk,
} from './bulkStudentOps'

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

describe('applyBulkStudentPatch', () => {
  it('persists activate for each selected id and returns before/after-ready rows', async () => {
    const before = [
      student({ id: 10, full_name: 'A', is_active: false, batch_name: 'Old' }),
      student({ id: 11, full_name: 'B', is_active: false, batch_name: 'Old' }),
    ]
    const updater = vi.fn(async (_token: string, id: number, payload: { is_active?: boolean }) => {
      const row = before.find((item) => item.id === id)!
      return { ...row, ...payload }
    })

    const result = await applyBulkStudentPatch('tok', [10, 11], { is_active: true }, updater)

    expect(updater).toHaveBeenCalledTimes(2)
    expect(updater).toHaveBeenNthCalledWith(1, 'tok', 10, { is_active: true })
    expect(updater).toHaveBeenNthCalledWith(2, 'tok', 11, { is_active: true })
    expect(result.failed).toEqual([])
    expect(result.updated.map((row) => ({ id: row.id, is_active: row.is_active }))).toEqual([
      { id: 10, is_active: true },
      { id: 11, is_active: true },
    ])

    const merged = mergeStudentsAfterBulk(before, result.updated)
    expect(merged.every((row) => row.is_active)).toBe(true)
  })

  it('assigns batch_name via PATCH and does not invent success on failure', async () => {
    const updater = vi.fn(async (_token: string, id: number) => {
      if (id === 2) throw new Error('server 500')
      return student({ id, full_name: 'Ok', batch_name: 'Spring-26' })
    })

    const result = await applyBulkStudentPatch('tok', [1, 2], { batch_name: 'Spring-26' }, updater)

    expect(result.updated).toHaveLength(1)
    expect(result.updated[0]?.batch_name).toBe('Spring-26')
    expect(result.failed).toEqual([{ id: 2, error: 'server 500' }])
  })
})

describe('describeBulkPayload', () => {
  it('summarizes supported API fields only', () => {
    expect(describeBulkPayload({ is_active: false, batch_name: 'X' })).toBe('deactivate, batch → X')
  })
})
