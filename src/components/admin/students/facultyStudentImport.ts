/**
 * Student_Batch_Upload helpers — template CSV + tag/batch UPDATE builders.
 * Commit remains super_admin on the API (contract freeze).
 */

import type { AdminBatch, AdminStudent } from '@/lib/api'

import { downloadBlob } from '../batches/facultyRosterApi'

export const STUDENT_IMPORT_HEADERS = [
  'action',
  'email',
  'full_name',
  'batch_code',
  'student_tags',
  'send_invite',
  'is_active',
  'enrollment_role',
  'selected_role_code',
  'notes',
] as const

export function buildStudentTemplateCsv(): string {
  const sample = [
    'CREATE',
    'student@example.com',
    'Sample Student',
    'cq-demo-batch',
    'priority|needs-mentor',
    'false',
    'true',
    'student',
    '',
    '',
  ]
  return `${STUDENT_IMPORT_HEADERS.join(',')}\n${sample.join(',')}\n`
}

export function downloadStudentTemplateCsv(): void {
  const blob = new Blob([buildStudentTemplateCsv()], { type: 'text/csv;charset=utf-8' })
  downloadBlob(blob, 'student_batch_template.csv')
}

export function resolveBatchCodeForStudent(
  student: Pick<AdminStudent, 'batch_name'>,
  batches: AdminBatch[],
  preferredCode?: string,
): string | null {
  const preferred = preferredCode?.trim()
  if (preferred) return preferred
  const name = (student.batch_name ?? '').trim().toLowerCase()
  if (!name) return null
  const match = batches.find((batch) => {
    if ((batch.name ?? '').trim().toLowerCase() === name) return true
    if ((batch.batch_code ?? '').trim().toLowerCase() === name) return true
    return false
  })
  return match?.batch_code?.trim() || null
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function buildStudentUpdateCsv(rows: Array<{
  email: string
  full_name: string
  batch_code: string
  student_tags?: string
  is_active?: boolean | null
}>): string {
  const lines = [STUDENT_IMPORT_HEADERS.join(',')]
  for (const row of rows) {
    const cells = [
      'UPDATE',
      row.email,
      row.full_name,
      row.batch_code,
      row.student_tags ?? '',
      'false',
      row.is_active == null ? '' : row.is_active ? 'true' : 'false',
      'student',
      '',
      '',
    ].map((cell) => csvEscape(String(cell)))
    lines.push(cells.join(','))
  }
  return `${lines.join('\n')}\n`
}

export function buildAssignBatchCsv(
  students: AdminStudent[],
  batchCode: string,
): string {
  const code = batchCode.trim()
  return buildStudentUpdateCsv(
    students.map((student) => ({
      email: student.email,
      full_name: student.full_name,
      batch_code: code,
    })),
  )
}

export function buildAddTagsCsv(
  students: AdminStudent[],
  batches: AdminBatch[],
  tags: string[],
  preferredBatchCode?: string,
): { csv: string; missingBatch: AdminStudent[] } {
  const label = tags.map((tag) => tag.trim()).filter(Boolean).join('|')
  const missingBatch: AdminStudent[] = []
  const rows: Array<{
    email: string
    full_name: string
    batch_code: string
    student_tags: string
  }> = []

  for (const student of students) {
    const batchCode = resolveBatchCodeForStudent(student, batches, preferredBatchCode)
    if (!batchCode) {
      missingBatch.push(student)
      continue
    }
    rows.push({
      email: student.email,
      full_name: student.full_name,
      batch_code: batchCode,
      student_tags: label,
    })
  }

  return { csv: buildStudentUpdateCsv(rows), missingBatch }
}

export function parseTagInput(raw: string): string[] {
  return raw
    .split(/[,|;]/)
    .map((part) => part.trim())
    .filter(Boolean)
}

export function csvFileFromString(csv: string, filename: string): File {
  return new File([csv], filename, { type: 'text/csv' })
}
