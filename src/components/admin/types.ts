export type AdminSection =
  | 'dashboard'
  | 'board'
  | 'students'
  | 'classes'
  | 'jobspy-ops'
  | 'email-station'
  | 'job-enrichment'
  | 'quizzes'
  | 'activity'
  | 'feedback'
  | 'access'
  | 'governance'

/** Tabs hosted under the single Governance nav section (Agent F may refine). */
export type GovernanceTab = 'activity' | 'feedback' | 'access'

/**
 * Legacy / demoted section keys → visible section.
 * Keeps old keys in AdminSection for workspace state + dashboard deep-links.
 */
export const ADMIN_SECTION_REDIRECTS: Partial<Record<AdminSection, AdminSection>> = {
  board: 'students',
  'job-enrichment': 'jobspy-ops',
  activity: 'governance',
  feedback: 'governance',
  access: 'governance',
}

export function resolveAdminSection(section: AdminSection): AdminSection {
  return ADMIN_SECTION_REDIRECTS[section] ?? section
}

export function governanceTabFromSection(section: AdminSection): GovernanceTab | null {
  if (section === 'activity' || section === 'feedback' || section === 'access') return section
  return null
}

export type StudentWorkflowStage = 'new' | 'enrolled' | 'in_progress' | 'needs_attention'
