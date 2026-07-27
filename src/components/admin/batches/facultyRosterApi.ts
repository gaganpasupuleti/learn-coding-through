/**
 * Faculty batch catalog + shared import types (Agent D APIs).
 * Paths under /api/v1/admin — snake_case responses match contract freeze.
 */

import { API_BASE_URL, getAuthToken } from '@/lib/auth'
import { fetchAdminActivity, type AdminActivityLog } from '@/lib/api'

export type FacultyImportKind = 'batch_catalog' | 'student_batch' | string

export type FacultyImportForecast = {
  insert: number
  update: number
  archive: number
  delete: number
  skip: number
  reject: number
}

export type FacultyImportRowResult = {
  row_number: number
  action: string
  status: string
  entity_key: string | null
  message: string | null
}

export type FacultyImportRowError = {
  row: number
  detail: string
}

export type FacultyImportPreview = {
  preview_token: string
  checksum: string
  kind: FacultyImportKind
  forecast: FacultyImportForecast
  impact: Record<string, number>
  rows: FacultyImportRowResult[]
  errors: FacultyImportRowError[]
}

export type FacultyImportCommit = {
  import_job_id: number
  preview_token: string | null
  checksum: string | null
  kind: FacultyImportKind
  inserted: number
  updated: number
  skipped: number
  rejected: number
  archived: number
  deleted: number
  invites_queued: number
  invites_sent: number
  invites_failed: number
  rows: FacultyImportRowResult[]
  errors: FacultyImportRowError[]
}

export type PersistedImportHistoryEntry = {
  import_job_id: number | null
  kind: 'batch_catalog' | 'student_batch' | 'unknown'
  action: string
  details: string | null
  created_at: string
  created_at_ist?: string | null
}

export class FacultyRosterApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'FacultyRosterApiError'
    this.status = status
  }
}

function requireToken(explicit?: string): string {
  const token = (explicit ?? getAuthToken() ?? '').trim()
  if (!token) {
    throw new FacultyRosterApiError('Sign in as admin to run faculty imports.', 401)
  }
  return token
}

function candidateUrls(path: string): string[] {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const urls: string[] = []
  const seen = new Set<string>()
  const add = (url: string) => {
    if (!url || seen.has(url)) return
    seen.add(url)
    urls.push(url)
  }
  if (API_BASE_URL) {
    add(`${API_BASE_URL.replace(/\/$/, '')}${normalized}`)
  }
  add(`/api/v1${normalized}`)
  return urls
}

function extractDetail(payload: unknown, status: number): string {
  if (!payload || typeof payload !== 'object') return `Request failed (${status}).`
  const detail = (payload as { detail?: unknown }).detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((item) => {
        if (typeof item === 'object' && item !== null && 'msg' in item) {
          return String((item as { msg: unknown }).msg)
        }
        return String(item)
      })
      .join('; ')
  }
  return `Request failed (${status}).`
}

async function parseJson(response: Response): Promise<unknown> {
  const raw = await response.text()
  const trimmed = raw.trim()
  if (trimmed.startsWith('<')) {
    throw new FacultyRosterApiError(
      response.ok
        ? 'Unexpected HTML from admin API.'
        : `Admin API unavailable (${response.status}).`,
      response.status,
    )
  }
  let data: unknown = null
  if (trimmed) {
    try {
      data = JSON.parse(trimmed) as unknown
    } catch {
      throw new FacultyRosterApiError(`Unreadable admin API response (${response.status}).`, response.status)
    }
  }
  if (!response.ok) {
    throw new FacultyRosterApiError(extractDetail(data, response.status), response.status)
  }
  return data
}

async function rosterRequest(
  path: string,
  init: RequestInit = {},
  options?: { blob?: boolean; token?: string },
): Promise<unknown> {
  const token = requireToken(options?.token)
  const urls = candidateUrls(path)
  let lastError: unknown = null

  for (let index = 0; index < urls.length; index += 1) {
    const url = urls[index]
    const hasMore = index < urls.length - 1
    const headers = new Headers(init.headers)
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }
    const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData
    if (!isForm && init.body != null && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }

    try {
      const response = await fetch(url, { ...init, headers })
      if (options?.blob) {
        if (!response.ok) {
          await parseJson(response)
        }
        return await response.blob()
      }
      if (!response.ok && hasMore && [404, 405, 500, 502, 503].includes(response.status)) {
        continue
      }
      return await parseJson(response)
    } catch (error) {
      lastError = error
      if (!hasMore) break
      if (error instanceof FacultyRosterApiError && ![404, 405, 500, 502, 503].includes(error.status)) {
        throw error
      }
    }
  }

  if (lastError instanceof Error) throw lastError
  throw new FacultyRosterApiError('Faculty roster request failed.', 0)
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function downloadBlob(blob: Blob, filename: string): void {
  triggerDownload(blob, filename)
}

export function facultyApiMessage(error: unknown, fallback: string): string {
  if (error instanceof FacultyRosterApiError) return error.message
  if (error instanceof Error && error.message.trim()) return error.message
  return fallback
}

export function canCommitFacultyImport(
  preview: FacultyImportPreview | null,
  previewedSinceFileChange: boolean,
): boolean {
  return Boolean(previewedSinceFileChange && preview?.preview_token?.trim())
}

export function previewHasBlockingRejects(preview: FacultyImportPreview | null): boolean {
  if (!preview) return false
  return preview.forecast.reject > 0 || preview.errors.length > 0
}

export function rowErrorsToCsv(errors: FacultyImportRowError[]): string {
  const lines = ['row,detail']
  for (const err of errors) {
    const detail = String(err.detail ?? '').replace(/"/g, '""')
    lines.push(`${err.row},"${detail}"`)
  }
  return `${lines.join('\n')}\n`
}

export function downloadRowErrorsCsv(errors: FacultyImportRowError[], filename: string): void {
  const blob = new Blob([rowErrorsToCsv(errors)], { type: 'text/csv;charset=utf-8' })
  triggerDownload(blob, filename)
}

const IMPORT_HISTORY_ACTIONS = new Set(['batch_import_commit', 'student_import_commit'])

export function parseImportJobId(details: string | null | undefined): number | null {
  if (!details) return null
  const match = /\bjob=(\d+)\b/i.exec(details)
  if (!match) return null
  const id = Number(match[1])
  return Number.isFinite(id) ? id : null
}

export function importHistoryKindFromAction(
  action: string,
): PersistedImportHistoryEntry['kind'] {
  if (action === 'batch_import_commit') return 'batch_catalog'
  if (action === 'student_import_commit') return 'student_batch'
  return 'unknown'
}

/** Map persisted admin activity rows that record import commits (admin_import_jobs). */
export function mapActivityToImportHistory(logs: AdminActivityLog[]): PersistedImportHistoryEntry[] {
  return logs
    .filter((row) => IMPORT_HISTORY_ACTIONS.has(row.action))
    .map((row) => ({
      import_job_id: parseImportJobId(row.details),
      kind: importHistoryKindFromAction(row.action),
      action: row.action,
      details: row.details,
      created_at: row.created_at,
      created_at_ist: row.created_at_ist,
    }))
}

export const facultyRosterApi = {
  downloadBatchTemplate(token?: string): Promise<Blob> {
    return rosterRequest('/admin/batches/template', {}, { blob: true, token }) as Promise<Blob>
  },

  exportBatches(token?: string): Promise<Blob> {
    return rosterRequest('/admin/batches/export', {}, { blob: true, token }) as Promise<Blob>
  },

  previewBatchImport(file: File, token?: string): Promise<FacultyImportPreview> {
    const form = new FormData()
    form.append('file', file, file.name || 'batch_catalog.csv')
    return rosterRequest(
      '/admin/batches/import/preview',
      { method: 'POST', body: form },
      { token },
    ) as Promise<FacultyImportPreview>
  },

  commitBatchImport(file: File, previewToken: string, token?: string): Promise<FacultyImportCommit> {
    const form = new FormData()
    form.append('file', file, file.name || 'batch_catalog.csv')
    form.append('preview_token', previewToken)
    return rosterRequest(
      '/admin/batches/import/commit',
      { method: 'POST', body: form },
      { token },
    ) as Promise<FacultyImportCommit>
  },

  previewStudentImport(file: File, token?: string): Promise<FacultyImportPreview> {
    const form = new FormData()
    form.append('file', file, file.name || 'student_batch.csv')
    return rosterRequest(
      '/admin/students/import/preview',
      { method: 'POST', body: form },
      { token },
    ) as Promise<FacultyImportPreview>
  },

  commitStudentImport(file: File, previewToken: string, token?: string): Promise<FacultyImportCommit> {
    const form = new FormData()
    form.append('file', file, file.name || 'student_batch.csv')
    form.append('preview_token', previewToken)
    return rosterRequest(
      '/admin/students/import/commit',
      { method: 'POST', body: form },
      { token },
    ) as Promise<FacultyImportCommit>
  },

  async listPersistedImportHistory(
    token?: string,
    limit = 40,
  ): Promise<PersistedImportHistoryEntry[]> {
    const t = requireToken(token)
    const logs = await fetchAdminActivity(t, limit)
    return mapActivityToImportHistory(logs)
  },
}
