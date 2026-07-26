import { describe, expect, it } from 'vitest'

import { ADMIN_NAV_GROUP_ORDER, adminNavItemDefs } from './navConfig'
import { sectionMetaContent, type AdminNavGroupLabel } from './sectionMeta'
import type { AdminSection } from './types'

const ALL_SECTIONS: AdminSection[] = [
  'dashboard',
  'board',
  'students',
  'classes',
  'jobspy-ops',
  'job-enrichment',
  'quizzes',
  'email-station',
  'activity',
  'feedback',
  'access',
  'governance',
]

describe('sectionMetaContent', () => {
  it('covers every AdminSection with title, description, and section-specific search a11y', () => {
    expect(Object.keys(sectionMetaContent).sort()).toEqual([...ALL_SECTIONS].sort())

    for (const section of ALL_SECTIONS) {
      const meta = sectionMetaContent[section]
      expect(meta.title.trim().length).toBeGreaterThan(0)
      expect(meta.description.trim().length).toBeGreaterThan(0)
      expect(meta.searchPlaceholder.trim().length).toBeGreaterThan(0)
      expect(meta.searchLabel.trim().length).toBeGreaterThan(0)
      expect(meta.searchPlaceholder.endsWith('…')).toBe(true)
      expect(meta.searchLabel.includes('…')).toBe(false)
    }
  })

  it('does not reuse a single students search label across sections', () => {
    const labels = ALL_SECTIONS.map((s) => sectionMetaContent[s].searchLabel)
    const placeholders = ALL_SECTIONS.map((s) => sectionMetaContent[s].searchPlaceholder)
    expect(new Set(labels).size).toBe(ALL_SECTIONS.length)
    expect(new Set(placeholders).size).toBe(ALL_SECTIONS.length)
    expect(sectionMetaContent.students.searchLabel).toBe('Search students')
    expect(sectionMetaContent.dashboard.searchLabel).not.toBe('Search students')
    expect(sectionMetaContent.access.searchLabel).toBe('Search users or roles')
    expect(sectionMetaContent.governance.searchLabel).toBe('Search governance')
  })

  it('assigns sections to the canonical sidebar groups', () => {
    const byGroup = ALL_SECTIONS.reduce(
      (acc, section) => {
        const group = sectionMetaContent[section].group
        acc[group] = [...(acc[group] ?? []), section]
        return acc
      },
      {} as Record<AdminNavGroupLabel, AdminSection[]>,
    )

    expect(Object.keys(byGroup).sort()).toEqual([...ADMIN_NAV_GROUP_ORDER].sort())
    expect(byGroup.Overview).toEqual(['dashboard'])
    expect(byGroup['Learning Operations']).toEqual(['board', 'students', 'classes'])
    expect(byGroup['Content and Careers']).toEqual(['jobspy-ops', 'job-enrichment', 'quizzes'])
    expect(byGroup.Communication).toEqual(['email-station'])
    expect(byGroup.Governance).toEqual(['activity', 'feedback', 'access', 'governance'])
  })

  it('keeps visible section titles aligned with nav labels', () => {
    for (const item of adminNavItemDefs) {
      expect(sectionMetaContent[item.key].title).toBe(item.label)
      expect(sectionMetaContent[item.key].group).toBe(item.group)
    }
  })
})
