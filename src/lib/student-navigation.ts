/**
 * Frozen student primary navigation — source of truth matches
 * docs/student-ui/STUDENT_NAVIGATION_CONTRACT.md (Phase 32 Agent B).
 *
 * Icons stay in StudentShell; this module owns groups, keys, and active mapping.
 */

export type StudentNavPage =
  | 'dashboard'
  | 'calendar'
  | 'live-classes'
  | 'study-materials'
  | 'assignments'
  | 'progress'
  | 'practice-studio'
  | 'practice-code'
  | 'practice-sql'
  | 'practice-typing'
  | 'practice-powerbi'
  | 'quiz'
  | 'roadmapper'
  | 'jobspy'
  | 'resume'
  | 'projects'
  | 'settings'
  /** Demoted from primary nav; still a deep-link / Studio destination. */
  | 'flow-roadmap'
  /** Demoted from primary nav; Agent G redirects to progress. */
  | 'hub'
  | 'resume-builder'
  | 'learning'

export type StudentNavGroupKey = 'HOME' | 'LEARNING' | 'PRACTICE' | 'CAREER' | 'ACCOUNT'

export type StudentNavItem = {
  page: StudentNavPage
  label: string
  locked?: boolean
}

export type StudentNavGroup = {
  key: StudentNavGroupKey
  label: string
  items: StudentNavItem[]
}

/** Primary sidebar groups (Hub + Flow Path intentionally absent). */
export const STUDENT_NAV_GROUPS: StudentNavGroup[] = [
  {
    key: 'HOME',
    label: 'Home',
    items: [{ page: 'dashboard', label: 'Dashboard' }],
  },
  {
    key: 'LEARNING',
    label: 'Learning',
    items: [
      { page: 'calendar', label: 'Calendar' },
      { page: 'live-classes', label: 'Live Classes' },
      { page: 'study-materials', label: 'Study Materials' },
      { page: 'assignments', label: 'Assignments' },
      { page: 'progress', label: 'Progress' },
    ],
  },
  {
    key: 'PRACTICE',
    label: 'Practice',
    items: [
      { page: 'practice-studio', label: 'Practice Studio' },
      { page: 'practice-code', label: 'Code Workbench' },
      { page: 'practice-sql', label: 'SQL Practice' },
      { page: 'practice-typing', label: 'Typing Practice' },
      { page: 'practice-powerbi', label: 'Power BI' },
      { page: 'quiz', label: 'Assessments' },
    ],
  },
  {
    key: 'CAREER',
    label: 'Career',
    items: [
      { page: 'roadmapper', label: 'Career Map' },
      { page: 'jobspy', label: 'Jobs' },
      { page: 'resume', label: 'Resume Lab' },
      { page: 'projects', label: 'Projects', locked: true },
    ],
  },
  {
    key: 'ACCOUNT',
    label: 'Account',
    items: [{ page: 'settings', label: 'Settings' }],
  },
]

/** Deep-link allowlist (aliases resolved separately). */
export const STUDENT_DEEP_LINK_PAGES: readonly StudentNavPage[] = [
  'dashboard',
  'calendar',
  'progress',
  'hub',
  'projects',
  'quiz',
  'flow-roadmap',
  'jobspy',
  'live-classes',
  'practice-studio',
  'study-materials',
  'assignments',
  'roadmapper',
  'resume',
  'resume-builder',
  'settings',
  'practice-code',
  'practice-sql',
  'practice-typing',
  'practice-powerbi',
] as const

export const STUDENT_DEEP_LINK_ALIASES: Record<string, StudentNavPage> = {
  landing: 'dashboard',
  'course-player': 'study-materials',
  'learning-planner': 'calendar',
  practice: 'practice-code',
  'practice-ground': 'practice-code',
  typing: 'practice-typing',
}

/**
 * Agent G ownership: Hub deep-links should land on Progress.
 * Exported so App can flip APPLY_STUDENT_HUB_REDIRECT when G wires it.
 */
export const STUDENT_HUB_REDIRECT_TARGET = 'progress' as const
export const APPLY_STUDENT_HUB_REDIRECT = false

/** Nested destinations highlight a parent primary item. */
const ACTIVE_PARENT: Partial<Record<StudentNavPage, StudentNavPage>> = {
  'resume-builder': 'resume',
  learning: 'projects',
  // Until Agent G redirects hub → progress, still highlight Progress.
  hub: 'progress',
}

export function resolveStudentShellPage(page: StudentNavPage): StudentNavPage {
  return ACTIVE_PARENT[page] ?? page
}

/** Which primary nav item is active for `aria-current` / highlight. */
export function getActiveStudentNavPage(page: StudentNavPage): StudentNavPage | null {
  const resolved = resolveStudentShellPage(page)
  if (resolved === 'flow-roadmap') return null
  const primaryPages = new Set(
    STUDENT_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.page)),
  )
  return primaryPages.has(resolved) ? resolved : null
}

export function isStudentNavItemActive(
  itemPage: StudentNavPage,
  currentPage: StudentNavPage,
): boolean {
  const active = getActiveStudentNavPage(currentPage)
  return active !== null && active === itemPage
}

/** Resolve `?page=` raw value → nav page (aliases + allowlist). Hub redirect stub for G. */
export function resolveStudentDeepLink(
  rawPage: string | null | undefined,
): StudentNavPage | null {
  if (!rawPage) return null
  const aliased = STUDENT_DEEP_LINK_ALIASES[rawPage] ?? rawPage
  if (!(STUDENT_DEEP_LINK_PAGES as readonly string[]).includes(aliased)) return null
  const page = aliased as StudentNavPage
  if (page === 'hub' && APPLY_STUDENT_HUB_REDIRECT) {
    return STUDENT_HUB_REDIRECT_TARGET
  }
  return page
}

export function listPrimaryStudentNavPages(): StudentNavPage[] {
  return STUDENT_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.page))
}
