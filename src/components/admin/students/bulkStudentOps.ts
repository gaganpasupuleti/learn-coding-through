import {
  type AdminStudent,
  type AdminStudentUpdatePayload,
  updateAdminStudent,
} from '@/lib/api'

export type BulkOpFailure = { id: number; error: string }

export type BulkOpResult = {
  updated: AdminStudent[]
  failed: BulkOpFailure[]
}

export type BulkStudentUpdater = (
  token: string,
  studentId: number,
  payload: AdminStudentUpdatePayload,
) => Promise<AdminStudent>

/** Apply one PATCH payload to each selected student via the real admin API. */
export async function applyBulkStudentPatch(
  token: string,
  studentIds: number[],
  payload: AdminStudentUpdatePayload,
  updater: BulkStudentUpdater = updateAdminStudent,
): Promise<BulkOpResult> {
  const updated: AdminStudent[] = []
  const failed: BulkOpFailure[] = []

  for (const id of studentIds) {
    try {
      const row = await updater(token, id, payload)
      updated.push(row)
    } catch (error) {
      failed.push({
        id,
        error: error instanceof Error ? error.message : 'Update failed',
      })
    }
  }

  return { updated, failed }
}

export function describeBulkPayload(payload: AdminStudentUpdatePayload): string {
  const parts: string[] = []
  if (payload.is_active === true) parts.push('activate')
  if (payload.is_active === false) parts.push('deactivate')
  if (payload.batch_name !== undefined) {
    parts.push(payload.batch_name ? `batch → ${payload.batch_name}` : 'clear batch')
  }
  if (payload.cohort_name !== undefined) {
    parts.push(payload.cohort_name ? `cohort → ${payload.cohort_name}` : 'clear cohort')
  }
  if (payload.full_name !== undefined) parts.push(`name → ${payload.full_name}`)
  if (payload.role !== undefined) parts.push(`role → ${payload.role}`)
  if (payload.credit_balance !== undefined) parts.push(`credits → ${payload.credit_balance}`)
  if (payload.xp_points !== undefined) parts.push(`XP → ${payload.xp_points}`)
  return parts.length > 0 ? parts.join(', ') : 'no changes'
}

export function mergeStudentsAfterBulk(
  students: AdminStudent[],
  updated: AdminStudent[],
): AdminStudent[] {
  if (updated.length === 0) return students
  const byId = new Map(updated.map((row) => [row.id, row]))
  return students.map((row) => byId.get(row.id) ?? row)
}
