import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Clock, BarChart2, Lock } from 'lucide-react'

import { CQCard } from '@/components/student-dashboard/cq/CQKit'
import {
  CQ_BODY,
  CQ_CHIP,
  CQ_META,
  CQ_PAGE_BG,
  CQ_PAGE_CONTAINER,
  CQ_PAGE_PAD,
  CQ_PAGE_TITLE,
  CQ_STACK_GAP,
} from '@/components/student-dashboard/cq/cqTheme'
import { canStartDemoProject, recordDemoProjectStart, triggerProjectLockedError } from '@/lib/demo-limits'
import { CatalogProjectSummary, fetchCatalogProjects } from '@/lib/api'
import { isDemoUser } from '@/lib/auth'
import { cn } from '@/lib/utils'

interface ProjectsPageProps {
  onSelectProject: (projectId: string) => void
  /** When true (default for locked nav), show unavailable chrome instead of launching projects. */
  locked?: boolean
}

export function ProjectsPage({ onSelectProject, locked = true }: ProjectsPageProps) {
  const [projects, setProjects] = useState<CatalogProjectSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const demoMode = isDemoUser()

  const loadProjects = useCallback(() => {
    setLoading(true)
    setLoadError(false)
    fetchCatalogProjects()
      .then((data) => {
        setProjects(data)
      })
      .catch(() => {
        setProjects([])
        setLoadError(true)
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!locked) loadProjects()
    else setLoading(false)
  }, [loadProjects, locked])

  if (locked) {
    return (
      <div className={cn(CQ_PAGE_BG, CQ_PAGE_PAD)}>
        <div className={cn(CQ_PAGE_CONTAINER, 'flex flex-col', CQ_STACK_GAP)}>
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={CQ_PAGE_TITLE}>Projects</h1>
              <span className={cn(CQ_CHIP, 'bg-zinc-100 text-zinc-700')}>
                <Lock className="mr-1 inline h-3 w-3" aria-hidden />
                Locked
              </span>
            </div>
            <p className={cn(CQ_BODY, 'mt-1 max-w-2xl')}>
              Guided projects are not open in student navigation yet. Use Career Map and Practice
              Studio while this surface stays locked.
            </p>
          </header>
          <CQCard className="flex flex-col items-start gap-2">
            <p className="text-[14px] font-semibold text-[#111827]">Coming soon for your cohort</p>
            <p className={CQ_META}>
              Deep links to Projects land on this locked state until product unlocks the catalog.
            </p>
          </CQCard>
        </div>
      </div>
    )
  }

  return (
    <div className={cn(CQ_PAGE_BG, CQ_PAGE_PAD)}>
      <div className={cn(CQ_PAGE_CONTAINER, 'flex flex-col', CQ_STACK_GAP)}>
        <header>
          <h1 className={CQ_PAGE_TITLE}>Projects</h1>
          <p className={cn(CQ_BODY, 'mt-1 max-w-2xl')}>
            Pick a project to start learning. Each one teaches coding concepts through hands-on
            building.
          </p>
        </header>

        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-40 animate-pulse rounded-lg border border-[#E5E7EB] bg-white" />
            ))}
          </div>
        ) : loadError ? (
          <CQCard className="flex flex-col items-start gap-2 border-rose-200 bg-rose-50/40">
            <p className="text-[14px] font-semibold text-[#111827]">Could not load projects</p>
            <p className={CQ_META}>Check that the API is running and try again.</p>
            <button
              type="button"
              onClick={loadProjects}
              className="mt-1 inline-flex items-center justify-center rounded-lg bg-[#2563EB] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#1D4ED8]"
            >
              Retry
            </button>
          </CQCard>
        ) : projects.length === 0 ? (
          <CQCard>
            <p className={CQ_META}>No projects in the catalog yet. Seed the backend or check back soon.</p>
          </CQCard>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {projects.map((project) => {
              const unlocked = !demoMode || canStartDemoProject(project.id)
              return (
                <li key={project.id}>
                  <CQCard className={cn('relative flex h-full flex-col gap-3', !unlocked && 'opacity-70')}>
                    {!unlocked ? (
                      <span className="absolute right-4 top-4 text-[#6B7280]">
                        <Lock size={16} />
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1 space-y-1">
                      <h3 className="text-[15px] font-semibold text-[#111827]">{project.title}</h3>
                      <p className={cn(CQ_META, 'line-clamp-3')}>
                        {project.description || project.shortDescription}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className={cn(CQ_CHIP, 'bg-zinc-100 text-zinc-700')}>
                        <BarChart2 size={11} className="mr-1 inline" />
                        {project.difficulty}
                      </span>
                      <span className={cn(CQ_CHIP, 'bg-zinc-100 text-zinc-700')}>
                        <Clock size={11} className="mr-1 inline" />
                        {project.estimatedTime}
                      </span>
                      <span className={cn(CQ_CHIP, 'bg-sky-50 text-sky-800')}>
                        {project.stepCount} steps
                      </span>
                    </div>
                    <button
                      type="button"
                      className={cn(
                        'inline-flex w-full items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-semibold',
                        unlocked
                          ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                          : 'cursor-not-allowed bg-zinc-100 text-zinc-500',
                      )}
                      onClick={() => {
                        if (!unlocked) {
                          triggerProjectLockedError()
                          return
                        }
                        if (demoMode) recordDemoProjectStart(project.id)
                        onSelectProject(project.id)
                      }}
                    >
                      {unlocked ? (
                        <>
                          Start project
                          <ArrowRight size={14} strokeWidth={2.5} />
                        </>
                      ) : (
                        <>
                          <Lock size={13} />
                          Locked
                        </>
                      )}
                    </button>
                  </CQCard>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
