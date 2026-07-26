import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Briefcase,
  CaretDown,
  ChatCircleDots,
  Lightning,
  ShieldCheck,
  UsersThree,
} from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import { bucketIsoDatesInRange } from '../utils/chartSeries'
import {
  computeScopedUserIds,
  filterActivityLogs,
  filterUserActivity,
  formatSlicerSummary,
  type QuarterSlice,
  resolveDateRange,
  uniqueMentorNames,
} from '../utils/dashboardSlicerLogic'
import {
  AdminActivityLineChart,
  AdminUserActivityAreaChart,
} from '../widgets/DashboardCharts'
import { DashboardSlicers } from '../widgets/DashboardSlicers'
import { KpiStatCard } from '../widgets/KpiStatCard'

import {
  buildAttentionItems,
  buildOpsSections,
  buildPendingOpsCount,
  buildPrimaryKpis,
  buildRecentActivity,
  countFailedUserOps,
  countPendingFeedback,
  countSchedulingGaps,
} from './dashboardOpsModel'
import { reportCanvasClass, sectionLabelClass, vizTileClass, vizTileInteractiveClass } from './dashboardPolish'

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <span className="h-3 w-0.5 shrink-0 rounded-full bg-primary/70" aria-hidden />
      <p className={sectionLabelClass}>{children}</p>
    </div>
  )
}

function currentCalendarQuarter(): 1 | 2 | 3 | 4 {
  const m = new Date().getMonth()
  return (Math.floor(m / 3) + 1) as 1 | 2 | 3 | 4
}

const attentionToneClass = {
  amber: 'border-l-amber-500 text-amber-700 dark:text-amber-400',
  red: 'border-l-red-500 text-red-700 dark:text-red-400',
  slate: 'border-l-slate-400 text-slate-800 dark:text-foreground',
} as const

export function DashboardView() {
  const {
    overview,
    metrics,
    monthlyKpis,
    activityLogs,
    userActivityEntries,
    students,
    batches,
    feedbackEntries,
    isLoading,
    setSection,
  } = useAdminWorkspaceContext()

  const defaultYear = new Date().getFullYear()
  const defaultQuarter = currentCalendarQuarter()

  const [slicerYear, setSlicerYear] = useState(defaultYear)
  const [slicerQuarter, setSlicerQuarter] = useState<QuarterSlice>(defaultQuarter)
  const [slicerMentor, setSlicerMentor] = useState<string | null>(null)
  const [slicerBatchId, setSlicerBatchId] = useState<number | null>(null)
  const [slicerStudentId, setSlicerStudentId] = useState<number | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)

  const years = useMemo(() => Array.from({ length: 6 }, (_, i) => defaultYear - i), [defaultYear])

  const mentors = useMemo(() => uniqueMentorNames(batches), [batches])

  const batchesForSelect = useMemo(() => {
    const list = slicerMentor
      ? batches.filter((b) => (b.mentor_name ?? '').trim() === slicerMentor)
      : batches
    return [...list].sort((a, b) => a.name.localeCompare(b.name))
  }, [batches, slicerMentor])

  const studentsForSelect = useMemo(() => {
    let list = [...students].sort((a, b) => a.full_name.localeCompare(b.full_name))
    if (slicerMentor) {
      const names = new Set(batchesForSelect.map((b) => b.name))
      list = list.filter((s) => s.batch_name != null && names.has(s.batch_name))
    }
    if (slicerBatchId != null) {
      const batch = batches.find((b) => b.id === slicerBatchId)
      if (batch) list = list.filter((s) => s.batch_name === batch.name)
    }
    return list
  }, [students, batches, slicerMentor, slicerBatchId, batchesForSelect])

  useEffect(() => {
    if (slicerBatchId == null) return
    const b = batches.find((x) => x.id === slicerBatchId)
    if (!b || (slicerMentor && (b.mentor_name ?? '').trim() !== slicerMentor)) {
      setSlicerBatchId(null)
    }
  }, [slicerMentor, slicerBatchId, batches])

  useEffect(() => {
    if (slicerStudentId == null) return
    const st = students.find((s) => s.id === slicerStudentId)
    if (!st) {
      setSlicerStudentId(null)
      return
    }
    if (slicerBatchId != null) {
      const batch = batches.find((x) => x.id === slicerBatchId)
      if (batch && st.batch_name !== batch.name) setSlicerStudentId(null)
    }
  }, [slicerBatchId, slicerStudentId, students, batches])

  const dateRange = useMemo(() => resolveDateRange(slicerYear, slicerQuarter), [slicerYear, slicerQuarter])

  const scopedUserIds = useMemo(
    () =>
      computeScopedUserIds({
        students,
        batches,
        mentorName: slicerMentor,
        batchId: slicerBatchId,
        studentId: slicerStudentId,
      }),
    [students, batches, slicerMentor, slicerBatchId, slicerStudentId],
  )

  const filteredActivityLogs = useMemo(
    () => filterActivityLogs(activityLogs, dateRange.start, dateRange.end, scopedUserIds),
    [activityLogs, dateRange, scopedUserIds],
  )

  const filteredUserActivity = useMemo(
    () => filterUserActivity(userActivityEntries, dateRange.start, dateRange.end, scopedUserIds),
    [userActivityEntries, dateRange, scopedUserIds],
  )

  const adminActivitySeries = useMemo(
    () => bucketIsoDatesInRange(filteredActivityLogs.map((e) => e.created_at), dateRange.start, dateRange.end),
    [filteredActivityLogs, dateRange],
  )
  const userActivitySeries = useMemo(
    () => bucketIsoDatesInRange(filteredUserActivity.map((e) => e.occurred_at), dateRange.start, dateRange.end),
    [filteredUserActivity, dateRange],
  )
  const selectedBatch = slicerBatchId != null ? batches.find((b) => b.id === slicerBatchId) ?? null : null
  const selectedStudent = slicerStudentId != null ? students.find((s) => s.id === slicerStudentId) ?? null : null

  const slicerSummary = useMemo(
    () =>
      formatSlicerSummary({
        year: slicerYear,
        quarter: slicerQuarter,
        batch: selectedBatch,
        student: selectedStudent,
        mentor: slicerMentor,
      }),
    [slicerYear, slicerQuarter, selectedBatch, selectedStudent, slicerMentor],
  )

  const hasCustomFilters =
    slicerYear !== defaultYear ||
    slicerQuarter !== defaultQuarter ||
    slicerMentor != null ||
    slicerBatchId != null ||
    slicerStudentId != null

  const resetSlicers = () => {
    setSlicerYear(defaultYear)
    setSlicerQuarter(defaultQuarter)
    setSlicerMentor(null)
    setSlicerBatchId(null)
    setSlicerStudentId(null)
  }

  const metricsReady = overview != null || metrics != null || (!isLoading && monthlyKpis != null)
  const pendingFeedback = countPendingFeedback(feedbackEntries)
  const waitlistPending = overview?.waitlist_pending ?? 0
  const pendingOps = buildPendingOpsCount({
    waitlistPending: overview?.waitlist_pending,
    pendingFeedback,
    overviewReady: overview != null || !isLoading,
  })

  const primaryKpis = useMemo(
    () =>
      buildPrimaryKpis({
        overview,
        metrics,
        monthlyKpis,
        pendingOps,
        ready: metricsReady,
      }),
    [overview, metrics, monthlyKpis, pendingOps, metricsReady],
  )

  const attentionItems = useMemo(() => {
    if (isLoading && overview == null) return []
    return buildAttentionItems({
      waitlistPending,
      pendingFeedback,
      failedOps: countFailedUserOps(filteredUserActivity),
      schedulingGaps: countSchedulingGaps(batches),
    })
  }, [isLoading, overview, waitlistPending, pendingFeedback, filteredUserActivity, batches])

  const opsSections = useMemo(
    () =>
      buildOpsSections({
        overview,
        metrics,
        monthlyKpis,
        pendingFeedback,
        ready: metricsReady || !isLoading,
      }),
    [overview, metrics, monthlyKpis, pendingFeedback, metricsReady, isLoading],
  )

  const recentActivity = useMemo(() => buildRecentActivity(filteredActivityLogs, 8), [filteredActivityLogs])

  const iconSm = (node: ReactNode) => (
    <span className="text-slate-400 transition-colors group-hover:text-primary dark:text-muted-foreground [&_svg]:size-3.5">
      {node}
    </span>
  )

  const kpiIcons: Record<string, ReactNode> = {
    'active-students': iconSm(<UsersThree weight="bold" />),
    'active-batches': iconSm(<UsersThree weight="duotone" />),
    'active-classes': iconSm(<Lightning weight="bold" />),
    'pending-ops': iconSm(<ShieldCheck weight="bold" />),
    'jobs-health': iconSm(<Briefcase weight="bold" />),
  }

  const showLoadingBanner = isLoading && overview == null && metrics == null
  const showEmptyBanner = !isLoading && overview == null && metrics == null && monthlyKpis == null

  return (
    <div className={cn(reportCanvasClass, 'flex min-h-0 flex-1 flex-col gap-2.5 overflow-auto')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className={sectionLabelClass}>Operations overview</p>
          <p className="truncate text-[11px] text-slate-500 dark:text-muted-foreground">
            {monthlyKpis?.month_label ?? (isLoading ? 'Loading workspace…' : 'Workspace totals')}
            {hasCustomFilters ? ` · Charts: ${slicerSummary}` : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 border-slate-200 bg-white px-2.5 text-[11px] font-medium dark:border-border dark:bg-card"
            onClick={() => setSection('access')}
          >
            Access
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 border-slate-200 bg-white px-2.5 text-[11px] font-medium dark:border-border dark:bg-card"
            onClick={() => setSection('jobspy-ops')}
          >
            JobSpy Ops
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2.5 text-[11px] text-slate-600 dark:text-muted-foreground"
            onClick={() => setSection('job-enrichment')}
          >
            Enrichment
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2.5 text-[11px] text-slate-600 dark:text-muted-foreground"
            onClick={() => setSection('feedback')}
          >
            <ChatCircleDots className="mr-1 size-3.5" />
            Feedback
          </Button>
        </div>
      </div>

      {showLoadingBanner ? (
        <Card className={cn(vizTileClass, 'px-3 py-2 text-[11px] text-slate-500 dark:text-muted-foreground')}>
          Loading admin workspace metrics…
        </Card>
      ) : null}
      {showEmptyBanner ? (
        <Card className={cn(vizTileClass, 'border-amber-200/80 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-900/50 dark:text-amber-300')}>
          No overview metrics loaded. Use Refresh in the admin header, or open Access / JobSpy Ops for live sections.
        </Card>
      ) : null}

      {/* A. Primary KPIs */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {primaryKpis.map((kpi) => (
          <KpiStatCard
            key={kpi.id}
            compact
            label={kpi.label}
            value={kpi.value}
            hint={kpi.hint}
            icon={kpiIcons[kpi.id]}
            onClick={kpi.section ? () => setSection(kpi.section!) : undefined}
          />
        ))}
      </div>

      {/* B. Attention required */}
      {attentionItems.length > 0 ? (
        <section aria-label="Attention required">
          <SectionTitle>Attention required</SectionTitle>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {attentionItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  vizTileInteractiveClass,
                  'border-l-[3px] px-2.5 py-2 text-left',
                  attentionToneClass[item.tone],
                )}
                onClick={() => setSection(item.section)}
              >
                <p className="text-[10px] font-medium text-slate-500 dark:text-muted-foreground">{item.label}</p>
                <p className="text-lg font-semibold tabular-nums tracking-tight">{item.count}</p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* C. Operations sections */}
      <section aria-label="Operations">
        <SectionTitle>Operations</SectionTitle>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {opsSections.map((block) => (
            <Card
              key={block.id}
              role="button"
              tabIndex={0}
              className={cn(vizTileInteractiveClass, 'cursor-pointer p-2.5')}
              onClick={() => setSection(block.section)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setSection(block.section)
                }
              }}
            >
              <p className="text-[11px] font-semibold text-slate-900 dark:text-foreground">{block.title}</p>
              <dl className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1">
                {block.metrics.map((m) => (
                  <div key={m.label} className="min-w-0">
                    <dt className="truncate text-[9px] uppercase tracking-wide text-slate-500 dark:text-muted-foreground">
                      {m.label}
                    </dt>
                    <dd className="truncate text-xs font-semibold tabular-nums text-slate-800 dark:text-foreground">
                      {m.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          ))}
        </div>
      </section>

      {/* D. Recent activity + charts */}
      <section aria-label="Recent activity" className="grid grid-cols-12 gap-2">
        <Card className={cn(vizTileClass, 'col-span-12 flex min-h-0 flex-col p-2.5 lg:col-span-5')}>
          <div className="flex items-center justify-between gap-2">
            <SectionTitle>Recent activity</SectionTitle>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[10px]"
              onClick={() => setSection('activity')}
            >
              View all
            </Button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="px-1 py-4 text-center text-[11px] text-slate-500 dark:text-muted-foreground">
              {isLoading ? 'Loading activity…' : 'No admin activity in this filter range.'}
            </p>
          ) : (
            <ul className="mt-0.5 min-h-0 flex-1 space-y-1 overflow-auto">
              {recentActivity.map((item) => (
                <li
                  key={item.id}
                  className="rounded-md border border-slate-100 px-2 py-1.5 dark:border-border"
                >
                  <p className="truncate text-[11px] font-medium text-slate-900 dark:text-foreground">{item.title}</p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-muted-foreground">{item.detail}</p>
                  <p className="mt-0.5 truncate text-[9px] tabular-nums text-slate-400">{item.at}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <AdminActivityLineChart data={adminActivitySeries} compact className="col-span-12 sm:col-span-6 lg:col-span-3" />
        <AdminUserActivityAreaChart data={userActivitySeries} compact className="col-span-12 sm:col-span-6 lg:col-span-4" />
      </section>

      {/* E. Compact collapsible filters */}
      <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
        <Card className={cn(vizTileClass, 'overflow-hidden')}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left hover:bg-slate-50/80 dark:hover:bg-muted/30"
            >
              <div className="min-w-0">
                <p className={sectionLabelClass}>Filters</p>
                <p className="truncate text-[10px] text-slate-500 dark:text-muted-foreground">
                  {hasCustomFilters ? slicerSummary : 'Year, quarter, mentor, batch, student — collapsed by default'}
                </p>
              </div>
              <CaretDown
                className={cn('size-3.5 shrink-0 text-slate-400 transition-transform', filtersOpen && 'rotate-180')}
                aria-hidden
              />
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="border-t border-slate-100 p-2 dark:border-border">
              <DashboardSlicers
                year={slicerYear}
                quarter={slicerQuarter}
                batchId={slicerBatchId}
                studentId={slicerStudentId}
                mentorName={slicerMentor}
                years={years}
                batchesForSelect={batchesForSelect}
                studentsForSelect={studentsForSelect}
                mentors={mentors}
                onYear={setSlicerYear}
                onQuarter={setSlicerQuarter}
                onBatchId={setSlicerBatchId}
                onStudentId={setSlicerStudentId}
                onMentor={setSlicerMentor}
                onReset={resetSlicers}
                hasCustomFilters={hasCustomFilters}
              />
            </div>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  )
}
