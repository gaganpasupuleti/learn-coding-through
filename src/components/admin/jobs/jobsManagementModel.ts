/** Faculty-facing Jobs Management helpers (no internal ops naming). */

export type JobsManagementTabId = 'jobs' | 'review' | 'import'

export type JobsManagementCapabilities = {
  /** GET /api/admin/jobs/stats */
  stats: boolean
  /** GET /api/admin/jobs/enrichment/summary + /review */
  enrichmentReview: boolean
  /** POST enrichment import-preview + import-commit */
  enrichmentImport: boolean
}

export const JOBS_MANAGEMENT_TAB_LABELS: Record<JobsManagementTabId, string> = {
  jobs: 'Jobs',
  review: 'Review Queue',
  import: 'Import Status',
}

export const JOBS_MANAGEMENT_COPY = {
  title: 'Jobs Management',
  description: 'Monitor student-visible jobs, review pending listings, and track import status.',
  accessHint: 'Must match ADMIN_JOB_KEY in the backend environment.',
  studentVisible: 'Student-visible',
  invalidLinks: 'Invalid / expired links',
  pendingReview: 'Pending review',
  approved: 'Approved',
  rejected: 'Rejected',
  live: 'Live',
  lastRefresh: 'Last refresh',
  lastCleanup: 'Last link check',
  emptyJobs: 'No jobs match this filter.',
  emptyReview: 'Nothing in the review queue.',
  emptyImport: 'Upload a CSV to validate before import.',
} as const

/** Strings that must never appear in faculty Jobs Management UI copy. */
export const FACULTY_JOBS_BANNED_PATTERN =
  /jobspy|sister[- ]?repo|codequest-jobs-ops|run_job_auto_refresh|run_job_link_cleanup|\bscrap(e|ing|er)\b/i

export function isFacultySafeJobsCopy(text: string): boolean {
  return !FACULTY_JOBS_BANNED_PATTERN.test(text)
}

export function resolveJobsManagementTabs(
  caps: JobsManagementCapabilities,
): JobsManagementTabId[] {
  const tabs: JobsManagementTabId[] = []
  if (caps.stats) tabs.push('jobs')
  if (caps.enrichmentReview) tabs.push('review')
  if (caps.enrichmentImport) tabs.push('import')
  return tabs
}

export function pickInitialJobsTab(
  tabs: JobsManagementTabId[],
  preferred?: JobsManagementTabId,
): JobsManagementTabId | null {
  if (tabs.length === 0) return null
  if (preferred && tabs.includes(preferred)) return preferred
  return tabs[0]
}

export type JobsManagementKpis = {
  totalJobs: number
  studentVisible: number
  invalidOrExpiredLinks: number
  pendingReview: number | null
  approved: number | null
  rejected: number | null
  live: number | null
  lastRefreshAt: string | null
  lastCleanupAt: string | null
}

export function buildJobsManagementKpis(input: {
  totalJobs?: number
  activeJobs?: number
  expiredJobs?: number
  linkFailedJobs?: number
  lastAutoRefreshAt?: string | null
  lastCleanupAt?: string | null
  pendingCount?: number
  needsReviewCount?: number
  approvedCount?: number
  rejectedCount?: number
  liveCount?: number
  hasEnrichmentSummary: boolean
}): JobsManagementKpis {
  const pending =
    (input.pendingCount ?? 0) + (input.needsReviewCount ?? 0)
  return {
    totalJobs: input.totalJobs ?? 0,
    studentVisible: input.activeJobs ?? 0,
    invalidOrExpiredLinks: (input.expiredJobs ?? 0) + (input.linkFailedJobs ?? 0),
    pendingReview: input.hasEnrichmentSummary ? pending : null,
    approved: input.hasEnrichmentSummary ? (input.approvedCount ?? 0) : null,
    rejected: input.hasEnrichmentSummary ? (input.rejectedCount ?? 0) : null,
    live: input.hasEnrichmentSummary ? (input.liveCount ?? 0) : null,
    lastRefreshAt: input.lastAutoRefreshAt ?? null,
    lastCleanupAt: input.lastCleanupAt ?? null,
  }
}
