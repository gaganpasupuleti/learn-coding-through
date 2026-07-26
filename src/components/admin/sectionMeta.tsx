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

/** Sidebar group labels — keep in sync with navConfig / adminNavGroups. */
export type AdminNavGroupLabel =
  | 'Overview'
  | 'Learning Operations'
  | 'Content and Careers'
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
  // Legacy: redirects to Students (not in visible nav)
  board: {
    title: 'Workflow Board',
    description: 'Triage students by enrollment and attention stage.',
    searchPlaceholder: 'Search workflow students…',
    searchLabel: 'Search workflow students',
    group: 'Learning Operations',
  },
  students: {
    title: 'Students',
    description: 'Directory, enrollment, and cohort assignment.',
    searchPlaceholder: 'Search students…',
    searchLabel: 'Search students',
    group: 'Learning Operations',
  },
  classes: {
    title: 'Batches',
    description: 'Learning cohorts, seats, and batch operations.',
    searchPlaceholder: 'Search batches…',
    searchLabel: 'Search batches',
    group: 'Learning Operations',
  },
  'jobspy-ops': {
    title: 'Jobs Management',
    description: 'Job board pipeline health and listing operations.',
    searchPlaceholder: 'Search jobs…',
    searchLabel: 'Search jobs',
    group: 'Content and Careers',
  },
  // Legacy: redirects to Jobs Management (not in visible nav)
  'job-enrichment': {
    title: 'Job Enrichment',
    description: 'Review and approve enriched job descriptions.',
    searchPlaceholder: 'Search enrichments…',
    searchLabel: 'Search enrichments',
    group: 'Content and Careers',
  },
  quizzes: {
    title: 'Assessments',
    description: 'Assessment packs and quiz bank maintenance.',
    searchPlaceholder: 'Search assessments…',
    searchLabel: 'Search assessments',
    group: 'Content and Careers',
  },
  'email-station': {
    title: 'Mailing',
    description: 'Outbound campaigns and mailing operations.',
    searchPlaceholder: 'Search campaigns or recipients…',
    searchLabel: 'Search campaigns or recipients',
    group: 'Communication',
  },
  // Legacy tab keys: redirect to Governance (not top-level nav)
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
    title: 'Access',
    description: 'Waitlist, permissions, and admin access.',
    searchPlaceholder: 'Search users or roles…',
    searchLabel: 'Search users or roles',
    group: 'Governance',
  },
  governance: {
    title: 'Governance',
    description: 'Activity, feedback, and access controls.',
    searchPlaceholder: 'Search governance…',
    searchLabel: 'Search governance',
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
  governance: createElement(ShieldCheck, { size: 18, weight: 'bold' }),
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
  governance: { ...sectionMetaContent.governance, icon: sectionIcons.governance },
}
