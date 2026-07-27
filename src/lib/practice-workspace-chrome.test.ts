import { describe, expect, it } from 'vitest'

import {
  isPracticeEnginePage,
  studentContentModeForPage,
} from './practice-workspace-chrome'

describe('practice workspace chrome', () => {
  it('marks engine pages as fill mode', () => {
    expect(isPracticeEnginePage('practice-code')).toBe(true)
    expect(studentContentModeForPage('practice-code')).toBe('fill')
    expect(studentContentModeForPage('practice-sql')).toBe('fill')
    expect(studentContentModeForPage('practice-typing')).toBe('fill')
    expect(studentContentModeForPage('practice-powerbi')).toBe('fill')
  })

  it('keeps studio and dashboard in scroll mode', () => {
    expect(isPracticeEnginePage('practice-studio')).toBe(false)
    expect(studentContentModeForPage('practice-studio')).toBe('scroll')
    expect(studentContentModeForPage('dashboard')).toBe('scroll')
  })

  it('preserves resume-builder fill mode', () => {
    expect(studentContentModeForPage('resume-builder')).toBe('fill')
  })
})
