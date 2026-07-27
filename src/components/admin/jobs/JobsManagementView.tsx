import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Download, ExternalLink, FileSpreadsheet, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatDateTimeISTShort } from '@/lib/formatDateTimeIST'
import { cn } from '@/lib/utils'
import {
  exportJobsCsv,
  getJobSpyAdminKey,
  jobspyApi,
  setJobSpyAdminKey,
  type JobEnrichmentImportCommitResponse,
  type JobEnrichmentImportPreviewResponse,
  type JobEnrichmentReviewRow,
  type JobEnrichmentRow,
  type JobEnrichmentSummaryResponse,
  type JobStatsResponse,
} from '@/lib/jobspy-api'
import {
  IMPORT_COMMIT_CONFIRM_TEXT,
  ImportFinalReviewPanel,
} from './ImportFinalReviewPanel'
import {
  JOBS_MANAGEMENT_COPY,
  JOBS_MANAGEMENT_TAB_LABELS,
  buildJobsManagementKpis,
  pickInitialJobsTab,
  resolveJobsManagementTabs,
  type JobsManagementTabId,
} from './jobsManagementModel'
import {
  adminPageEyebrowClass,
  adminPageSubtitleClass,
  adminPageTitleClass,
  adminSectionRootClass,
  adminToolbarClass,
} from '../views/dashboardPolish'

const JOB_LIST_LIMIT = 40

function StatCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string
  value: string
  hint?: string
  accent?: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${accent ?? 'text-slate-900'}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

function formatTs(v: string | null | undefined) {
  return formatDateTimeISTShort(v)
}

function authErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Request failed'
  if (/403|401|Admin access|ADMIN_JOB_KEY/i.test(msg)) {
    return 'Admin access denied. Save the admin access key below (same value as backend ADMIN_JOB_KEY).'
  }
  if (/500|internal/i.test(msg)) return 'Server error. Check backend logs and try again.'
  return msg
}

function sourceLabel(s: string) {
  const m: Record<string, string> = {
    indeed: 'Indeed',
    google: 'Google',
    linkedin: 'LinkedIn',
    naukri: 'Naukri',
    foundit: 'Foundit',
  }
  return m[s] ?? s
}

export type JobsManagementViewProps = {
  initialTab?: JobsManagementTabId
}

export function JobsManagementView({ initialTab }: JobsManagementViewProps = {}) {
  const [adminKeyInput, setAdminKeyInput] = useState(() => getJobSpyAdminKey())
  const [showKeyForm, setShowKeyForm] = useState(!getJobSpyAdminKey())

  const [stats, setStats] = useState<JobStatsResponse | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [statsSupported, setStatsSupported] = useState(false)

  const [enrichment, setEnrichment] = useState<JobEnrichmentSummaryResponse | null>(null)
  const [enrichmentSupported, setEnrichmentSupported] = useState(false)
  const [importSupported, setImportSupported] = useState(false)

  const [reviewRows, setReviewRows] = useState<JobEnrichmentReviewRow[]>([])
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null)
  const [detail, setDetail] = useState<JobEnrichmentRow | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const [roleFilter, setRoleFilter] = useState('all')
  const [cleanupLoading, setCleanupLoading] = useState(false)

  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<JobEnrichmentImportPreviewResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [confirmText, setConfirmText] = useState('')
  const [commitLoading, setCommitLoading] = useState(false)
  const [commitError, setCommitError] = useState<string | null>(null)
  const [commitResult, setCommitResult] = useState<JobEnrichmentImportCommitResponse | null>(null)
  const [previewedSinceCommit, setPreviewedSinceCommit] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [runErrors, setRunErrors] = useState<string[]>([])

  const capabilities = useMemo(
    () => ({
      stats: statsSupported,
      enrichmentReview: enrichmentSupported,
      enrichmentImport: importSupported,
    }),
    [statsSupported, enrichmentSupported, importSupported],
  )

  const tabs = useMemo(() => resolveJobsManagementTabs(capabilities), [capabilities])
  const [activeTab, setActiveTab] = useState<JobsManagementTabId | null>(() =>
    pickInitialJobsTab(
      resolveJobsManagementTabs({ stats: true, enrichmentReview: true, enrichmentImport: true }),
      initialTab,
    ),
  )

  useEffect(() => {
    const next = pickInitialJobsTab(tabs, initialTab ?? activeTab ?? undefined)
    setActiveTab(next)
  }, [tabs, initialTab]) // eslint-disable-line react-hooks/exhaustive-deps -- only re-pick when caps/preferred change

  const kpis = useMemo(
    () =>
      buildJobsManagementKpis({
        totalJobs: stats?.totalJobs,
        activeJobs: stats?.activeJobs,
        expiredJobs: stats?.expiredJobs,
        linkFailedJobs: stats?.linkFailedJobs,
        lastAutoRefreshAt: stats?.lastAutoRefreshAt,
        lastCleanupAt: stats?.lastCleanupAt,
        pendingCount: enrichment?.pending_count,
        needsReviewCount: enrichment?.needs_review_count,
        approvedCount: enrichment?.approved_count,
        rejectedCount: enrichment?.rejected_count,
        liveCount: enrichment?.live_count,
        hasEnrichmentSummary: enrichmentSupported && enrichment !== null,
      }),
    [stats, enrichment, enrichmentSupported],
  )

  const loadAll = useCallback(async () => {
    const key = getJobSpyAdminKey()
    if (!key) {
      setStatsLoading(false)
      setStatsError('Save an admin access key to load Jobs Management.')
      setStatsSupported(false)
      setEnrichmentSupported(false)
      setImportSupported(false)
      return
    }

    setStatsLoading(true)
    setStatsError(null)
    setRunErrors([])

    try {
      await jobspyApi.health()
    } catch {
      setStatsError('Jobs API not reachable. Start the backend and try again.')
      setStatsLoading(false)
      setStatsSupported(false)
      setEnrichmentSupported(false)
      setImportSupported(false)
      return
    }

    try {
      const nextStats = await jobspyApi.getJobStats(key, {
        days: 7,
        limit: JOB_LIST_LIMIT,
        roleId: roleFilter !== 'all' ? roleFilter : undefined,
      })
      setStats(nextStats)
      setStatsSupported(true)
      const errors = (nextStats.recentScrapeRuns ?? [])
        .filter((r) => r.status !== 'success' && (r.errorCount ?? 0) > 0)
        .slice(0, 5)
        .map(
          (r) =>
            `Import #${r.id}: ${r.status}${r.errorCount ? ` (${r.errorCount} errors)` : ''}`,
        )
      setRunErrors(errors)
    } catch (e) {
      setStats(null)
      setStatsSupported(false)
      setStatsError(authErrorMessage(e))
    }

    try {
      const summary = await jobspyApi.getEnrichmentSummary(key)
      setEnrichment(summary)
      setEnrichmentSupported(true)
      setImportSupported(true)
    } catch {
      setEnrichment(null)
      setEnrichmentSupported(false)
      // Import uses the same admin gate; treat as unsupported when summary fails.
      setImportSupported(false)
    } finally {
      setStatsLoading(false)
    }
  }, [roleFilter])

  const loadReview = useCallback(async () => {
    const key = getJobSpyAdminKey()
    if (!key || !enrichmentSupported) return
    setReviewLoading(true)
    setReviewError(null)
    try {
      const res = await jobspyApi.getEnrichmentReview(key)
      setReviewRows(res.rows ?? [])
    } catch (e) {
      setReviewRows([])
      setReviewError(authErrorMessage(e))
      setEnrichmentSupported(false)
    } finally {
      setReviewLoading(false)
    }
  }, [enrichmentSupported])

  useEffect(() => {
    void loadAll()
  }, [loadAll])

  useEffect(() => {
    if (activeTab === 'review' && enrichmentSupported) void loadReview()
  }, [activeTab, enrichmentSupported, loadReview])

  useEffect(() => {
    if (!selectedJobId) {
      setDetail(null)
      return
    }
    const key = getJobSpyAdminKey()
    if (!key) return
    let cancelled = false
    setDetailLoading(true)
    void jobspyApi
      .getEnrichmentDetail(key, selectedJobId)
      .then((row) => {
        if (!cancelled) setDetail(row)
      })
      .catch(() => {
        if (!cancelled) setDetail(null)
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedJobId])

  const saveAdminKey = (e: React.FormEvent) => {
    e.preventDefault()
    setJobSpyAdminKey(adminKeyInput.trim())
    setShowKeyForm(false)
    toast.success('Admin access key saved')
    void loadAll()
  }

  const runCleanup = async () => {
    const key = getJobSpyAdminKey()
    if (!key) {
      setShowKeyForm(true)
      toast.error('Save admin access key first')
      return
    }
    setCleanupLoading(true)
    try {
      const res = await jobspyApi.cleanupLinks(key, 25)
      toast.success(
        `Checked ${res.checkedCount} links — removed ${res.deletedJobs ?? 0} invalid/expired rows`,
      )
      await loadAll()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Link check failed')
    } finally {
      setCleanupLoading(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    setPreviewedSinceCommit(false)
    setConfirmText('')
    setCommitError(null)
    if (file && !file.name.toLowerCase().endsWith('.csv')) {
      setPreviewError('Only .csv files are accepted.')
      setCsvFile(null)
      setPreview(null)
      return
    }
    setPreviewError(null)
    setPreview(null)
    setCsvFile(file)
  }

  const handlePreview = async () => {
    const key = getJobSpyAdminKey()
    if (!key) {
      setPreviewError('Save an admin access key before previewing CSV.')
      return
    }
    if (!csvFile) return
    setPreviewLoading(true)
    setPreviewError(null)
    setCommitError(null)
    try {
      setPreview(await jobspyApi.enrichmentImportPreview(key, csvFile))
      setPreviewedSinceCommit(true)
      setConfirmText('')
      setImportSupported(true)
    } catch (e) {
      setPreviewError(authErrorMessage(e))
      setPreview(null)
      setPreviewedSinceCommit(false)
    } finally {
      setPreviewLoading(false)
    }
  }

  const commitAllowed =
    preview !== null &&
    preview.invalid_rows === 0 &&
    csvFile !== null &&
    previewedSinceCommit &&
    !commitLoading

  const commitEnabled = commitAllowed && confirmText === IMPORT_COMMIT_CONFIRM_TEXT

  const handleCommit = async () => {
    const key = getJobSpyAdminKey()
    if (!key || !csvFile || !preview || !previewedSinceCommit) {
      setCommitError('Preview the CSV before committing.')
      return
    }
    if (preview.invalid_rows > 0) {
      setCommitError('Commit blocked: fix invalid rows and preview again.')
      return
    }
    if (confirmText !== IMPORT_COMMIT_CONFIRM_TEXT) return

    setCommitLoading(true)
    setCommitError(null)
    try {
      const result = await jobspyApi.enrichmentImportCommit(key, csvFile)
      setCommitResult(result)
      setConfirmText('')
      setPreviewedSinceCommit(false)
      await loadAll()
      if (enrichmentSupported) await loadReview()
    } catch (e) {
      setCommitError(authErrorMessage(e))
    } finally {
      setCommitLoading(false)
    }
  }

  const filteredJobs = stats?.latestJobs ?? []

  return (
    <div className={cn(adminSectionRootClass, 'overflow-y-auto pr-1')}>
      <div className="flex min-h-0 flex-1 flex-col gap-4 pb-8">
        <header className={adminToolbarClass}>
          <div className="min-w-0">
            <p className={adminPageEyebrowClass}>Content and careers</p>
            <h2 className={adminPageTitleClass}>{JOBS_MANAGEMENT_COPY.title}</h2>
            <p className={adminPageSubtitleClass}>{JOBS_MANAGEMENT_COPY.description}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={statsLoading}
            onClick={() => void loadAll()}
          >
            {statsLoading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Refresh
          </Button>
        </header>

        {statsError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {statsError}
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 font-semibold text-slate-900">Access</h3>
          {showKeyForm ? (
            <form onSubmit={saveAdminKey} className="flex max-w-xl flex-col gap-3 sm:flex-row">
              <div className="flex-1 space-y-1">
                <Label htmlFor="jobs-admin-key">Admin access key</Label>
                <Input
                  id="jobs-admin-key"
                  type="password"
                  value={adminKeyInput}
                  onChange={(e) => setAdminKeyInput(e.target.value)}
                  placeholder="Enter admin access key"
                />
                <p className="text-xs text-slate-500">{JOBS_MANAGEMENT_COPY.accessHint}</p>
              </div>
              <Button type="submit" className="self-end bg-blue-600 hover:bg-blue-700">
                Save key
              </Button>
            </form>
          ) : (
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-emerald-700">Admin access key configured</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setShowKeyForm(true)}>
                Change
              </Button>
            </div>
          )}
        </section>

        {(statsSupported || enrichmentSupported) && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-semibold text-slate-900">Overview</h3>
              <div className="flex flex-wrap gap-2">
                {statsSupported && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      disabled={cleanupLoading}
                      onClick={() => void runCleanup()}
                    >
                      {cleanupLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                      Check invalid links
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => {
                        const key = getJobSpyAdminKey()
                        if (!key) {
                          toast.error('Save the admin access key first.')
                          return
                        }
                        void exportJobsCsv(key)
                          .then(({ blob, filename }) => {
                            const objUrl = URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = objUrl
                            a.download = filename
                            a.click()
                            URL.revokeObjectURL(objUrl)
                            toast.success(`Downloaded ${filename}`)
                          })
                          .catch((err: unknown) => {
                            toast.error(err instanceof Error ? err.message : String(err))
                          })
                      }}
                    >
                      <Download className="h-4 w-4" />
                      Export CSV
                    </Button>
                  </>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
              <StatCard
                label="Total jobs"
                value={statsLoading ? '…' : String(kpis.totalJobs)}
              />
              <StatCard
                label={JOBS_MANAGEMENT_COPY.studentVisible}
                value={statsLoading ? '…' : String(kpis.studentVisible)}
                accent="text-emerald-700"
              />
              <StatCard
                label={JOBS_MANAGEMENT_COPY.invalidLinks}
                value={statsLoading ? '…' : String(kpis.invalidOrExpiredLinks)}
                accent="text-amber-700"
              />
              {kpis.pendingReview !== null && (
                <StatCard
                  label={JOBS_MANAGEMENT_COPY.pendingReview}
                  value={String(kpis.pendingReview)}
                  accent="text-amber-700"
                />
              )}
              {kpis.approved !== null && (
                <StatCard
                  label={JOBS_MANAGEMENT_COPY.approved}
                  value={String(kpis.approved)}
                  accent="text-emerald-700"
                />
              )}
              {kpis.rejected !== null && (
                <StatCard
                  label={JOBS_MANAGEMENT_COPY.rejected}
                  value={String(kpis.rejected)}
                  accent="text-red-700"
                />
              )}
              {kpis.live !== null && (
                <StatCard label={JOBS_MANAGEMENT_COPY.live} value={String(kpis.live)} />
              )}
              <StatCard
                label={JOBS_MANAGEMENT_COPY.lastRefresh}
                value={statsLoading ? '…' : formatTs(kpis.lastRefreshAt)}
              />
              <StatCard
                label={JOBS_MANAGEMENT_COPY.lastCleanup}
                value={statsLoading ? '…' : formatTs(kpis.lastCleanupAt)}
              />
            </div>
            {runErrors.length > 0 && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
                <p className="font-medium">Recent errors</p>
                <ul className="mt-1 list-disc pl-5">
                  {runErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {tabs.length > 0 && activeTab && (
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as JobsManagementTabId)}
            className="gap-4"
          >
            <TabsList aria-label="Jobs Management sections">
              {tabs.map((tab) => (
                <TabsTrigger key={tab} value={tab}>
                  {JOBS_MANAGEMENT_TAB_LABELS[tab]}
                  {tab === 'review' && reviewRows.length > 0 ? ` (${reviewRows.length})` : ''}
                </TabsTrigger>
              ))}
            </TabsList>

            {tabs.includes('jobs') && (
              <TabsContent value="jobs" className="space-y-4">
                <section className="space-y-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <h3 className="font-semibold text-slate-900">
                      Jobs
                      {stats && !statsLoading ? (
                        <span className="ml-2 text-sm font-normal text-slate-500">
                          ({kpis.totalJobs} total · showing {filteredJobs.length})
                        </span>
                      ) : null}
                    </h3>
                    <div className="space-y-1">
                      <Label htmlFor="jobs-role-filter" className="text-xs">
                        Role
                      </Label>
                      <select
                        id="jobs-role-filter"
                        className="min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                      >
                        <option value="all">All roles</option>
                        {(stats?.enrichmentRoleSummary ?? [])
                          .slice()
                          .sort((a, b) => b.count - a.count || a.roleName.localeCompare(b.roleName))
                          .map((r) => (
                            <option key={r.roleId} value={r.roleId}>
                              {r.roleName} ({r.count})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {filteredJobs.length > 0 ? (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-slate-500">
                          <th className="py-2 pr-3">Title</th>
                          <th className="py-2 pr-3">Company</th>
                          <th className="py-2 pr-3">Role</th>
                          <th className="py-2 pr-3">Location</th>
                          <th className="py-2 pr-3">Board</th>
                          <th className="py-2 pr-3">Loaded</th>
                          <th className="py-2">Apply</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredJobs.map((j) => (
                          <tr key={j.id} className="border-b border-slate-100">
                            <td className="max-w-[200px] truncate py-2 pr-3 font-medium">{j.title}</td>
                            <td className="py-2 pr-3 text-slate-600">{j.company ?? '—'}</td>
                            <td
                              className="max-w-[140px] truncate py-2 pr-3 text-slate-600"
                              title={j.actualRoleName ?? undefined}
                            >
                              {j.actualRoleName ?? '—'}
                            </td>
                            <td className="py-2 pr-3 text-slate-600">{j.location ?? '—'}</td>
                            <td className="py-2 pr-3">
                              <Badge variant="outline">{sourceLabel(j.source)}</Badge>
                            </td>
                            <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                              {formatTs(j.createdAt)}
                            </td>
                            <td className="py-2">
                              <a
                                href={j.jobUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                              >
                                Open <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="text-sm text-slate-500">{JOBS_MANAGEMENT_COPY.emptyJobs}</p>
                  )}
                </section>

                {stats && stats.expiredJobSamples.length > 0 && (
                  <section className="overflow-x-auto rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm">
                    <h3 className="mb-3 font-semibold text-amber-900">
                      Invalid / expired samples ({kpis.invalidOrExpiredLinks})
                    </h3>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-amber-200 text-amber-800">
                          <th className="py-2 pr-3">Title</th>
                          <th className="py-2 pr-3">Company</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2">Board</th>
                        </tr>
                      </thead>
                      <tbody>
                        {stats.expiredJobSamples.map((j) => (
                          <tr key={j.id} className="border-b border-amber-100">
                            <td className="py-2 pr-3">{j.title}</td>
                            <td className="py-2 pr-3">{j.company ?? '—'}</td>
                            <td className="py-2 pr-3">
                              <Badge className="bg-amber-200 text-amber-900">{j.linkStatus}</Badge>
                            </td>
                            <td className="py-2">{sourceLabel(j.source)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </section>
                )}
              </TabsContent>
            )}

            {tabs.includes('review') && (
              <TabsContent value="review" className="space-y-4">
                <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="mb-3 font-semibold text-slate-900">Review Queue</h3>
                  {reviewLoading && (
                    <div className="flex items-center gap-2 text-sm text-slate-600" role="status">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Loading review queue…
                    </div>
                  )}
                  {reviewError && !reviewLoading && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
                      {reviewError}
                    </div>
                  )}
                  {!reviewLoading && !reviewError && reviewRows.length === 0 && (
                    <p className="text-sm text-slate-500">{JOBS_MANAGEMENT_COPY.emptyReview}</p>
                  )}
                  {!reviewLoading && reviewRows.length > 0 && (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-slate-500">
                          <th className="py-2 pr-3">Job ID</th>
                          <th className="py-2 pr-3">Role</th>
                          <th className="py-2 pr-3">Experience</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Live</th>
                          <th className="py-2">Review</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reviewRows.map((row) => (
                          <tr key={row.job_id} className="border-b border-slate-100">
                            <td className="py-2 pr-3 font-mono text-xs">{row.job_id}</td>
                            <td className="py-2 pr-3">{row.actual_role_name}</td>
                            <td className="py-2 pr-3">{row.experience_level || '—'}</td>
                            <td className="py-2 pr-3">
                              <Badge variant="secondary">{row.approved_status}</Badge>
                            </td>
                            <td className="py-2 pr-3">{row.job_live_status}</td>
                            <td className="py-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedJobId(row.job_id)}
                              >
                                Open
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              </TabsContent>
            )}

            {tabs.includes('import') && (
              <TabsContent value="import" className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start gap-2">
                    <FileSpreadsheet className="mt-0.5 h-5 w-5 text-slate-600" aria-hidden />
                    <div className="flex-1">
                      <h3 className="font-semibold text-slate-900">Import Status</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Validate a jobs CSV, then confirm before writing. Preview never mutates data.
                      </p>
                    </div>
                  </div>

                  {enrichment && (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <StatCard label="Total enrichments" value={String(enrichment.total_enrichments)} />
                      <StatCard
                        label="Needs review"
                        value={String(enrichment.needs_review_count)}
                        accent="text-amber-700"
                      />
                      <StatCard
                        label="Approved"
                        value={String(enrichment.approved_count)}
                        accent="text-emerald-700"
                      />
                      <StatCard
                        label="Rejected"
                        value={String(enrichment.rejected_count)}
                        accent="text-red-700"
                      />
                    </div>
                  )}

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <Label htmlFor="jobs-import-csv">Upload jobs CSV</Label>
                      <Input
                        id="jobs-import-csv"
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className="mt-1"
                        onChange={handleFileChange}
                        aria-describedby="jobs-import-csv-hint"
                      />
                      <p id="jobs-import-csv-hint" className="mt-1 text-xs text-slate-500">
                        {csvFile ? csvFile.name : JOBS_MANAGEMENT_COPY.emptyImport}
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => void handlePreview()}
                      disabled={!csvFile || previewLoading}
                      aria-busy={previewLoading}
                    >
                      {previewLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                          Previewing…
                        </>
                      ) : (
                        'Preview CSV'
                      )}
                    </Button>
                  </div>

                  {previewError && (
                    <div
                      className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                      role="alert"
                    >
                      {previewError}
                    </div>
                  )}

                  {preview && (
                    <div className="mt-4 space-y-4">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <StatCard label="Total Rows" value={preview.total_rows} />
                        <StatCard
                          label="Valid Rows"
                          value={preview.valid_rows}
                          accent="text-emerald-700"
                        />
                        <StatCard
                          label="Invalid Rows"
                          value={preview.invalid_rows}
                          accent={preview.invalid_rows ? 'text-red-700' : undefined}
                        />
                        <StatCard
                          label="Warning Rows"
                          value={preview.warning_rows}
                          accent={preview.warning_rows ? 'text-amber-700' : undefined}
                        />
                      </div>

                      {preview.warning_rows > 0 && preview.invalid_rows === 0 && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                          <span>
                            {preview.warning_rows} row(s) have warnings. Warnings do not block
                            commit; review them before importing.
                          </span>
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="min-w-full text-sm">
                          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Row</th>
                              <th className="px-3 py-2 font-semibold">Job ID</th>
                              <th className="px-3 py-2 font-semibold">Errors</th>
                              <th className="px-3 py-2 font-semibold">Warnings</th>
                            </tr>
                          </thead>
                          <tbody>
                            {preview.row_errors.map((row) => (
                              <tr key={row.row_number} className="border-t border-slate-100 align-top">
                                <td className="px-3 py-2 tabular-nums">{row.row_number}</td>
                                <td className="px-3 py-2 font-mono text-xs">{row.job_id || '—'}</td>
                                <td className="px-3 py-2">
                                  {row.errors.length === 0 ? (
                                    <span className="text-slate-400">—</span>
                                  ) : (
                                    <ul className="list-disc pl-4 text-red-700">
                                      {row.errors.map((err) => (
                                        <li key={err}>{err}</li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                                <td className="px-3 py-2">
                                  {row.warnings.length === 0 ? (
                                    <span className="text-slate-400">—</span>
                                  ) : (
                                    <ul className="space-y-1">
                                      {row.warnings.map((w) => (
                                        <li key={w}>
                                          <Badge
                                            variant="outline"
                                            className="border-amber-300 bg-amber-50 font-normal text-amber-900"
                                          >
                                            {w}
                                          </Badge>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <ImportFinalReviewPanel
                        preview={preview}
                        confirmText={confirmText}
                        onConfirmTextChange={setConfirmText}
                        commitAllowed={commitAllowed}
                        commitEnabled={commitEnabled}
                        commitLoading={commitLoading}
                        previewedSinceCommit={previewedSinceCommit}
                        onCommit={() => void handleCommit()}
                        commitResult={commitResult}
                      />
                    </div>
                  )}

                  {commitError && (
                    <div
                      className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                      role="alert"
                    >
                      {commitError}
                    </div>
                  )}
                </section>
              </TabsContent>
            )}
          </Tabs>
        )}

        <Sheet open={!!selectedJobId} onOpenChange={(open) => !open && setSelectedJobId(null)}>
          <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Job review</SheetTitle>
              <SheetDescription>
                {selectedJobId ? `Job ID ${selectedJobId}` : 'Review details'}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-3 text-sm">
              {detailLoading && (
                <div className="flex items-center gap-2 text-slate-600" role="status">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Loading…
                </div>
              )}
              {!detailLoading && detail && (
                <>
                  <p>
                    <span className="text-slate-500">Role:</span> {detail.actual_role_name}
                  </p>
                  <p>
                    <span className="text-slate-500">Experience:</span> {detail.experience_level}
                  </p>
                  <p>
                    <span className="text-slate-500">Approval:</span> {detail.approved_status}
                  </p>
                  <p>
                    <span className="text-slate-500">Live status:</span> {detail.job_live_status}
                  </p>
                  <p>
                    <span className="text-slate-500">Manual review:</span>{' '}
                    {detail.manual_review_needed ? 'Yes' : 'No'}
                  </p>
                  {detail.jd_summary && (
                    <div>
                      <p className="mb-1 text-slate-500">Summary</p>
                      <p className="whitespace-pre-wrap text-slate-800">{detail.jd_summary}</p>
                    </div>
                  )}
                  {detail.required_skills && detail.required_skills.length > 0 && (
                    <div>
                      <p className="mb-1 text-slate-500">Required skills</p>
                      <div className="flex flex-wrap gap-1">
                        {detail.required_skills.map((s) => (
                          <Badge key={s} variant="secondary">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
              {!detailLoading && !detail && selectedJobId && (
                <p className="text-slate-500">Could not load review details for this job.</p>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  )
}
