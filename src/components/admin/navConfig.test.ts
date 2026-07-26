import { describe, expect, it } from 'vitest'

import { ADMIN_NAV_GROUP_ORDER, adminNavItemDefs } from './navConfig'
import {
  ADMIN_SECTION_REDIRECTS,
  resolveAdminSection,
  type AdminSection,
} from './types'

describe('adminNavItemDefs', () => {
  it('orders the 7 visible items Overview → Learning Operations → Content and Careers → Communication → Governance', () => {
    expect(ADMIN_NAV_GROUP_ORDER).toEqual([
      'Overview',
      'Learning Operations',
      'Content and Careers',
      'Communication',
      'Governance',
    ])

    const groups = adminNavItemDefs.map((item) => item.group)
    const firstIndex = (group: (typeof ADMIN_NAV_GROUP_ORDER)[number]) => groups.indexOf(group)
    for (let i = 1; i < ADMIN_NAV_GROUP_ORDER.length; i += 1) {
      expect(firstIndex(ADMIN_NAV_GROUP_ORDER[i]!)).toBeGreaterThan(
        firstIndex(ADMIN_NAV_GROUP_ORDER[i - 1]!),
      )
    }

    expect(adminNavItemDefs.map((item) => item.key)).toEqual([
      'dashboard',
      'students',
      'classes',
      'jobspy-ops',
      'quizzes',
      'email-station',
      'governance',
    ])
    expect(adminNavItemDefs.map((item) => item.label)).toEqual([
      'Dashboard',
      'Students',
      'Batches',
      'Jobs Management',
      'Assessments',
      'Mailing',
      'Governance',
    ])
  })

  it('exposes unique keys and non-empty labels for every nav item', () => {
    const keys = adminNavItemDefs.map((item) => item.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const item of adminNavItemDefs) {
      expect(item.label.trim().length).toBeGreaterThan(0)
      expect(ADMIN_NAV_GROUP_ORDER).toContain(item.group)
    }
  })

  it('does not expose demoted or internal-named top-level items', () => {
    const labels = adminNavItemDefs.map((item) => item.label)
    const keys = adminNavItemDefs.map((item) => item.key)
    expect(labels).not.toContain('Workflow Board')
    expect(labels).not.toContain('Job Enrichment')
    expect(labels).not.toContain('JobSpy Ops')
    expect(labels).not.toContain('Email Station')
    expect(labels).not.toContain('Quizzes')
    expect(labels).not.toContain('Classes')
    expect(keys).not.toContain('board')
    expect(keys).not.toContain('job-enrichment')
    expect(keys).not.toContain('activity')
    expect(keys).not.toContain('feedback')
    expect(keys).not.toContain('access')
  })
})

describe('resolveAdminSection', () => {
  it('redirects demoted sections to visible hosts', () => {
    expect(ADMIN_SECTION_REDIRECTS).toEqual({
      board: 'students',
      'job-enrichment': 'jobspy-ops',
      activity: 'governance',
      feedback: 'governance',
      access: 'governance',
    })
    expect(resolveAdminSection('board')).toBe('students')
    expect(resolveAdminSection('job-enrichment')).toBe('jobspy-ops')
    expect(resolveAdminSection('activity')).toBe('governance')
    expect(resolveAdminSection('feedback')).toBe('governance')
    expect(resolveAdminSection('access')).toBe('governance')
  })

  it('leaves visible sections unchanged', () => {
    const visible: AdminSection[] = [
      'dashboard',
      'students',
      'classes',
      'jobspy-ops',
      'quizzes',
      'email-station',
      'governance',
    ]
    for (const section of visible) {
      expect(resolveAdminSection(section)).toBe(section)
    }
  })
})
