import { useCallback, useEffect, useState } from 'react'
import { ArrowClockwise, Copy, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import { StatusBadge } from '../widgets/StatusBadge'
import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import {
  assessmentApi,
  type AssessmentQuestion,
  type AssessmentQuizDetail,
} from './assessmentApi'
import { facultyApiMessage, quizStatusLabel, quizStatusVariant } from './assessmentsModel'

type QuestionsTabProps = {
  quizCode: string | null
  onQuizLoaded?: (detail: AssessmentQuizDetail) => void
}

export function QuestionsTab({ quizCode, onQuizLoaded }: QuestionsTabProps) {
  const [detail, setDetail] = useState<AssessmentQuizDetail | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [form, setForm] = useState({
    question_code: '',
    question_order: '1',
    question_type: 'multiple-choice',
    question_title: '',
    question_text: '',
    explanation: '',
    option_a: '',
    option_b: '',
    option_c: '',
    option_d: '',
    correct_option: 'A',
    marks: '1',
  })

  const load = useCallback(async () => {
    if (!quizCode) {
      setDetail(null)
      setError(null)
      return
    }
    setIsLoading(true)
    setError(null)
    try {
      const next = await assessmentApi.getQuiz(quizCode)
      setDetail(next)
      onQuizLoaded?.(next)
      const nextOrder = String((next.questions?.length ?? 0) + 1)
      setForm((f) => ({ ...f, question_order: nextOrder }))
    } catch (err) {
      setDetail(null)
      setError(facultyApiMessage(err, 'Could not load questions.'))
    } finally {
      setIsLoading(false)
    }
  }, [quizCode, onQuizLoaded])

  useEffect(() => {
    void load()
  }, [load])

  const handleCreate = async () => {
    if (!quizCode) return
    setCreating(true)
    setCreateError(null)
    try {
      await assessmentApi.createQuestion(quizCode, {
        question_code: form.question_code.trim(),
        question_order: Number(form.question_order) || 1,
        question_type: form.question_type.trim(),
        question_title: form.question_title.trim(),
        question_text: form.question_text.trim(),
        explanation: form.explanation.trim(),
        option_a: form.option_a.trim() || null,
        option_b: form.option_b.trim() || null,
        option_c: form.option_c.trim() || null,
        option_d: form.option_d.trim() || null,
        correct_option: form.correct_option.trim() || null,
        marks: Number(form.marks) || 1,
      })
      toast.success('Question added.')
      setShowCreate(false)
      setForm((f) => ({
        ...f,
        question_code: '',
        question_title: '',
        question_text: '',
        explanation: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        correct_option: 'A',
      }))
      await load()
    } catch (err) {
      setCreateError(facultyApiMessage(err, 'Could not add question.'))
    } finally {
      setCreating(false)
    }
  }

  const handleDuplicate = async (question: AssessmentQuestion) => {
    try {
      await assessmentApi.duplicateQuestion(question.id)
      toast.success('Question duplicated.')
      await load()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Duplicate failed.'))
    }
  }

  const handleDelete = async (question: AssessmentQuestion) => {
    const ok = window.confirm(
      `Remove question ${question.question_code || question.order}? If students already answered it, it will be soft-deleted.`,
    )
    if (!ok) return
    try {
      const result = await assessmentApi.deleteQuestion(question.id)
      toast.success(result.soft_deleted ? 'Question soft-deleted (attempts exist).' : 'Question deleted.')
      await load()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Delete failed.'))
    }
  }

  if (!quizCode) {
    return (
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0')}>
        <div className={adminPaneHeaderClass}>Questions</div>
        <div className={adminPaneScrollBodyClass}>
          <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-10 text-center text-[11px] text-muted-foreground">
            Select a quiz in Library first, then open Questions to review and edit items.
          </div>
        </div>
      </div>
    )
  }

  const questions = detail?.questions ?? []

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-8')}>
        <div className={cn(adminPaneHeaderClass, 'flex flex-wrap items-center justify-between gap-2')}>
          <div className="min-w-0">
            <span>Questions</span>
            {detail ? (
              <p className="mt-0.5 truncate text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                {detail.title} · {detail.quiz_code}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5">
            {detail ? (
              <StatusBadge
                text={quizStatusLabel(detail.status)}
                variant={quizStatusVariant(detail.status)}
              />
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              onClick={() => setShowCreate((v) => !v)}
            >
              {showCreate ? 'Hide form' : 'Add question'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              onClick={() => void load()}
              disabled={isLoading}
            >
              <ArrowClockwise size={12} className={cn('mr-1', isLoading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
        <div className={adminPaneScrollBodyClass}>
          {error ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800"
            >
              {error}
            </div>
          ) : null}

          {isLoading && !detail ? (
            <p className="px-1 py-8 text-center text-xs text-muted-foreground">Loading questions…</p>
          ) : null}

          {!isLoading && !error && questions.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-8 text-center text-[11px] text-muted-foreground">
              No questions yet. Add one here or upload a spreadsheet (preview → commit).
            </div>
          ) : null}

          <ul className="space-y-2">
            {questions.map((question) => (
              <li
                key={question.id}
                className={cn(
                  'rounded-md border border-border/70 bg-white px-3 py-2.5 dark:bg-card',
                  !question.is_active && 'opacity-60',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      #{question.order}
                      {question.question_code ? ` · ${question.question_code}` : ''} ·{' '}
                      {question.question_type}
                      {!question.is_active ? ' · inactive' : ''}
                    </p>
                    <p className="mt-1 break-words text-sm font-semibold text-foreground">
                      {question.title}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">
                      {question.prompt}
                    </p>
                    {question.options?.length ? (
                      <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-xs text-foreground">
                        {question.options.map((option, index) => (
                          <li
                            key={`${question.id}-${index}`}
                            className={cn(
                              'break-words',
                              question.correct_index === index && 'font-semibold text-emerald-700',
                            )}
                          >
                            {option}
                          </li>
                        ))}
                      </ol>
                    ) : null}
                    {question.answer ? (
                      <p className="mt-2 break-words text-xs">
                        <span className="font-semibold">Answer:</span> {question.answer}
                      </p>
                    ) : null}
                    <p className="mt-2 whitespace-pre-wrap break-words text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground">Explanation:</span>{' '}
                      {question.explanation}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[10px]"
                      title="Duplicate"
                      onClick={() => void handleDuplicate(question)}
                    >
                      <Copy size={12} className="mr-1" />
                      Duplicate
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[10px] text-red-700"
                      title="Delete"
                      onClick={() => void handleDelete(question)}
                    >
                      <Trash size={12} className="mr-1" />
                      Delete
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-4')}>
        <div className={adminPaneHeaderClass}>{showCreate ? 'Add question' : 'Quiz summary'}</div>
        <div className={adminPaneScrollBodyClass}>
          {showCreate ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="q-code">Code</Label>
                  <Input
                    id="q-code"
                    className="mt-1 h-8 text-xs"
                    value={form.question_code}
                    onChange={(e) => setForm((f) => ({ ...f, question_code: e.target.value }))}
                    placeholder="q-intro-1"
                  />
                </div>
                <div>
                  <Label htmlFor="q-order">Order</Label>
                  <Input
                    id="q-order"
                    type="number"
                    min={1}
                    className="mt-1 h-8 text-xs"
                    value={form.question_order}
                    onChange={(e) => setForm((f) => ({ ...f, question_order: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="q-title">Title</Label>
                <Input
                  id="q-title"
                  className="mt-1 h-8 text-xs"
                  value={form.question_title}
                  onChange={(e) => setForm((f) => ({ ...f, question_title: e.target.value }))}
                />
              </div>
              <div>
                <Label htmlFor="q-text">Prompt</Label>
                <textarea
                  id="q-text"
                  className="mt-1 min-h-[64px] w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                  value={form.question_text}
                  onChange={(e) => setForm((f) => ({ ...f, question_text: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['a', form.option_a],
                    ['b', form.option_b],
                    ['c', form.option_c],
                    ['d', form.option_d],
                  ] as const
                ).map(([letter, value]) => (
                  <div key={letter}>
                    <Label htmlFor={`opt-${letter}`}>Option {letter.toUpperCase()}</Label>
                    <Input
                      id={`opt-${letter}`}
                      className="mt-1 h-8 text-xs"
                      value={value}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          [`option_${letter}`]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="q-correct">Correct (A–D)</Label>
                  <Input
                    id="q-correct"
                    className="mt-1 h-8 text-xs uppercase"
                    value={form.correct_option}
                    onChange={(e) => setForm((f) => ({ ...f, correct_option: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="q-marks">Marks</Label>
                  <Input
                    id="q-marks"
                    type="number"
                    min={1}
                    className="mt-1 h-8 text-xs"
                    value={form.marks}
                    onChange={(e) => setForm((f) => ({ ...f, marks: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="q-explain">Explanation</Label>
                <textarea
                  id="q-explain"
                  className="mt-1 min-h-[56px] w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                  value={form.explanation}
                  onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))}
                />
              </div>
              {createError ? (
                <p role="alert" className="text-xs text-red-700">
                  {createError}
                </p>
              ) : null}
              <Button
                type="button"
                size="sm"
                className="w-full"
                disabled={
                  creating ||
                  !form.question_code.trim() ||
                  !form.question_title.trim() ||
                  !form.question_text.trim() ||
                  !form.explanation.trim()
                }
                onClick={() => void handleCreate()}
              >
                {creating ? 'Saving…' : 'Save question'}
              </Button>
            </div>
          ) : detail ? (
            <dl className="space-y-2 text-[11px] text-muted-foreground">
              <div>
                <dt className="font-semibold text-foreground">Description</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words">{detail.description}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Pass mark</dt>
                <dd className="mt-0.5 tabular-nums">{detail.pass_percentage}%</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Duration</dt>
                <dd className="mt-0.5">{detail.estimated_time || '—'}</dd>
              </div>
              <div>
                <dt className="font-semibold text-foreground">Active questions</dt>
                <dd className="mt-0.5 tabular-nums">{questions.filter((q) => q.is_active).length}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-[11px] text-muted-foreground">Load a quiz to see its summary.</p>
          )}
        </div>
      </div>
    </div>
  )
}
