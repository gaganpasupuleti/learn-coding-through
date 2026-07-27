import { describe, expect, it } from 'vitest'

import {
  APPLY_STUDENT_HUB_REDIRECT,
  STUDENT_HUB_REDIRECT_TARGET,
  STUDENT_NAV_GROUPS,
  getActiveStudentNavPage,
  isStudentNavItemActive,
  listPrimaryStudentNavPages,
  resolveStudentDeepLink,
  resolveStudentShellPage,
} from '@/lib/student-navigation'

describe('student navigation registry (Phase 32 freeze)', () => {
  it('ships HOME / LEARNING / PRACTICE / CAREER / ACCOUNT groups', () => {
    expect(STUDENT_NAV_GROUPS.map((g) => g.key)).toEqual([
      'HOME',
      'LEARNING',
      'PRACTICE',
      'CAREER',
      'ACCOUNT',
    ])
  })

  it('demotes Hub and Flow Path from primary nav', () => {
    const pages = listPrimaryStudentNavPages()
    expect(pages).not.toContain('hub')
    expect(pages).not.toContain('flow-roadmap')
  })

  it('places Progress under LEARNING and Settings under ACCOUNT only', () => {
    const learning = STUDENT_NAV_GROUPS.find((g) => g.key === 'LEARNING')!
    const account = STUDENT_NAV_GROUPS.find((g) => g.key === 'ACCOUNT')!
    expect(learning.items.map((i) => i.page)).toEqual([
      'calendar',
      'live-classes',
      'study-materials',
      'assignments',
      'progress',
    ])
    expect(account.items.map((i) => i.page)).toEqual(['settings'])
  })

  it('labels quiz as Assessments in PRACTICE (not Flow Path)', () => {
    const practice = STUDENT_NAV_GROUPS.find((g) => g.key === 'PRACTICE')!
    expect(practice.items.map((i) => i.page)).toEqual([
      'practice-studio',
      'practice-code',
      'practice-sql',
      'practice-typing',
      'practice-powerbi',
      'quiz',
    ])
    expect(practice.items.find((i) => i.page === 'quiz')?.label).toBe('Assessments')
  })

  it('keeps Projects locked in CAREER', () => {
    const career = STUDENT_NAV_GROUPS.find((g) => g.key === 'CAREER')!
    expect(career.items.find((i) => i.page === 'projects')?.locked).toBe(true)
  })

  it('maps nested resume-builder → Resume Lab and learning → Projects', () => {
    expect(resolveStudentShellPage('resume-builder')).toBe('resume')
    expect(resolveStudentShellPage('learning')).toBe('projects')
  })

  it('highlights Assessments for quiz, not Assignments', () => {
    expect(isStudentNavItemActive('quiz', 'quiz')).toBe(true)
    expect(isStudentNavItemActive('assignments', 'quiz')).toBe(false)
  })

  it('highlights Progress for Hub (redirect target)', () => {
    expect(getActiveStudentNavPage('hub')).toBe('progress')
    expect(isStudentNavItemActive('progress', 'hub')).toBe(true)
  })

  it('leaves Flow Path without a primary active item', () => {
    expect(getActiveStudentNavPage('flow-roadmap')).toBeNull()
  })

  it('resolves deep-link aliases and allowlist', () => {
    expect(resolveStudentDeepLink('landing')).toBe('dashboard')
    expect(resolveStudentDeepLink('course-player')).toBe('study-materials')
    expect(resolveStudentDeepLink('learning-planner')).toBe('calendar')
    expect(resolveStudentDeepLink('practice')).toBe('practice-code')
    expect(resolveStudentDeepLink('typing')).toBe('practice-typing')
    expect(resolveStudentDeepLink('resume-builder')).toBe('resume-builder')
    expect(resolveStudentDeepLink('not-a-page')).toBeNull()
  })

  it('redirects Hub deep-links to Progress when APPLY_STUDENT_HUB_REDIRECT is on', () => {
    expect(APPLY_STUDENT_HUB_REDIRECT).toBe(true)
    expect(STUDENT_HUB_REDIRECT_TARGET).toBe('progress')
    expect(resolveStudentDeepLink('hub')).toBe('progress')
  })
})
