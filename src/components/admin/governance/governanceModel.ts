/** Governance page: Activity | Feedback | Access (single nav destination). */

export type GovernanceTab = 'activity' | 'feedback' | 'access'

export const GOVERNANCE_TABS: Array<{ id: GovernanceTab; label: string }> = [
  { id: 'activity', label: 'Activity' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'access', label: 'Access' },
]

/** Section key Agent A wires in AdminPage (legacy activity/feedback/access redirect here). */
export const GOVERNANCE_SECTION_KEY = 'governance' as const

export function isGovernanceTab(value: string): value is GovernanceTab {
  return value === 'activity' || value === 'feedback' || value === 'access'
}

export function resolveGovernanceTab(
  preferred: string | null | undefined,
  fallback: GovernanceTab = 'activity',
): GovernanceTab {
  if (preferred && isGovernanceTab(preferred)) return preferred
  return fallback
}
