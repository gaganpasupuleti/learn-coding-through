import {
  Briefcase,
  CalendarBlank,
  ChartBar,
  ChatCircle,
  ClockCounterClockwise,
  EnvelopeSimple,
  Kanban,
  ListChecks,
  ListMagnifyingGlass,
  ShieldCheck,
  UsersThree,
} from '@phosphor-icons/react'
import { createElement, type ReactNode } from 'react'

import type { AdminNavGroupLabel } from './sectionMeta'
import type { AdminSection } from './types'

export type AdminNavItemDef = {
  key: AdminSection
  label: string
  group: AdminNavGroupLabel
}

/**
 * Canonical visible admin nav (sidebar + command palette).
 * Labels must stay aligned with sectionMeta titles for these keys.
 * Legacy keys (board, job-enrichment, activity, feedback, access) stay in
 * AdminSection for state/compat redirects — they are not listed here.
 */
export const adminNavItemDefs: AdminNavItemDef[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'Overview' },
  { key: 'students', label: 'Students', group: 'Learning Operations' },
  { key: 'classes', label: 'Batches', group: 'Learning Operations' },
  { key: 'jobspy-ops', label: 'Jobs Management', group: 'Content and Careers' },
  { key: 'quizzes', label: 'Assessments', group: 'Content and Careers' },
  { key: 'email-station', label: 'Mailing', group: 'Communication' },
  { key: 'governance', label: 'Governance', group: 'Governance' },
]

export const ADMIN_NAV_GROUP_ORDER: AdminNavGroupLabel[] = [
  'Overview',
  'Learning Operations',
  'Content and Careers',
  'Communication',
  'Governance',
]

const navIcons: Record<AdminSection, ReactNode> = {
  dashboard: createElement(ChartBar, { size: 16 }),
  board: createElement(Kanban, { size: 16 }),
  students: createElement(UsersThree, { size: 16 }),
  classes: createElement(CalendarBlank, { size: 16 }),
  'jobspy-ops': createElement(Briefcase, { size: 16 }),
  'job-enrichment': createElement(ListMagnifyingGlass, { size: 16 }),
  quizzes: createElement(ListChecks, { size: 16 }),
  'email-station': createElement(EnvelopeSimple, { size: 16 }),
  activity: createElement(ClockCounterClockwise, { size: 16 }),
  feedback: createElement(ChatCircle, { size: 16 }),
  access: createElement(ShieldCheck, { size: 16 }),
  governance: createElement(ShieldCheck, { size: 16 }),
}

export const adminNavItems: Array<{
  key: AdminSection
  label: string
  group: AdminNavGroupLabel
  icon: ReactNode
}> = adminNavItemDefs.map((item) => ({
  ...item,
  icon: navIcons[item.key],
}))
