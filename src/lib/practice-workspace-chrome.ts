/**
 * Practice workspace chrome — fill-mode pages for protected engines.
 * Presentation only; engines stay untouched under src/features/*.
 */
export const PRACTICE_ENGINE_PAGES = [
  'practice-code',
  'practice-sql',
  'practice-typing',
  'practice-powerbi',
] as const

export type PracticeEnginePage = (typeof PRACTICE_ENGINE_PAGES)[number]

export function isPracticeEnginePage(page: string): page is PracticeEnginePage {
  return (PRACTICE_ENGINE_PAGES as readonly string[]).includes(page)
}

export function studentContentModeForPage(
  page: string,
): 'fill' | 'scroll' {
  if (page === 'resume-builder' || isPracticeEnginePage(page)) return 'fill'
  return 'scroll'
}
