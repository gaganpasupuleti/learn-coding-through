import { describe, expect, it } from 'vitest'

import { ADMIN_NAV_GROUP_ORDER, adminNavItemDefs } from './navConfig'

describe('adminNavItemDefs', () => {
  it('orders items by sidebar grouping Overview → Learning Ops → Jobs → Communication → Governance', () => {
    expect(ADMIN_NAV_GROUP_ORDER).toEqual([
      'Overview',
      'Learning Ops',
      'Jobs',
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
})
