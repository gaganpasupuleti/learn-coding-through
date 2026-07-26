import type { AdminStudent } from '@/lib/api'

import type { StudentWorkflowStage } from '../types'

export type ActiveFilter = 'all' | 'active' | 'inactive'
export type StageFilter = 'all' | StudentWorkflowStage

export type StudentDirectoryFilters = {
  search: string
  active: ActiveFilter
  batch: string
  stage: StageFilter
}

export type StagedStudent = AdminStudent & { stage: StudentWorkflowStage }

export function filterDirectoryStudents(
  students: StagedStudent[],
  filters: StudentDirectoryFilters,
): StagedStudent[] {
  const q = filters.search.trim().toLowerCase()
  const batchNeedle = filters.batch.trim().toLowerCase()

  return students.filter((student) => {
    if (filters.active === 'active' && !student.is_active) return false
    if (filters.active === 'inactive' && student.is_active) return false
    if (filters.stage !== 'all' && student.stage !== filters.stage) return false
    if (batchNeedle) {
      const batch = (student.batch_name ?? '').toLowerCase()
      if (!batch.includes(batchNeedle)) return false
    }
    if (!q) return true
    const haystack =
      `${student.full_name} ${student.email} ${student.batch_name ?? ''} ${student.cohort_name ?? ''} ${student.role}`.toLowerCase()
    return haystack.includes(q)
  })
}

export function uniqueBatchNames(students: AdminStudent[]): string[] {
  const names = new Set<string>()
  for (const student of students) {
    const name = student.batch_name?.trim()
    if (name) names.add(name)
  }
  return [...names].sort((a, b) => a.localeCompare(b))
}
