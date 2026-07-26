import { JobsManagementView } from '@/components/admin/jobs/JobsManagementView'

/** Faculty Jobs Management (replaces internal job ops screen). */
export function JobSpyOpsView() {
  return <JobsManagementView initialTab="jobs" />
}
