export type AdminShellSectionNavItem = { id: string; label: string }

export type AdminNavGroup = {
  label: string
  items: AdminShellSectionNavItem[]
}

/** Canonical Admin section order/groups — IDs must match AdminSection / navConfig. */
export const ADMIN_NAV_GROUP_DEFS: ReadonlyArray<{ label: string; itemIds: readonly string[] }> = [
  { label: 'Overview', itemIds: ['dashboard', 'board'] },
  { label: 'Learning Operations', itemIds: ['students', 'classes'] },
  { label: 'Jobs and Assessments', itemIds: ['jobspy-ops', 'job-enrichment', 'quizzes'] },
  { label: 'Communication', itemIds: ['email-station'] },
  { label: 'Governance', itemIds: ['activity', 'feedback', 'access'] },
]

/** Map flat `sectionNav` into sidebar groups, preserving caller labels and IDs. */
export function groupAdminSectionNav(sectionNav: AdminShellSectionNavItem[]): AdminNavGroup[] {
  const byId = new Map(sectionNav.map((item) => [item.id, item]))
  return ADMIN_NAV_GROUP_DEFS.map((group) => ({
    label: group.label,
    items: group.itemIds
      .map((id) => byId.get(id))
      .filter((item): item is AdminShellSectionNavItem => Boolean(item)),
  })).filter((group) => group.items.length > 0)
}
