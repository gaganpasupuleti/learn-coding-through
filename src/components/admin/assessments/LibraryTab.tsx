import { useState } from 'react'
import { ArrowClockwise, Archive, Copy, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDateTimeISTShort } from '@/lib/formatDateTimeIST'
import { cn } from '@/lib/utils'

import { StatusBadge } from '../widgets/StatusBadge'
import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import {
  assessmentApi,
  AssessmentApiError,
  type AssessmentDeleteImpact,
  type AssessmentQuizListItem,
} from './assessmentApi'
import { DeleteImpactDialog } from './DeleteImpactDialog'
import { facultyApiMessage, quizStatusLabel, quizStatusVariant } from './assessmentsModel'

type LibraryTabProps = {
  rows: AssessmentQuizListItem[]
  selectedQuizCode: string | null
  isLoading: boolean
  error: string | null
  unavailable: boolean
  onSelect: (quizCode: string) => void
  onRefresh: () => void
  onOpenQuestions: (quizCode: string) => void
}

export function LibraryTab({
  rows,
  selectedQuizCode,
  isLoading,
  error,
  unavailable,
  onSelect,
  onRefresh,
  onOpenQuestions,
}: LibraryTabProps) {
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [form, setForm] = useState({
    quiz_code: '',
    title: '',
    description: '',
    difficulty: 'beginner',
    subject: '',
    topic: '',
    duration_minutes: '15',
  })

  const [deleteCode, setDeleteCode] = useState<string | null>(null)
  const [deleteTitle, setDeleteTitle] = useState('')
  const [impact, setImpact] = useState<AssessmentDeleteImpact | null>(null)
  const [impactLoading, setImpactLoading] = useState(false)
  const [impactError, setImpactError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const openDelete = async (row: AssessmentQuizListItem) => {
    setDeleteCode(row.quiz_code)
    setDeleteTitle(row.title)
    setImpact(null)
    setImpactError(null)
    setImpactLoading(true)
    try {
      setImpact(await assessmentApi.deleteImpact(row.quiz_code))
    } catch (err) {
      setImpactError(facultyApiMessage(err, 'Could not load delete impact.'))
    } finally {
      setImpactLoading(false)
    }
  }

  const handleArchive = async (quizCode: string) => {
    try {
      await assessmentApi.archiveQuiz(quizCode)
      toast.success('Quiz archived.')
      setDeleteCode(null)
      onRefresh()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Archive failed.'))
    }
  }

  const handleRestore = async (quizCode: string) => {
    try {
      await assessmentApi.restoreQuiz(quizCode)
      toast.success('Quiz restored to draft.')
      onRefresh()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Restore failed.'))
    }
  }

  const handleDuplicate = async (quizCode: string) => {
    const next = window.prompt('New quiz code for the copy', `${quizCode}-copy`)
    if (!next?.trim()) return
    try {
      const created = await assessmentApi.duplicateQuiz(quizCode, next.trim())
      toast.success(`Duplicated as ${created.quiz_code}`)
      onRefresh()
      onSelect(created.quiz_code)
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Duplicate failed.'))
    }
  }

  const handleHardDelete = async () => {
    if (!deleteCode) return
    setDeleting(true)
    try {
      await assessmentApi.deleteQuiz(deleteCode)
      toast.success('Quiz deleted.')
      setDeleteCode(null)
      onRefresh()
    } catch (err) {
      const message = facultyApiMessage(err, 'Delete failed.')
      if (err instanceof AssessmentApiError && err.status === 409) {
        toast.error('Delete blocked. Archive instead.')
      } else {
        toast.error(message)
      }
    } finally {
      setDeleting(false)
    }
  }

  const handleCreate = async () => {
    setCreating(true)
    setCreateError(null)
    try {
      const created = await assessmentApi.createQuiz({
        quiz_code: form.quiz_code.trim(),
        title: form.title.trim(),
        description: form.description.trim(),
        difficulty: form.difficulty.trim() || 'beginner',
        subject: form.subject.trim() || null,
        topic: form.topic.trim() || null,
        duration_minutes: Number(form.duration_minutes) || 15,
        status: 'draft',
      })
      toast.success('Draft quiz created.')
      setShowCreate(false)
      setForm({
        quiz_code: '',
        title: '',
        description: '',
        difficulty: 'beginner',
        subject: '',
        topic: '',
        duration_minutes: '15',
      })
      onRefresh()
      onSelect(created.quiz_code)
    } catch (err) {
      setCreateError(facultyApiMessage(err, 'Could not create quiz.'))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-8')}>
        <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between gap-2')}>
          <span>Quiz library</span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              onClick={() => setShowCreate((v) => !v)}
            >
              {showCreate ? 'Hide form' : 'New quiz'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              onClick={onRefresh}
              disabled={isLoading}
            >
              <ArrowClockwise size={12} className={cn('mr-1', isLoading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>
        <div className={adminPaneScrollBodyClass}>
          {unavailable ? (
            <div
              role="alert"
              className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-xs text-amber-950"
            >
              Assessments API is unavailable. Start the backend with faculty assessment routes enabled,
              then refresh.
            </div>
          ) : null}

          {error && !unavailable ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800"
            >
              {error}
            </div>
          ) : null}

          {!error && !unavailable && isLoading && rows.length === 0 ? (
            <p className="px-1 py-8 text-center text-xs text-muted-foreground">Loading assessments…</p>
          ) : null}

          {!error && !unavailable && !isLoading && rows.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-8 text-center text-[11px] text-muted-foreground">
              No quizzes yet. Create a draft or use the Upload tab (preview before commit).
            </div>
          ) : null}

          {rows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-500">
                    <th className="px-2 py-1.5 font-semibold">Title</th>
                    <th className="px-2 py-1.5 font-semibold">Subject / topic</th>
                    <th className="px-2 py-1.5 font-semibold">Status</th>
                    <th className="px-2 py-1.5 font-semibold tabular-nums">Questions</th>
                    <th className="px-2 py-1.5 font-semibold tabular-nums">Assigned</th>
                    <th className="px-2 py-1.5 font-semibold">Updated</th>
                    <th className="px-2 py-1.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const selected = row.quiz_code === selectedQuizCode
                    return (
                      <tr
                        key={row.quiz_code}
                        className={cn(
                          'border-b border-slate-100 last:border-0',
                          selected && 'bg-primary/5',
                        )}
                      >
                        <td className="px-2 py-2 align-top">
                          <button
                            type="button"
                            className="text-left"
                            onClick={() => onSelect(row.quiz_code)}
                          >
                            <p className="max-w-[280px] whitespace-pre-wrap break-words font-semibold text-[#111827]">
                              {row.title}
                            </p>
                            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                              {row.quiz_code}
                            </p>
                          </button>
                        </td>
                        <td className="max-w-[180px] px-2 py-2 align-top text-muted-foreground">
                          <p className="line-clamp-2 break-words">
                            {[row.subject, row.topic].filter(Boolean).join(' · ') || '—'}
                          </p>
                          <p className="mt-0.5 capitalize">{row.difficulty}</p>
                        </td>
                        <td className="px-2 py-2 align-top">
                          <StatusBadge
                            text={quizStatusLabel(row.status)}
                            variant={quizStatusVariant(row.status)}
                          />
                        </td>
                        <td className="px-2 py-2 align-top tabular-nums">{row.question_count}</td>
                        <td className="px-2 py-2 align-top tabular-nums">{row.assignment_count}</td>
                        <td className="px-2 py-2 align-top text-muted-foreground">
                          {formatDateTimeISTShort(row.updated_at)}
                        </td>
                        <td className="px-2 py-2 align-top">
                          <div className="flex max-w-[280px] flex-wrap gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              onClick={() => onOpenQuestions(row.quiz_code)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              title="Duplicate"
                              onClick={() => void handleDuplicate(row.quiz_code)}
                            >
                              <Copy size={12} className="mr-1" />
                              Duplicate
                            </Button>
                            {row.status === 'archived' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[10px]"
                                title="Restore"
                                onClick={() => void handleRestore(row.quiz_code)}
                              >
                                Restore
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2 text-[10px]"
                                title="Archive"
                                onClick={() => void handleArchive(row.quiz_code)}
                              >
                                <Archive size={12} className="mr-1" />
                                Archive
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px] text-red-700"
                              title="Delete impact"
                              onClick={() => void openDelete(row)}
                            >
                              <Trash size={12} className="mr-1" />
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-4')}>
        <div className={adminPaneHeaderClass}>{showCreate ? 'New draft quiz' : 'Selection'}</div>
        <div className={adminPaneScrollBodyClass}>
          {showCreate ? (
            <div className="space-y-2.5">
              <div>
                <Label htmlFor="quiz-code">Quiz code</Label>
                <Input
                  id="quiz-code"
                  className="mt-1 h-8 text-xs"
                  value={form.quiz_code}
                  onChange={(e) => setForm((f) => ({ ...f, quiz_code: e.target.value }))}
                  placeholder="html-basics"
                />
              </div>
              <div>
                <Label htmlFor="quiz-title">Title</Label>
                <Input
                  id="quiz-title"
                  className="mt-1 h-8 text-xs"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div>
                <Label htmlFor="quiz-desc">Description</Label>
                <textarea
                  id="quiz-desc"
                  className="mt-1 min-h-[72px] w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="quiz-subject">Subject</Label>
                  <Input
                    id="quiz-subject"
                    className="mt-1 h-8 text-xs"
                    value={form.subject}
                    onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="quiz-topic">Topic</Label>
                  <Input
                    id="quiz-topic"
                    className="mt-1 h-8 text-xs"
                    value={form.topic}
                    onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="quiz-diff">Difficulty</Label>
                  <Input
                    id="quiz-diff"
                    className="mt-1 h-8 text-xs"
                    value={form.difficulty}
                    onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="quiz-mins">Minutes</Label>
                  <Input
                    id="quiz-mins"
                    type="number"
                    min={1}
                    className="mt-1 h-8 text-xs"
                    value={form.duration_minutes}
                    onChange={(e) => setForm((f) => ({ ...f, duration_minutes: e.target.value }))}
                  />
                </div>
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
                disabled={creating || !form.quiz_code.trim() || !form.title.trim() || !form.description.trim()}
                onClick={() => void handleCreate()}
              >
                {creating ? 'Creating…' : 'Create draft'}
              </Button>
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Select a quiz to open Questions or Assignments. Hard delete checks attempts, assignments,
              and question counts first — archive is preferred when students have already used the quiz.
            </p>
          )}
        </div>
      </div>

      <DeleteImpactDialog
        open={Boolean(deleteCode)}
        quizTitle={deleteTitle}
        impact={impact}
        isLoading={impactLoading}
        isDeleting={deleting}
        error={impactError}
        onClose={() => setDeleteCode(null)}
        onArchive={() => {
          if (deleteCode) void handleArchive(deleteCode)
        }}
        onHardDelete={() => void handleHardDelete()}
      />
    </div>
  )
}
