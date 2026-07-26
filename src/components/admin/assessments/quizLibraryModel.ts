import type { CatalogQuizSummary } from '@/lib/api'

export type QuizLibraryStatus = 'ready' | 'empty'

export type QuizLibraryRow = {
  id: string
  title: string
  /** Best available topic signal from catalog (description); no dedicated topic field. */
  topic: string
  difficulty: string
  questionCount: number
  status: QuizLibraryStatus
  /** Catalog has no updated_at — surface estimated time as the only time metadata. */
  estimatedTime: string
}

export function quizLibraryStatus(questionCount: number): QuizLibraryStatus {
  return questionCount > 0 ? 'ready' : 'empty'
}

export function toQuizLibraryRow(quiz: CatalogQuizSummary): QuizLibraryRow {
  return {
    id: quiz.id,
    title: quiz.title,
    topic: (quiz.description || '').trim() || '—',
    difficulty: quiz.difficulty || '—',
    questionCount: quiz.questionCount,
    status: quizLibraryStatus(quiz.questionCount),
    estimatedTime: quiz.estimatedTime || '—',
  }
}

export function filterQuizLibraryRows(rows: QuizLibraryRow[], search: string): QuizLibraryRow[] {
  const q = search.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((row) => {
    const haystack =
      `${row.title} ${row.topic} ${row.difficulty} ${row.id} ${row.status}`.toLowerCase()
    return haystack.includes(q)
  })
}
