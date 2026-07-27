/**
 * Faculty Assessments admin client — `/api/v1/admin/assessments/*` only.
 * Uses JWT admin auth (not Jobs keys). Snake_case matches frozen contract.
 */

import { API_BASE_URL, getAuthToken } from '@/lib/auth'

export type AssessmentQuizStatus = 'draft' | 'published' | 'archived' | string
export type AssessmentAssignmentStatus = 'draft' | 'published' | 'closed' | 'archived' | string
export type AssessmentUploadKind = 'quiz_catalog' | 'quiz_questions' | 'quiz_assignments'

export type AssessmentQuizListItem = {
  quiz_code: string
  title: string
  subject: string | null
  topic: string | null
  difficulty: string
  question_count: number
  assignment_count: number
  status: AssessmentQuizStatus
  updated_at: string | null
}

export type AssessmentQuestion = {
  id: number
  question_code: string | null
  order: number
  question_type: string
  title: string
  prompt: string
  options: string[] | null
  correct_index: number | null
  answer: string | null
  acceptable_answers: string[] | null
  expected_output: string | null
  code_snippet: string | null
  language: string | null
  explanation: string
  marks: number
  topic: string | null
  difficulty: string | null
  is_active: boolean
}

export type AssessmentQuizDetail = {
  quiz_code: string
  title: string
  description: string
  subject: string | null
  topic: string | null
  difficulty: string
  duration_minutes: number | null
  estimated_time: string
  pass_percentage: number
  attempts_allowed: number | null
  shuffle_questions: boolean
  status: AssessmentQuizStatus
  archived_at: string | null
  question_count: number
  assignment_count: number
  created_at: string | null
  updated_at: string | null
  questions: AssessmentQuestion[]
}

export type AssessmentDeleteImpact = {
  quiz_code: string
  attempt_count: number
  assignment_count: number
  question_count: number
  delete_allowed: boolean
  recommended_action: string
  blocking_reasons: string[]
}

export type AssessmentAssignment = {
  assignment_code: string
  quiz_code: string
  batch_code: string
  title: string
  status: AssessmentAssignmentStatus
  available_from: string | null
  due_at: string | null
  attempts_allowed: number | null
  pass_percentage: number | null
  shuffle_questions: boolean
  shuffle_options: boolean
  instructions: string | null
  created_at: string | null
  updated_at: string | null
}

export type AssessmentUploadForecast = {
  insert: number
  update: number
  archive: number
  delete: number
  skip: number
  reject: number
}

export type AssessmentUploadImpact = {
  quizzes_touched: number
  questions_touched: number
  assignments_touched: number
}

export type AssessmentUploadRowPreview = {
  row_number: number
  action: string
  status: string
  entity_key: string | null
  message: string | null
}

export type AssessmentUploadPreview = {
  preview_token: string
  checksum: string
  kind: AssessmentUploadKind
  forecast: AssessmentUploadForecast
  impact: AssessmentUploadImpact
  rows: AssessmentUploadRowPreview[]
  errors: Array<{ row?: number; detail?: string; [key: string]: unknown }>
}

export type AssessmentUploadCommit = {
  import_job_id: number
  kind: AssessmentUploadKind
  inserted: number
  updated: number
  skipped: number
  rejected: number
  archived: number
  deleted: number
  errors: Array<{ row?: number; detail?: string; [key: string]: unknown }>
}

export type AssessmentQuizCreatePayload = {
  quiz_code: string
  title: string
  description: string
  difficulty?: string
  subject?: string | null
  topic?: string | null
  duration_minutes?: number
  pass_percentage?: number
  attempts_allowed?: number | null
  shuffle_questions?: boolean
  status?: 'draft' | 'published' | 'archived'
}

export type AssessmentQuestionCreatePayload = {
  question_code: string
  question_order: number
  question_type: string
  question_title: string
  question_text: string
  explanation: string
  option_a?: string | null
  option_b?: string | null
  option_c?: string | null
  option_d?: string | null
  correct_option?: string | null
  answer_text?: string | null
  marks?: number
  topic?: string | null
  difficulty?: string | null
}

export type AssessmentAssignmentCreatePayload = {
  assignment_code: string
  quiz_code: string
  batch_code: string
  title: string
  available_from?: string | null
  due_at?: string | null
  attempts_allowed?: number | null
  pass_percentage?: number | null
  shuffle_questions?: boolean
  shuffle_options?: boolean
  instructions?: string | null
  status?: 'draft' | 'published' | 'closed' | 'archived'
}

export class AssessmentApiError extends Error {
  readonly status: number
  readonly unavailable: boolean

  constructor(message: string, status: number, unavailable = false) {
    super(message)
    this.name = 'AssessmentApiError'
    this.status = status
    this.unavailable = unavailable
  }
}

function requireToken(): string {
  const token = getAuthToken()
  if (!token) {
    throw new AssessmentApiError('Sign in as admin to manage assessments.', 401)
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

function extractDetailMessage(payload: unknown, status: number): string {
  if (!payload || typeof payload !== 'object') {
    return `Request failed (${status}).`
  }
  const detail = (payload as { detail?: unknown }).detail
  if (typeof detail === 'string' && detail.trim()) return detail
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const nested = detail as { detail?: unknown; message?: unknown }
    if (typeof nested.detail === 'string' && nested.detail.trim()) return nested.detail
    if (typeof nested.message === 'string' && nested.message.trim()) return nested.message
  }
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

async function parseJsonOrThrow(response: Response): Promise<unknown> {
  const raw = await response.text()
  const trimmed = raw.trim()
  if (trimmed.startsWith('<')) {
    throw new AssessmentApiError(
      response.ok
        ? 'Assessments service returned an unexpected page. Check that the API is running.'
        : `Assessments API unavailable (${response.status}).`,
      response.status,
      response.status === 404 || response.status === 502 || response.status === 503,
    )
  }

  let data: unknown = null
  if (trimmed) {
    try {
      data = JSON.parse(trimmed) as unknown
    } catch {
      if (!response.ok) {
        throw new AssessmentApiError(`Request failed (${response.status}).`, response.status)
      }
      throw new AssessmentApiError('Assessments service returned an unreadable response.', response.status)
    }
  }

  if (!response.ok) {
    const unavailable = response.status === 404 || response.status === 502 || response.status === 503
    throw new AssessmentApiError(extractDetailMessage(data, response.status), response.status, unavailable)
  }

  return data
}

async function assessmentRequest(
  path: string,
  init: RequestInit = {},
  options?: { blob?: boolean },
): Promise<unknown> {
  const token = requireToken()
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
          await parseJsonOrThrow(response)
        }
        return response.blob()
      }
      if (!response.ok && hasMore && [404, 405, 502, 503].includes(response.status)) {
        continue
      }
      return parseJsonOrThrow(response)
    } catch (error) {
      lastError = error
      const network =
        error instanceof TypeError ||
        (error instanceof Error && /failed to fetch|networkerror/i.test(error.message))
      if (!hasMore || !network) throw error
    }
  }

  if (lastError instanceof Error) throw lastError
  throw new AssessmentApiError('Could not reach the assessments API.', 503, true)
}

export const assessmentApi = {
  listQuizzes(): Promise<AssessmentQuizListItem[]> {
    return assessmentRequest('/admin/assessments/quizzes') as Promise<AssessmentQuizListItem[]>
  },

  getQuiz(quizCode: string): Promise<AssessmentQuizDetail> {
    return assessmentRequest(
      `/admin/assessments/quizzes/${encodeURIComponent(quizCode)}`,
    ) as Promise<AssessmentQuizDetail>
  },

  createQuiz(payload: AssessmentQuizCreatePayload): Promise<AssessmentQuizDetail> {
    return assessmentRequest('/admin/assessments/quizzes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }) as Promise<AssessmentQuizDetail>
  },

  archiveQuiz(quizCode: string): Promise<AssessmentQuizDetail> {
    return assessmentRequest(`/admin/assessments/quizzes/${encodeURIComponent(quizCode)}/archive`, {
      method: 'POST',
    }) as Promise<AssessmentQuizDetail>
  },

  restoreQuiz(quizCode: string): Promise<AssessmentQuizDetail> {
    return assessmentRequest(`/admin/assessments/quizzes/${encodeURIComponent(quizCode)}/restore`, {
      method: 'POST',
    }) as Promise<AssessmentQuizDetail>
  },

  duplicateQuiz(quizCode: string, newQuizCode: string): Promise<AssessmentQuizDetail> {
    return assessmentRequest(`/admin/assessments/quizzes/${encodeURIComponent(quizCode)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify({ new_quiz_code: newQuizCode }),
    }) as Promise<AssessmentQuizDetail>
  },

  deleteImpact(quizCode: string): Promise<AssessmentDeleteImpact> {
    return assessmentRequest(
      `/admin/assessments/quizzes/${encodeURIComponent(quizCode)}/delete-impact`,
    ) as Promise<AssessmentDeleteImpact>
  },

  deleteQuiz(quizCode: string): Promise<{ deleted: boolean; quiz_code: string }> {
    return assessmentRequest(`/admin/assessments/quizzes/${encodeURIComponent(quizCode)}`, {
      method: 'DELETE',
    }) as Promise<{ deleted: boolean; quiz_code: string }>
  },

  createQuestion(
    quizCode: string,
    payload: AssessmentQuestionCreatePayload,
  ): Promise<AssessmentQuestion> {
    return assessmentRequest(
      `/admin/assessments/quizzes/${encodeURIComponent(quizCode)}/questions`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ) as Promise<AssessmentQuestion>
  },

  deleteQuestion(questionId: number): Promise<{ soft_deleted?: boolean; deleted?: boolean }> {
    return assessmentRequest(`/admin/assessments/questions/${questionId}`, {
      method: 'DELETE',
    }) as Promise<{ soft_deleted?: boolean; deleted?: boolean }>
  },

  duplicateQuestion(questionId: number): Promise<AssessmentQuestion> {
    return assessmentRequest(`/admin/assessments/questions/${questionId}/duplicate`, {
      method: 'POST',
    }) as Promise<AssessmentQuestion>
  },

  async downloadTemplate(): Promise<Blob> {
    return assessmentRequest('/admin/assessments/upload/template', {}, { blob: true }) as Promise<Blob>
  },

  previewUpload(file: File): Promise<AssessmentUploadPreview> {
    return assessmentRequest('/admin/assessments/upload/preview', {
      method: 'POST',
      body: (() => {
        const form = new FormData()
        form.append('file', file)
        return form
      })(),
    }) as Promise<AssessmentUploadPreview>
  },

  commitUpload(previewToken: string): Promise<AssessmentUploadCommit> {
    return assessmentRequest('/admin/assessments/upload/commit', {
      method: 'POST',
      body: JSON.stringify({ preview_token: previewToken }),
    }) as Promise<AssessmentUploadCommit>
  },

  listAssignments(params?: {
    quiz_code?: string
    batch_code?: string
  }): Promise<AssessmentAssignment[]> {
    const qs = new URLSearchParams()
    if (params?.quiz_code) qs.set('quiz_code', params.quiz_code)
    if (params?.batch_code) qs.set('batch_code', params.batch_code)
    const query = qs.toString()
    return assessmentRequest(
      `/admin/assessments/assignments${query ? `?${query}` : ''}`,
    ) as Promise<AssessmentAssignment[]>
  },

  createAssignment(payload: AssessmentAssignmentCreatePayload): Promise<AssessmentAssignment> {
    return assessmentRequest('/admin/assessments/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }) as Promise<AssessmentAssignment>
  },

  publishAssignment(assignmentCode: string): Promise<AssessmentAssignment> {
    return assessmentRequest(
      `/admin/assessments/assignments/${encodeURIComponent(assignmentCode)}/publish`,
      { method: 'POST' },
    ) as Promise<AssessmentAssignment>
  },

  closeAssignment(assignmentCode: string): Promise<AssessmentAssignment> {
    return assessmentRequest(
      `/admin/assessments/assignments/${encodeURIComponent(assignmentCode)}/close`,
      { method: 'POST' },
    ) as Promise<AssessmentAssignment>
  },
}

/** Pure helper: commit is allowed only after a successful preview with a token. */
export function canCommitAssessmentUpload(preview: AssessmentUploadPreview | null): boolean {
  return Boolean(preview?.preview_token?.trim())
}
