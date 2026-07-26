import { describe, expect, it } from 'vitest'

import type {
  AdminActivityLog,
  AdminBatch,
  AdminFeedbackItem,
  AdminMetrics,
  AdminMonthlyKpis,
  AdminPlatformOverview,
  AdminUserActivity,
} from '@/lib/api'

import {
  buildAttentionItems,
  buildPendingOpsCount,
  buildPrimaryKpis,
  buildRecentActivity,
  countFailedUserOps,
  countPendingFeedback,
  countSchedulingGaps,
} from './dashboardOpsModel'

const overview = {
  total_users: 100,
  active_users: 80,
  total_admins: 3,
  total_batches: 10,
  active_batches: 6,
  total_jobs_open: 12,
  total_jobs_closed: 2,
  total_job_applications: 40,
  total_hires: 5,
  catalog_quizzes: 20,
  catalog_projects: 8,
  waitlist_pending: 4,
  waitlist_approved: 10,
  waitlist_rejected: 1,
} satisfies AdminPlatformOverview

const metrics = {
  total_students: 90,
  total_admins: 3,
  active_students: 75,
  inactive_students: 15,
  average_credits: 12.5,
  average_xp_points: 200,
} satisfies AdminMetrics

const monthlyKpis = {
  month_label: 'July 2026',
  total_enrolled_students: 90,
  enquiries_this_month: 7,
  classes_starting_this_month: 2,
  classes_completing_this_month: 1,
  active_classes_running: 6,
  open_jobs: 12,
  hires_this_month: 1,
} satisfies AdminMonthlyKpis

describe('dashboardOpsModel', () => {
  it('builds five primary KPIs from workspace fields only', () => {
    const pendingOps = buildPendingOpsCount({
      waitlistPending: overview.waitlist_pending,
      pendingFeedback: 2,
      overviewReady: true,
    })
    const kpis = buildPrimaryKpis({
      overview,
      metrics,
      monthlyKpis,
      pendingOps,
      ready: true,
    })

    expect(kpis).toHaveLength(5)
    expect(kpis.map((k) => k.id)).toEqual([
      'active-students',
      'active-batches',
      'active-classes',
      'pending-ops',
      'jobs-health',
    ])
    expect(kpis[0]?.value).toBe(75)
    expect(kpis[3]?.value).toBe(6)
    expect(kpis[4]?.value).toBe(12)
  })

  it('shows dashes while not ready', () => {
    const kpis = buildPrimaryKpis({
      overview: null,
      metrics: null,
      monthlyKpis: null,
      pendingOps: null,
      ready: false,
    })
    expect(kpis.every((k) => k.value === '—')).toBe(true)
  })

  it('omits attention items when counts are zero', () => {
    expect(
      buildAttentionItems({
        waitlistPending: 0,
        pendingFeedback: 0,
        failedOps: 0,
        schedulingGaps: 0,
      }),
    ).toEqual([])
  })

  it('includes only supported attention signals with positive counts', () => {
    const items = buildAttentionItems({
      waitlistPending: 3,
      pendingFeedback: 1,
      failedOps: 2,
      schedulingGaps: 4,
    })
    expect(items.map((i) => i.id)).toEqual(['waitlist', 'feedback', 'failed-ops', 'scheduling-gaps'])
    expect(items.every((i) => i.count > 0)).toBe(true)
  })

  it('counts pending feedback, mentor gaps, and failed ops from real rows', () => {
    const feedback = [
      { status: 'pending' },
      { status: 'reviewed' },
      { status: 'pending' },
    ] as AdminFeedbackItem[]
    expect(countPendingFeedback(feedback)).toBe(2)

    const batches = [
      { mentor_name: 'Ada' },
      { mentor_name: null },
      { mentor_name: '  ' },
    ] as AdminBatch[]
    expect(countSchedulingGaps(batches)).toBe(2)

    const activity = [
      { status_code: 200 },
      { status_code: 404 },
      { status_code: 500 },
      { status_code: null },
    ] as AdminUserActivity[]
    expect(countFailedUserOps(activity)).toBe(2)
  })

  it('sorts recent admin activity newest first', () => {
    const logs = [
      { id: 1, action: 'older', details: null, created_at: '2026-01-01T10:00:00Z' },
      { id: 2, action: 'newer', details: 'x', created_at: '2026-07-01T10:00:00Z' },
    ] as AdminActivityLog[]
    const recent = buildRecentActivity(logs, 1)
    expect(recent).toHaveLength(1)
    expect(recent[0]?.title).toBe('newer')
  })
})
