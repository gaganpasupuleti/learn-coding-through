import { describe, expect, it } from 'vitest'

import { ADMIN_NAV_GROUP_DEFS, groupAdminSectionNav } from './adminNavGroups'
import { ADMIN_NAV_HIDDEN_STORAGE_KEY } from '@/hooks/useAdminNavCollapsed'

const FULL_NAV = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'board', label: 'Workflow Board' },
  { id: 'students', label: 'Students' },
  { id: 'classes', label: 'Classes' },
  { id: 'jobspy-ops', label: 'JobSpy Ops' },
  { id: 'email-station', label: 'Email Station' },
  { id: 'job-enrichment', label: 'Job Enrichment' },
  { id: 'quizzes', label: 'Quizzes' },
  { id: 'activity', label: 'Activity' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'access', label: 'Access Control' },
]

describe('groupAdminSectionNav', () => {
  it('preserves all Admin section IDs and caller labels across groups', () => {
    const groups = groupAdminSectionNav(FULL_NAV)
    const ids = groups.flatMap((g) => g.items.map((i) => i.id))
    const labels = groups.flatMap((g) => g.items.map((i) => i.label))

    expect(groups.map((g) => g.label)).toEqual([
      'Overview',
      'Learning Operations',
      'Jobs and Assessments',
      'Communication',
      'Governance',
    ])
    expect(ids).toEqual([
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
    expect(labels).toContain('Workflow Board')
    expect(labels).toContain('Access Control')
    expect(ids).toHaveLength(FULL_NAV.length)
  })

  it('skips missing sections without inventing IDs', () => {
    const groups = groupAdminSectionNav([
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'access', label: 'Access Control' },
    ])
    expect(groups).toEqual([
      { label: 'Overview', items: [{ id: 'dashboard', label: 'Dashboard' }] },
      { label: 'Governance', items: [{ id: 'access', label: 'Access Control' }] },
    ])
  })

  it('covers every canonical admin section id exactly once', () => {
    const defined = ADMIN_NAV_GROUP_DEFS.flatMap((g) => [...g.itemIds])
    expect(new Set(defined).size).toBe(defined.length)
    expect(defined.sort()).toEqual(
      [
        'access',
        'activity',
        'board',
        'classes',
        'dashboard',
        'email-station',
        'feedback',
        'job-enrichment',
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
