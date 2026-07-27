import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'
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

import { assessmentApi, type AssessmentAssignment } from './assessmentApi'
import {
  assignmentStatusLabel,
  facultyApiMessage,
  filterAssignments,
} from './assessmentsModel'

type AssignmentsTabProps = {
  preferredQuizCode?: string | null
  workspaceSearch?: string
}

function statusVariant(status: string): 'default' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'published':
      return 'success'
    case 'draft':
      return 'warning'
    case 'closed':
    case 'archived':
      return 'danger'
    default:
      return 'default'
  }
}

export function AssignmentsTab({ preferredQuizCode, workspaceSearch = '' }: AssignmentsTabProps) {
  const [rows, setRows] = useState<AssessmentAssignment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [batchFilter, setBatchFilter] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [form, setForm] = useState({
    assignment_code: '',
    quiz_code: preferredQuizCode ?? '',
    batch_code: '',
    title: '',
    instructions: '',
  })

  useEffect(() => {
    if (preferredQuizCode) {
      setForm((f) => ({ ...f, quiz_code: preferredQuizCode }))
    }
  }, [preferredQuizCode])

  const load = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const listed = await assessmentApi.listAssignments(
        batchFilter.trim() ? { batch_code: batchFilter.trim() } : undefined,
      )
      setRows(listed)
    } catch (err) {
      setRows([])
      setError(facultyApiMessage(err, 'Could not load assignments.'))
    } finally {
      setIsLoading(false)
    }
  }, [batchFilter])

  useEffect(() => {
    void load()
  }, [load])

  const visible = useMemo(
    () => filterAssignments(rows, workspaceSearch),
    [rows, workspaceSearch],
  )

  const handleCreate = async () => {
    setCreating(true)
    setCreateError(null)
    try {
      await assessmentApi.createAssignment({
        assignment_code: form.assignment_code.trim(),
        quiz_code: form.quiz_code.trim(),
        batch_code: form.batch_code.trim(),
        title: form.title.trim(),
        instructions: form.instructions.trim() || null,
        status: 'draft',
      })
      toast.success('Assignment created as draft.')
      setShowCreate(false)
      setForm((f) => ({
        ...f,
        assignment_code: '',
        batch_code: '',
        title: '',
        instructions: '',
      }))
      await load()
    } catch (err) {
      setCreateError(facultyApiMessage(err, 'Could not create assignment.'))
    } finally {
      setCreating(false)
    }
  }

  const handlePublish = async (assignmentCode: string) => {
    try {
      await assessmentApi.publishAssignment(assignmentCode)
      toast.success('Assignment published.')
      await load()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Publish failed.'))
    }
  }

  const handleClose = async (assignmentCode: string) => {
    try {
      await assessmentApi.closeAssignment(assignmentCode)
      toast.success('Assignment closed.')
      await load()
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Close failed.'))
    }
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-8')}>
        <div className={cn(adminPaneHeaderClass, 'flex flex-wrap items-center justify-between gap-2')}>
          <span>Assignments</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              className="h-7 w-[160px] text-[11px]"
              placeholder="Filter batch code"
              value={batchFilter}
              onChange={(e) => setBatchFilter(e.target.value)}
              aria-label="Filter by batch code"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              onClick={() => setShowCreate((v) => !v)}
            >
              {showCreate ? 'Hide form' : 'Assign quiz'}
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
          <p className="mb-2 text-[11px] text-muted-foreground">
            Search and assign by <span className="font-medium text-foreground">batch code</span> (for
            example <span className="font-mono">cohort-a</span>). Numeric database ids are not used.
          </p>

          {error ? (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800"
            >
              {error}
            </div>
          ) : null}

          {isLoading && rows.length === 0 ? (
            <p className="px-1 py-8 text-center text-xs text-muted-foreground">Loading assignments…</p>
          ) : null}

          {!isLoading && !error && visible.length === 0 ? (
            <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-8 text-center text-[11px] text-muted-foreground">
              No assignments match. Create one with a quiz code and batch code, or clear filters.
            </div>
          ) : null}

          {visible.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-500">
                    <th className="px-2 py-1.5 font-semibold">Assignment</th>
                    <th className="px-2 py-1.5 font-semibold">Quiz</th>
                    <th className="px-2 py-1.5 font-semibold">Batch code</th>
                    <th className="px-2 py-1.5 font-semibold">Status</th>
                    <th className="px-2 py-1.5 font-semibold">Window</th>
                    <th className="px-2 py-1.5 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => (
                    <tr key={row.assignment_code} className="border-b border-slate-100 last:border-0">
                      <td className="px-2 py-2 align-top">
                        <p className="max-w-[200px] break-words font-semibold">{row.title}</p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {row.assignment_code}
                        </p>
                      </td>
                      <td className="px-2 py-2 align-top font-mono text-[11px]">{row.quiz_code}</td>
                      <td className="px-2 py-2 align-top font-mono text-[11px] font-semibold">
                        {row.batch_code}
                      </td>
                      <td className="px-2 py-2 align-top">
                        <StatusBadge
                          text={assignmentStatusLabel(row.status)}
                          variant={statusVariant(row.status)}
                        />
                      </td>
                      <td className="px-2 py-2 align-top text-[11px] text-muted-foreground">
                        <p>{formatDateTimeISTShort(row.available_from)}</p>
                        <p>to {formatDateTimeISTShort(row.due_at)}</p>
                      </td>
                      <td className="px-2 py-2 align-top">
                        <div className="flex flex-wrap gap-1">
                          {row.status === 'draft' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              onClick={() => void handlePublish(row.assignment_code)}
                            >
                              Publish
                            </Button>
                          ) : null}
                          {row.status === 'published' ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px]"
                              onClick={() => void handleClose(row.assignment_code)}
                            >
                              Close
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-4')}>
        <div className={adminPaneHeaderClass}>{showCreate ? 'Assign to batch' : 'Tips'}</div>
        <div className={adminPaneScrollBodyClass}>
          {showCreate ? (
            <div className="space-y-2.5">
              <div>
                <Label htmlFor="asg-code">Assignment code</Label>
                <Input
                  id="asg-code"
                  className="mt-1 h-8 text-xs"
                  value={form.assignment_code}
                  onChange={(e) => setForm((f) => ({ ...f, assignment_code: e.target.value }))}
                  placeholder="html-cohort-a-1"
                />
              </div>
              <div>
                <Label htmlFor="asg-quiz">Quiz code</Label>
                <Input
                  id="asg-quiz"
                  className="mt-1 h-8 text-xs"
                  value={form.quiz_code}
                  onChange={(e) => setForm((f) => ({ ...f, quiz_code: e.target.value }))}
                  placeholder="html-basics"
                />
              </div>
              <div>
                <Label htmlFor="asg-batch">Batch code</Label>
                <Input
                  id="asg-batch"
                  className="mt-1 h-8 text-xs"
                  value={form.batch_code}
                  onChange={(e) => setForm((f) => ({ ...f, batch_code: e.target.value }))}
                  placeholder="cohort-a"
                />
              </div>
              <div>
                <Label htmlFor="asg-title">Title</Label>
                <Input
                  id="asg-title"
                  className="mt-1 h-8 text-xs"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div>
                <Label htmlFor="asg-notes">Instructions</Label>
                <textarea
                  id="asg-notes"
                  className="mt-1 min-h-[64px] w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs"
                  value={form.instructions}
                  onChange={(e) => setForm((f) => ({ ...f, instructions: e.target.value }))}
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
                  !form.assignment_code.trim() ||
                  !form.quiz_code.trim() ||
                  !form.batch_code.trim() ||
                  !form.title.trim()
                }
                onClick={() => void handleCreate()}
              >
                {creating ? 'Saving…' : 'Create draft assignment'}
              </Button>
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Publish only when the quiz has active questions. Use batch codes from Batches — never paste
              numeric ids into this form.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
