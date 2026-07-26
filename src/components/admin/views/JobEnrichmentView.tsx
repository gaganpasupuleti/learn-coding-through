import { JobsManagementView } from '@/components/admin/jobs/JobsManagementView'

/**
 * Legacy section entry — no separate enrichment screen.
 * Routes faculty into unified Jobs Management (Import Status).
 */
export function JobEnrichmentView() {
  return <JobsManagementView initialTab="import" />
}
