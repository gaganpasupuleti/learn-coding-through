import type {
  AdminActivityLog,
  AdminBatch,
  AdminFeedbackItem,
  AdminMetrics,
  AdminMonthlyKpis,
  AdminPlatformOverview,
  AdminUserActivity,
} from '@/lib/api'

import type { AdminSection } from '../types'

export type DashboardDisplayValue = string | number

export type PrimaryKpi = {
  id: string
  label: string
  value: DashboardDisplayValue
  hint?: string
  section?: AdminSection
}

export type AttentionItem = {
  id: string
  label: string
  count: number
  section: AdminSection
  tone: 'amber' | 'red' | 'slate'
}

export type OpsMetric = {
  label: string
  value: DashboardDisplayValue
}

export type OpsSection = {
  id: string
  title: string
  section: AdminSection
  metrics: OpsMetric[]
}

function numOrDash(value: number | null | undefined, ready: boolean): DashboardDisplayValue {
  if (value == null) return ready ? 0 : '—'
  return value
}

export function countPendingFeedback(feedback: AdminFeedbackItem[]): number {
  return feedback.filter((f) => f.status === 'pending').length
}

/** Batches missing a mentor assignment — real scheduling gap from batch rows. */
export function countSchedulingGaps(batches: AdminBatch[]): number {
  return batches.filter((b) => !(b.mentor_name ?? '').trim()).length
}

/** User activity rows with HTTP client/server errors in the scoped list. */
export function countFailedUserOps(entries: AdminUserActivity[]): number {
  return entries.filter((e) => e.status_code != null && e.status_code >= 400).length
}

export function buildPendingOpsCount(input: {
  waitlistPending: number | null | undefined
  pendingFeedback: number
  overviewReady: boolean
}): number | null {
  if (!input.overviewReady && input.waitlistPending == null) return null
  return (input.waitlistPending ?? 0) + input.pendingFeedback
}

export function buildPrimaryKpis(input: {
  overview: AdminPlatformOverview | null
  metrics: AdminMetrics | null
  monthlyKpis: AdminMonthlyKpis | null
  pendingOps: number | null
  ready: boolean
}): PrimaryKpi[] {
  const { overview, metrics, monthlyKpis, pendingOps, ready } = input

  const activeStudents = metrics?.active_students ?? overview?.active_users
  const activeBatches = overview?.active_batches ?? monthlyKpis?.active_classes_running
  const activeClasses = monthlyKpis?.active_classes_running ?? overview?.active_batches
  const openJobs = overview?.total_jobs_open ?? monthlyKpis?.open_jobs

  const classHint =
    monthlyKpis != null
      ? `${monthlyKpis.classes_starting_this_month} starting · ${monthlyKpis.classes_completing_this_month} completing`
      : undefined

  const jobsHint =
    overview != null
      ? `${overview.total_job_applications} apps · ${overview.total_hires} hires`
      : monthlyKpis != null
        ? `${monthlyKpis.hires_this_month} hires this month`
        : undefined

  return [
    {
      id: 'active-students',
      label: 'Active students',
      value: numOrDash(activeStudents, ready),
      section: 'students',
    },
    {
      id: 'active-batches',
      label: 'Active batches',
      value: numOrDash(activeBatches, ready),
      section: 'classes',
    },
    {
      id: 'active-classes',
      label: 'Active classes',
      value: numOrDash(activeClasses, ready),
      hint: classHint,
      section: 'classes',
    },
    {
      id: 'pending-ops',
      label: 'Pending ops',
      value: pendingOps == null ? (ready ? 0 : '—') : pendingOps,
      hint: 'Waitlist + feedback',
      section: 'access',
    },
    {
      id: 'jobs-health',
      label: 'Open jobs',
      value: numOrDash(openJobs, ready),
      hint: jobsHint,
      section: 'jobspy-ops',
    },
  ]
}

/** Attention rows only when count > 0 and backed by workspace data. */
export function buildAttentionItems(input: {
  waitlistPending: number
  pendingFeedback: number
  failedOps: number
  schedulingGaps: number
}): AttentionItem[] {
  const items: AttentionItem[] = []

  if (input.waitlistPending > 0) {
    items.push({
      id: 'waitlist',
      label: 'Pending waitlist',
      count: input.waitlistPending,
      section: 'access',
      tone: 'amber',
    })
  }
  if (input.pendingFeedback > 0) {
    items.push({
      id: 'feedback',
      label: 'Feedback to review',
      count: input.pendingFeedback,
      section: 'feedback',
      tone: 'amber',
    })
  }
  if (input.failedOps > 0) {
    items.push({
      id: 'failed-ops',
      label: 'Failed user requests',
      count: input.failedOps,
      section: 'activity',
      tone: 'red',
    })
  }
  if (input.schedulingGaps > 0) {
    items.push({
      id: 'scheduling-gaps',
      label: 'Batches without mentor',
      count: input.schedulingGaps,
      section: 'classes',
      tone: 'slate',
    })
  }

  return items
}

export function buildOpsSections(input: {
  overview: AdminPlatformOverview | null
  metrics: AdminMetrics | null
  monthlyKpis: AdminMonthlyKpis | null
  pendingFeedback: number
  ready: boolean
}): OpsSection[] {
  const { overview, metrics, monthlyKpis, pendingFeedback, ready } = input

  return [
    {
      id: 'learning',
      title: 'Learning',
      section: 'students',
      metrics: [
        { label: 'Active students', value: numOrDash(metrics?.active_students ?? overview?.active_users, ready) },
        { label: 'Active batches', value: numOrDash(overview?.active_batches, ready) },
        { label: 'Enrolled', value: numOrDash(monthlyKpis?.total_enrolled_students, ready) },
        { label: 'Enquiries', value: numOrDash(monthlyKpis?.enquiries_this_month, ready) },
      ],
    },
    {
      id: 'jobs',
      title: 'Jobs & enrichment',
      section: 'jobspy-ops',
      metrics: [
        { label: 'Open jobs', value: numOrDash(overview?.total_jobs_open ?? monthlyKpis?.open_jobs, ready) },
        { label: 'Applications', value: numOrDash(overview?.total_job_applications, ready) },
        { label: 'Hires', value: numOrDash(overview?.total_hires ?? monthlyKpis?.hires_this_month, ready) },
        { label: 'Closed jobs', value: numOrDash(overview?.total_jobs_closed, ready) },
      ],
    },
    {
      id: 'assessments',
      title: 'Assessments',
      section: 'quizzes',
      metrics: [
        { label: 'Quizzes', value: numOrDash(overview?.catalog_quizzes, ready) },
        { label: 'Projects', value: numOrDash(overview?.catalog_projects, ready) },
        { label: 'Avg credits', value: numOrDash(metrics?.average_credits, ready) },
        { label: 'Avg XP', value: numOrDash(metrics?.average_xp_points, ready) },
      ],
    },
    {
      id: 'communication',
      title: 'Communication',
      section: 'feedback',
      metrics: [
        { label: 'Waitlist pending', value: numOrDash(overview?.waitlist_pending, ready) },
        { label: 'Waitlist approved', value: numOrDash(overview?.waitlist_approved, ready) },
        { label: 'Feedback pending', value: ready ? pendingFeedback : '—' },
        { label: 'Admins', value: numOrDash(overview?.total_admins ?? metrics?.total_admins, ready) },
      ],
    },
  ]
}

export type RecentActivityItem = {
  id: string
  title: string
  detail: string
  at: string
}

export function buildRecentActivity(
  logs: AdminActivityLog[],
  limit = 8,
): RecentActivityItem[] {
  return [...logs]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, limit)
    .map((log) => ({
      id: `admin-${log.id}`,
      title: log.action,
      detail: log.details?.trim() || 'No details',
      at: log.created_at_ist || log.created_at,
    }))
}
