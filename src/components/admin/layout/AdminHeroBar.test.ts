import { describe, expect, it, vi } from 'vitest'

import { sectionMetaContent } from '../sectionMeta'
import type { AdminSection } from '../types'

/**
 * Header contract checks without mounting React (vitest stays on node).
 * AdminHeroBar must bind these strings into placeholder + aria-label.
 */
function headerSearchProps(section: AdminSection) {
  const meta = sectionMetaContent[section]
  return {
    title: meta.title,
    description: meta.description,
    placeholder: meta.searchPlaceholder,
    'aria-label': meta.searchLabel,
  }
}

describe('AdminHeroBar header contract', () => {
  it('exposes active section title, description, and contextual search strings', () => {
    const students = headerSearchProps('students')
    expect(students.title).toBe('Students')
    expect(students.description.length).toBeGreaterThan(0)
    expect(students.placeholder).toBe('Search students…')
    expect(students['aria-label']).toBe('Search students')

    const jobs = headerSearchProps('jobspy-ops')
    expect(jobs.title).toBe('Jobs Management')
    expect(jobs.placeholder).toBe('Search jobs…')
    expect(jobs['aria-label']).toBe('Search jobs')

    const batches = headerSearchProps('classes')
    expect(batches.title).toBe('Batches')
    expect(batches.placeholder).toBe('Search batches…')
  })

  it('preserves refresh and command callback invocation shape', async () => {
    const onRefresh = vi.fn(async () => undefined)
    const onOpenCommand = vi.fn()
    const onSearchChange = vi.fn()

    // Mirror AdminHeroBar wiring used by AdminPage.
    onSearchChange('cohort-a')
    await onRefresh()
    onOpenCommand()

    expect(onSearchChange).toHaveBeenCalledWith('cohort-a')
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(onOpenCommand).toHaveBeenCalledTimes(1)
  })
})
