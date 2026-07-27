import { describe, expect, it } from 'vitest'

import type { AdminBatch, AdminClassInsights } from '@/lib/api'

import {
  SCHEDULE_FOLLOW_UP_NOTE,
  batchDetailFields,
  filterBatches,
  formatBatchCode,
  formatSeatSummary,
  formatStandingCadence,
  rosterCount,
} from './batchWorkspaceModel'

const sampleBatches: AdminBatch[] = [
  {
    id: 12,
    batch_code: 'cq-cohort-alpha',
    name: 'Cohort Alpha',
    track: 'Full Stack',
    days: 'Mon Wed',
    time_ist: '19:00',
    mode: 'online',
    mentor_name: 'Ada Mentor',
    start_date: '2026-08-01',
    seats_total: 30,
    seats_filled: 8,
  },
  {
    id: 44,
    batch_code: 'cq-evening-ds',
    name: 'Evening DS',
    track: 'Data Science',
    days: 'Tue Thu',
    time_ist: '20:30',
    mode: 'hybrid',
    mentor_name: null,
    start_date: '2026-09-15',
    seats_total: 25,
    seats_filled: 0,
  },
]

describe('batchWorkspaceModel', () => {
  it('filters by batch_code, name, track, mentor, mode, and cadence — not numeric id', () => {
    expect(filterBatches(sampleBatches, 'cq-cohort').map((b) => b.batch_code)).toEqual(['cq-cohort-alpha'])
    expect(filterBatches(sampleBatches, '12')).toHaveLength(0)
    expect(filterBatches(sampleBatches, 'data').map((b) => b.batch_code)).toEqual(['cq-evening-ds'])
    expect(filterBatches(sampleBatches, 'ada').map((b) => b.batch_code)).toEqual(['cq-cohort-alpha'])
    expect(filterBatches(sampleBatches, 'hybrid').map((b) => b.batch_code)).toEqual(['cq-evening-ds'])
    expect(filterBatches(sampleBatches, 'mon').map((b) => b.batch_code)).toEqual(['cq-cohort-alpha'])
    expect(filterBatches(sampleBatches, '')).toHaveLength(2)
    expect(filterBatches(sampleBatches, 'groups')).toHaveLength(0)
  })

  it('formats batch_code for faculty, seats, and standing cadence', () => {
    expect(formatBatchCode(sampleBatches[0])).toBe('cq-cohort-alpha')
    expect(formatBatchCode({ id: 9, name: 'Fallback', batch_code: '' })).toBe('Fallback')
    expect(formatSeatSummary(sampleBatches[0])).toBe('8/30 seats')
    expect(formatStandingCadence(sampleBatches[0])).toBe('Mon Wed · 19:00')
  })

  it('uses insights roster length only when insights match the selected batch', () => {
    const insights = {
      batch: sampleBatches[0],
      attendance_pie: [],
      project_status_pie: [],
      students: [
        {
          user_id: 1,
          full_name: 'A',
          enrollment_role: 'student',
          college_info: null,
          year_or_grad: null,
          attendance_pct: 90,
          project_title: null,
          project_status: 'not_started',
        },
        {
          user_id: 2,
          full_name: 'B',
          enrollment_role: 'student',
          college_info: null,
          year_or_grad: null,
          attendance_pct: 80,
          project_title: null,
          project_status: 'in_progress',
        },
      ],
    } as AdminClassInsights

    expect(rosterCount(sampleBatches[0], insights)).toBe(2)
    expect(rosterCount(sampleBatches[1], insights)).toBe(0)
    expect(rosterCount(sampleBatches[0], null)).toBe(8)
  })

  it('exposes faculty-facing detail fields with batch_code, without schedule or groups claims', () => {
    const fields = batchDetailFields(sampleBatches[0])
    expect(fields.map((f) => f.key)).toEqual([
      'code',
      'name',
      'track',
      'mentor',
      'cadence',
      'mode',
      'start',
      'seats',
    ])
    expect(fields.find((f) => f.key === 'code')?.label).toBe('Batch code')
    expect(fields.find((f) => f.key === 'code')?.value).toBe('cq-cohort-alpha')
    expect(fields.find((f) => f.key === 'mentor')?.value).toBe('Ada Mentor')
    expect(fields.some((f) => /group/i.test(f.label))).toBe(false)
    expect(SCHEDULE_FOLLOW_UP_NOTE.toLowerCase()).toContain('not wired')
    expect(SCHEDULE_FOLLOW_UP_NOTE.toLowerCase()).not.toContain('groups')
  })
})
