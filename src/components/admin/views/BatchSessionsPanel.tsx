import { useCallback, useEffect, useMemo, useState } from 'react'
import { Pencil, Plus, Trash } from '@phosphor-icons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  createBatchSession,
  deleteBatchSession,
  listBatchSessions,
  updateBatchSession,
  type AdminClassSession,
} from '@/lib/api'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from './dashboardPolish'

type FormMode = 'create' | 'edit'

interface SessionFormState {
  title: string
  topic: string
  session_date: string
  start_time: string
  end_time: string
  meeting_url: string
  status: string
}

const emptyForm = (): SessionFormState => ({
  title: '',
  topic: '',
  session_date: new Date().toISOString().slice(0, 10),
  start_time: '10:00',
  end_time: '11:00',
  meeting_url: '',
  status: 'scheduled',
})

function timeToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function overlaps(
  aDate: string,
  aStart: string,
  aEnd: string,
  b: AdminClassSession,
  ignoreId?: number,
): boolean {
  if (ignoreId != null && b.id === ignoreId) return false
  if (b.status === 'cancelled') return false
  if (b.session_date !== aDate) return false
  const as = timeToMinutes(aStart)
  const ae = timeToMinutes(aEnd)
  const bs = timeToMinutes(b.start_time)
  const be = timeToMinutes(b.end_time)
  return as < be && bs < ae
}

function formatTimeLabel(t: string): string {
  const [hRaw, m] = t.slice(0, 5).split(':')
  const h = Number(hRaw)
  if (Number.isNaN(h)) return t.slice(0, 5)
  const ampm = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${m ?? '00'} ${ampm} IST`
}

interface BatchSessionsPanelProps {
  token: string
  batchId: number | null
  batchName?: string
  isBusy?: boolean
}

export function BatchSessionsPanel({ token, batchId, batchName, isBusy }: BatchSessionsPanelProps) {
  const [sessions, setSessions] = useState<AdminClassSession[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [formMode, setFormMode] = useState<FormMode>('create')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<SessionFormState>(emptyForm)

  const load = useCallback(async () => {
    if (!batchId || !token.trim()) {
      setSessions([])
      return
    }
    setLoading(true)
    try {
      const rows = await listBatchSessions(token, batchId)
      setSessions(rows)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load sessions')
      setSessions([])
    } finally {
      setLoading(false)
    }
  }, [batchId, token])

  useEffect(() => {
    void load()
    setFormMode('create')
    setEditingId(null)
    setForm(emptyForm())
  }, [load])

  const conflict = useMemo(() => {
    if (!form.session_date || !form.start_time || !form.end_time) return false
    return sessions.some((s) =>
      overlaps(form.session_date, form.start_time, form.end_time, s, editingId ?? undefined),
    )
  }, [form, sessions, editingId])

  const resetCreate = () => {
    setFormMode('create')
    setEditingId(null)
    setForm(emptyForm())
  }

  const startEdit = (session: AdminClassSession) => {
    setFormMode('edit')
    setEditingId(session.id)
    setForm({
      title: session.title,
      topic: session.topic ?? '',
      session_date: session.session_date,
      start_time: session.start_time.slice(0, 5),
      end_time: session.end_time.slice(0, 5),
      meeting_url: session.meeting_url ?? '',
      status: session.status,
    })
  }

  const handleSave = async () => {
    if (!batchId) {
      toast.error('Select a batch first')
      return
    }
    if (!form.title.trim()) {
      toast.error('Title is required')
      return
    }
    if (timeToMinutes(form.end_time) <= timeToMinutes(form.start_time)) {
      toast.error('End time must be after start time')
      return
    }
    if (conflict) {
      toast.warning('Overlaps another session in this batch — saving anyway')
    }

    const payload = {
      title: form.title.trim(),
      topic: form.topic.trim() || null,
      session_date: form.session_date,
      start_time: form.start_time.length === 5 ? `${form.start_time}:00` : form.start_time,
      end_time: form.end_time.length === 5 ? `${form.end_time}:00` : form.end_time,
      meeting_url: form.meeting_url.trim() || null,
    }

    setSaving(true)
    try {
      if (formMode === 'create') {
        await createBatchSession(token, batchId, payload)
        toast.success('Session scheduled')
      } else if (editingId != null) {
        await updateBatchSession(token, editingId, { ...payload, status: form.status })
        toast.success('Session updated')
      }
      resetCreate()
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleCancelStatus = async (session: AdminClassSession) => {
    setSaving(true)
    try {
      await updateBatchSession(token, session.id, { status: 'cancelled' })
      toast.success('Session cancelled')
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Cancel failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (sessionId: number) => {
    if (!window.confirm('Delete this session permanently?')) return
    setSaving(true)
    try {
      await deleteBatchSession(token, sessionId)
      toast.success('Session deleted')
      if (editingId === sessionId) resetCreate()
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0')}>
      <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between gap-2')}>
        <span>Class scheduler</span>
        <span className="truncate text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
          {batchName ? batchName : 'No batch'} · IST
        </span>
      </div>
      <div className={cn(adminPaneScrollBodyClass, 'space-y-3')}>
        {!batchId && <p className="text-[11px] text-muted-foreground">Select a batch to schedule classes.</p>}

        {batchId && (
          <>
            <div className="space-y-2 rounded-md border p-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {formMode === 'create' ? 'New session' : 'Edit session'}
                </p>
                {formMode === 'edit' && (
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-[10px]" onClick={resetCreate}>
                    Cancel edit
                  </Button>
                )}
              </div>
              <Input
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Title"
                className="h-8 text-xs"
              />
              <Input
                value={form.topic}
                onChange={(e) => setForm((p) => ({ ...p, topic: e.target.value }))}
                placeholder="Topic (optional)"
                className="h-8 text-xs"
              />
              <Input
                type="date"
                value={form.session_date}
                onChange={(e) => setForm((p) => ({ ...p, session_date: e.target.value }))}
                className="h-8 text-xs"
              />
              <div className="flex gap-2">
                <Input
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))}
                  className="h-8 text-xs"
                  aria-label="Start time IST"
                />
                <Input
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))}
                  className="h-8 text-xs"
                  aria-label="End time IST"
                />
              </div>
              <Input
                value={form.meeting_url}
                onChange={(e) => setForm((p) => ({ ...p, meeting_url: e.target.value }))}
                placeholder="Meeting URL (Zoom / Meet / Teams)"
                className="h-8 text-xs"
              />
              {formMode === 'edit' && (
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="flex h-8 w-full rounded-md border border-input bg-transparent px-2 text-xs"
                >
                  <option value="scheduled">scheduled</option>
                  <option value="completed">completed</option>
                  <option value="cancelled">cancelled</option>
                </select>
              )}
              {conflict && (
                <p className="text-[10px] text-amber-700">Overlaps another session in this batch.</p>
              )}
              <Button
                type="button"
                size="sm"
                className="h-8 w-full text-xs"
                onClick={() => void handleSave()}
                disabled={saving || isBusy || loading}
              >
                <Plus size={14} className="mr-1" />
                {formMode === 'create' ? 'Schedule session' : 'Save session'}
              </Button>
            </div>

            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Sessions {loading ? '…' : `(${sessions.length})`}
              </p>
              {sessions.length === 0 && !loading && (
                <p className="text-[11px] text-muted-foreground">No sessions for this batch.</p>
              )}
              <ul className="space-y-2">
                {sessions.map((session) => (
                  <li key={session.id} className="rounded-md border p-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">{session.title}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {session.session_date} · {formatTimeLabel(session.start_time)} –{' '}
                          {formatTimeLabel(session.end_time)}
                        </p>
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {session.status}
                          {session.meeting_url ? ' · link set' : ' · no link'}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2"
                          onClick={() => startEdit(session)}
                          disabled={saving}
                        >
                          <Pencil size={12} />
                        </Button>
                        {session.status !== 'cancelled' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[10px]"
                            onClick={() => void handleCancelStatus(session)}
                            disabled={saving}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-red-500 hover:text-red-700"
                          onClick={() => void handleDelete(session.id)}
                          disabled={saving}
                        >
                          <Trash size={12} />
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
