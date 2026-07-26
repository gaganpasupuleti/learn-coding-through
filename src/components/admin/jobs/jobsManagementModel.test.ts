import { describe, expect, it } from 'vitest'

import {
  JOBS_MANAGEMENT_COPY,
  JOBS_MANAGEMENT_TAB_LABELS,
  buildJobsManagementKpis,
  isFacultySafeJobsCopy,
  pickInitialJobsTab,
  resolveJobsManagementTabs,
} from './jobsManagementModel'

describe('resolveJobsManagementTabs', () => {
  it('shows only API-supported tabs', () => {
    expect(
      resolveJobsManagementTabs({
        stats: true,
        enrichmentReview: true,
        enrichmentImport: true,
      }),
    ).toEqual(['jobs', 'review', 'import'])

    expect(
      resolveJobsManagementTabs({
        stats: true,
        enrichmentReview: false,
        enrichmentImport: false,
      }),
    ).toEqual(['jobs'])

    expect(
      resolveJobsManagementTabs({
        stats: false,
        enrichmentReview: true,
        enrichmentImport: true,
      }),
    ).toEqual(['review', 'import'])
  })

  it('hides empty unsupported tab sets', () => {
    expect(
      resolveJobsManagementTabs({
        stats: false,
        enrichmentReview: false,
        enrichmentImport: false,
      }),
    ).toEqual([])
  })
})

describe('pickInitialJobsTab', () => {
  it('prefers an available tab and falls back to first', () => {
    expect(pickInitialJobsTab(['jobs', 'review'], 'review')).toBe('review')
    expect(pickInitialJobsTab(['jobs', 'import'], 'review')).toBe('jobs')
    expect(pickInitialJobsTab([], 'jobs')).toBeNull()
  })
})

describe('buildJobsManagementKpis', () => {
  it('maps stats + enrichment summary into faculty KPIs', () => {
    const kpis = buildJobsManagementKpis({
      totalJobs: 42,
      activeJobs: 30,
      expiredJobs: 5,
      linkFailedJobs: 2,
      lastAutoRefreshAt: '2026-07-26T10:00:00Z',
      lastCleanupAt: '2026-07-26T09:00:00Z',
      pendingCount: 3,
      needsReviewCount: 4,
      approvedCount: 10,
      rejectedCount: 1,
      liveCount: 8,
      hasEnrichmentSummary: true,
    })

    expect(kpis.totalJobs).toBe(42)
    expect(kpis.studentVisible).toBe(30)
    expect(kpis.invalidOrExpiredLinks).toBe(7)
    expect(kpis.pendingReview).toBe(7)
    expect(kpis.approved).toBe(10)
    expect(kpis.rejected).toBe(1)
    expect(kpis.live).toBe(8)
  })

  it('omits review status KPIs when enrichment summary is unavailable', () => {
    const kpis = buildJobsManagementKpis({
      totalJobs: 10,
      activeJobs: 8,
      expiredJobs: 1,
      linkFailedJobs: 0,
      hasEnrichmentSummary: false,
    })
    expect(kpis.pendingReview).toBeNull()
    expect(kpis.approved).toBeNull()
    expect(kpis.rejected).toBeNull()
    expect(kpis.live).toBeNull()
  })
})

describe('faculty Jobs Management copy', () => {
  it('uses faculty labels without JobSpy or sister-repo/script strings', () => {
    const corpus = [
      JOBS_MANAGEMENT_COPY.title,
      JOBS_MANAGEMENT_COPY.description,
      JOBS_MANAGEMENT_COPY.accessHint,
      ...Object.values(JOBS_MANAGEMENT_TAB_LABELS),
      JOBS_MANAGEMENT_COPY.studentVisible,
      JOBS_MANAGEMENT_COPY.invalidLinks,
      JOBS_MANAGEMENT_COPY.pendingReview,
      JOBS_MANAGEMENT_COPY.lastRefresh,
    ].join('\n')

    expect(isFacultySafeJobsCopy(corpus)).toBe(true)
    expect(JOBS_MANAGEMENT_COPY.title).toBe('Jobs Management')
    expect(JOBS_MANAGEMENT_TAB_LABELS.jobs).toBe('Jobs')
    expect(JOBS_MANAGEMENT_TAB_LABELS.review).toBe('Review Queue')
    expect(JOBS_MANAGEMENT_TAB_LABELS.import).toBe('Import Status')
  })

  it('flags banned internal ops strings', () => {
    expect(isFacultySafeJobsCopy('JobSpy Ops')).toBe(false)
    expect(isFacultySafeJobsCopy('sister-repo sync')).toBe(false)
    expect(isFacultySafeJobsCopy('python scripts/run_job_auto_refresh.py')).toBe(false)
    expect(isFacultySafeJobsCopy('Start scraping now')).toBe(false)
  })
})
