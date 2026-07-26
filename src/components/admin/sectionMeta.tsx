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

import type { AdminSection } from './types'

/** Sidebar group labels — keep in sync with AdminShell grouping. */
export type AdminNavGroupLabel =
  | 'Overview'
  | 'Learning Ops'
  | 'Jobs'
  | 'Communication'
  | 'Governance'

export type SectionMetaContent = {
  title: string
  description: string
  searchPlaceholder: string
  searchLabel: string
  group: AdminNavGroupLabel
}

/** Plain section copy + search a11y strings (no React nodes — safe for unit tests). */
export const sectionMetaContent: Record<AdminSection, SectionMetaContent> = {
  dashboard: {
    title: 'Dashboard',
    description: 'Platform health and the next ops priority.',
    searchPlaceholder: 'Search metrics or sections…',
    searchLabel: 'Search metrics or sections',
    group: 'Overview',
  },
  board: {
    title: 'Workflow Board',
    description: 'Triage students by enrollment and attention stage.',
    searchPlaceholder: 'Search workflow students…',
    searchLabel: 'Search workflow students',
    group: 'Overview',
  },
  students: {
    title: 'Students',
    description: 'Directory, enrollment, and cohort assignment.',
    searchPlaceholder: 'Search students…',
    searchLabel: 'Search students',
    group: 'Learning Ops',
  },
  classes: {
    title: 'Classes',
    description: 'Batches, seats, and class schedule operations.',
    searchPlaceholder: 'Search classes or batches…',
    searchLabel: 'Search classes or batches',
    group: 'Learning Ops',
  },
  'jobspy-ops': {
    title: 'JobSpy Ops',
    description: 'Job board scrape pipeline and listing health.',
    searchPlaceholder: 'Search jobs…',
    searchLabel: 'Search jobs',
    group: 'Jobs',
  },
  'job-enrichment': {
    title: 'Job Enrichment',
    description: 'Review and approve enriched job descriptions.',
    searchPlaceholder: 'Search enrichments…',
    searchLabel: 'Search enrichments',
    group: 'Jobs',
  },
  quizzes: {
    title: 'Quizzes',
    description: 'Quiz packs and assessment bank maintenance.',
    searchPlaceholder: 'Search quizzes…',
    searchLabel: 'Search quizzes',
    group: 'Jobs',
  },
  'email-station': {
    title: 'Email Station',
    description: 'Outbound campaigns and mailing operations.',
    searchPlaceholder: 'Search campaigns or recipients…',
    searchLabel: 'Search campaigns or recipients',
    group: 'Communication',
  },
  activity: {
    title: 'Activity',
    description: 'Admin and platform activity audit trail.',
    searchPlaceholder: 'Search activity…',
    searchLabel: 'Search activity',
    group: 'Governance',
  },
  feedback: {
    title: 'Feedback',
    description: 'Student feedback inbox and follow-ups.',
    searchPlaceholder: 'Search feedback…',
    searchLabel: 'Search feedback',
    group: 'Governance',
  },
  access: {
    title: 'Access Control',
    description: 'Roles, permissions, and admin access.',
    searchPlaceholder: 'Search users or roles…',
    searchLabel: 'Search users or roles',
    group: 'Governance',
  },
}

const sectionIcons: Record<AdminSection, ReactNode> = {
  dashboard: createElement(ChartBar, { size: 18, weight: 'bold' }),
  board: createElement(Kanban, { size: 18, weight: 'bold' }),
  students: createElement(UsersThree, { size: 18, weight: 'bold' }),
  classes: createElement(CalendarBlank, { size: 18, weight: 'bold' }),
  'jobspy-ops': createElement(Briefcase, { size: 18, weight: 'bold' }),
  'email-station': createElement(EnvelopeSimple, { size: 18, weight: 'bold' }),
  'job-enrichment': createElement(ListMagnifyingGlass, { size: 18, weight: 'bold' }),
  quizzes: createElement(ListChecks, { size: 18, weight: 'bold' }),
  activity: createElement(ClockCounterClockwise, { size: 18, weight: 'bold' }),
  feedback: createElement(ChatCircle, { size: 18, weight: 'bold' }),
  access: createElement(ShieldCheck, { size: 18, weight: 'bold' }),
}

export const sectionMeta: Record<
  AdminSection,
  SectionMetaContent & { icon: ReactNode }
> = {
  dashboard: { ...sectionMetaContent.dashboard, icon: sectionIcons.dashboard },
  board: { ...sectionMetaContent.board, icon: sectionIcons.board },
  students: { ...sectionMetaContent.students, icon: sectionIcons.students },
  classes: { ...sectionMetaContent.classes, icon: sectionIcons.classes },
  'jobspy-ops': { ...sectionMetaContent['jobspy-ops'], icon: sectionIcons['jobspy-ops'] },
  'email-station': {
    ...sectionMetaContent['email-station'],
    icon: sectionIcons['email-station'],
  },
  'job-enrichment': {
    ...sectionMetaContent['job-enrichment'],
    icon: sectionIcons['job-enrichment'],
  },
  quizzes: { ...sectionMetaContent.quizzes, icon: sectionIcons.quizzes },
  activity: { ...sectionMetaContent.activity, icon: sectionIcons.activity },
  feedback: { ...sectionMetaContent.feedback, icon: sectionIcons.feedback },
  access: { ...sectionMetaContent.access, icon: sectionIcons.access },
}
