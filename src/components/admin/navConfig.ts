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
 * Canonical admin nav order + sidebar groups.
 * Labels must stay aligned with sectionMeta titles.
 */
export const adminNavItemDefs: AdminNavItemDef[] = [
  { key: 'dashboard', label: 'Dashboard', group: 'Overview' },
  { key: 'board', label: 'Workflow Board', group: 'Overview' },
  { key: 'students', label: 'Students', group: 'Learning Ops' },
  { key: 'classes', label: 'Classes', group: 'Learning Ops' },
  { key: 'jobspy-ops', label: 'JobSpy Ops', group: 'Jobs' },
  { key: 'job-enrichment', label: 'Job Enrichment', group: 'Jobs' },
  { key: 'quizzes', label: 'Quizzes', group: 'Jobs' },
  { key: 'email-station', label: 'Email Station', group: 'Communication' },
  { key: 'activity', label: 'Activity', group: 'Governance' },
  { key: 'feedback', label: 'Feedback', group: 'Governance' },
  { key: 'access', label: 'Access Control', group: 'Governance' },
]

export const ADMIN_NAV_GROUP_ORDER: AdminNavGroupLabel[] = [
  'Overview',
  'Learning Ops',
  'Jobs',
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
