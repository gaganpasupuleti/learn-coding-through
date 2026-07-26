import { describe, expect, it } from 'vitest'

import { ADMIN_NAV_GROUP_DEFS, groupAdminSectionNav } from './adminNavGroups'
import { ADMIN_NAV_HIDDEN_STORAGE_KEY } from '@/hooks/useAdminNavCollapsed'

const FULL_NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'students', label: 'Students' },
  { id: 'classes', label: 'Batches' },
  { id: 'jobspy-ops', label: 'Jobs Management' },
  { id: 'quizzes', label: 'Assessments' },
  { id: 'email-station', label: 'Mailing' },
  { id: 'governance', label: 'Governance' },
]

describe('groupAdminSectionNav', () => {
  it('preserves all visible Admin section IDs and caller labels across groups', () => {
    const groups = groupAdminSectionNav(FULL_NAV)
    const ids = groups.flatMap((g) => g.items.map((i) => i.id))
    const labels = groups.flatMap((g) => g.items.map((i) => i.label))

    expect(groups.map((g) => g.label)).toEqual([
      'Overview',
      'Learning Operations',
      'Content and Careers',
      'Communication',
      'Governance',
    ])
    expect(ids).toEqual([
      'dashboard',
      'students',
      'classes',
      'jobspy-ops',
      'quizzes',
      'email-station',
      'governance',
    ])
    expect(labels).toEqual([
      'Dashboard',
      'Students',
      'Batches',
      'Jobs Management',
      'Assessments',
      'Mailing',
      'Governance',
    ])
    expect(ids).toHaveLength(FULL_NAV.length)
  })

  it('skips missing sections without inventing IDs', () => {
    const groups = groupAdminSectionNav([
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'governance', label: 'Governance' },
    ])
    expect(groups).toEqual([
      { label: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard' }] },
      { label: 'Governance', items: [{ id: 'governance', label: 'Governance' }] },
    ])
  })

  it('covers every visible canonical admin section id exactly once', () => {
    const defined = ADMIN_NAV_GROUP_DEFS.flatMap((g) => [...g.itemIds])
    expect(new Set(defined).size).toBe(defined.length)
    expect(defined.sort()).toEqual(
      [
        'classes',
        'dashboard',
        'email-station',
        'governance',
        'jobspy-ops',
        'quizzes',
        'students',
      ].sort(),
    )
  })
})

describe('admin nav collapse storage', () => {
  it('uses a key distinct from the student sidebar', () => {
    expect(ADMIN_NAV_HIDDEN_STORAGE_KEY).toBe('cq-admin-nav-hidden')
    expect(ADMIN_NAV_HIDDEN_STORAGE_KEY).not.toBe('cq-student-nav-hidden')
  })
})
