import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, Mail, ShieldAlert } from 'lucide-react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { fetchAdminStudents, type AdminStudent } from '@/lib/api'
import {
  getJobSpyAdminKey,
  jobspyApi,
  setJobSpyAdminKey,
  type EmailDigestBody,
  type EmailPreviewResponse,
  type SendDigestResponse,
} from '@/lib/jobspy-api'
import { cn } from '@/lib/utils'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import {
  adminCountClass,
  adminPageSubtitleClass,
  adminPageTitleClass,
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
  adminPreviewPanelClass,
  adminSectionRootClass,
  adminSuccessPanelClass,
  adminToolbarClass,
} from '../views/dashboardPolish'
import {
  EMAIL_MAX_JOBS_OPTIONS,
  LIVE_SEND_CONFIRM_WORD,
  MAILING_COPY,
  canAttemptLiveSend,
  liveSendBlockReason,
  liveSendConfirmPrompt,
  shouldPromptForMailKey,
} from './mailingModel'

function isActiveStudent(student: AdminStudent): boolean {
  return student.is_active && student.role === 'student'
}

export function MailingView() {
  const { token } = useAdminWorkspaceContext()

  const [students, setStudents] = useState<AdminStudent[]>([])
  const [studentsLoading, setStudentsLoading] = useState(true)
  const [studentSearch, setStudentSearch] = useState('')
  const [selectedEmails, setSelectedEmails] = useState<Set<string>>(new Set())

  const [adminKeyInput, setAdminKeyInput] = useState(() => getJobSpyAdminKey())
  const [showKeyPanel, setShowKeyPanel] = useState(false)
  const [editingKey, setEditingKey] = useState(false)

  const [emailSearchTerm, setEmailSearchTerm] = useState('python developer')
  const [emailSubject, setEmailSubject] = useState('')
  const [emailIntro, setEmailIntro] = useState('')
  const [emailMaxJobs, setEmailMaxJobs] = useState<number>(20)
  const [testEmail, setTestEmail] = useState('')
  const [emailPreview, setEmailPreview] = useState<EmailPreviewResponse | null>(null)
  const [emailResult, setEmailResult] = useState<SendDigestResponse | null>(null)
  const [emailLoading, setEmailLoading] = useState<string | null>(null)
  const [liveConfirmText, setLiveConfirmText] = useState('')

  const loadStudents = useCallback(async () => {
    const authToken = token.trim()
    if (!authToken) {
      setStudentsLoading(false)
      return
    }
    setStudentsLoading(true)
    try {
      const rows = await fetchAdminStudents(authToken, undefined, { isActive: true })
      const activeStudents = rows.filter(isActiveStudent)
      setStudents(activeStudents)
      setSelectedEmails(new Set(activeStudents.map((s) => s.email)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load students')
    } finally {
      setStudentsLoading(false)
    }
  }, [token])

  useEffect(() => {
    void loadStudents()
  }, [loadStudents])

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase()
    if (!q) return students
    return students.filter(
      (s) => s.full_name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
    )
  }, [studentSearch, students])

  const selectedCount = selectedEmails.size

  const toggleStudent = (email: string) => {
    setSelectedEmails((prev) => {
      const next = new Set(prev)
      if (next.has(email)) next.delete(email)
      else next.add(email)
      return next
    })
  }

  const selectAllVisible = () => {
    setSelectedEmails((prev) => {
      const next = new Set(prev)
      for (const student of filteredStudents) next.add(student.email)
      return next
    })
  }

  const clearVisible = () => {
    setSelectedEmails((prev) => {
      const next = new Set(prev)
      for (const student of filteredStudents) next.delete(student.email)
      return next
    })
  }

  const saveAdminKey = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = adminKeyInput.trim()
    if (!trimmed) {
      toast.error('Enter mail API key')
      return
    }
    setJobSpyAdminKey(trimmed)
    setEditingKey(false)
    setShowKeyPanel(false)
    toast.success('Mail API key saved')
  }

  const buildEmailBody = (): EmailDigestBody => ({
    jobIds: [],
    searchTerm: emailSearchTerm.trim() || 'python developer',
    location: 'India',
    subjectOverride: emailSubject.trim() || undefined,
    introMessage: emailIntro.trim() || undefined,
    maxJobs: emailMaxJobs,
  })

  const selectedRecipientEmails = useMemo(() => Array.from(selectedEmails), [selectedEmails])

  const requireMailKey = (): string | null => {
    const key = getJobSpyAdminKey()
    if (shouldPromptForMailKey(Boolean(key), true)) {
      setShowKeyPanel(true)
      setEditingKey(true)
      toast.error('Open Advanced and save a mail API key to preview or send.')
      return null
    }
    return key
  }

  const runEmailPreview = async () => {
    const key = requireMailKey()
    if (!key) return
    setEmailLoading('preview')
    setEmailResult(null)
    try {
      const res = await jobspyApi.emailPreview(buildEmailBody(), key)
      setEmailPreview(res)
      setLiveConfirmText('')
      toast.success(`Preview ready — ${res.jobCount} job(s)`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Preview failed')
    } finally {
      setEmailLoading(null)
    }
  }

  const runTestSend = async () => {
    const key = requireMailKey()
    if (!key) return
    setEmailLoading('test')
    setEmailResult(null)
    try {
      const res = await jobspyApi.sendDigest(
        { ...buildEmailBody(), mode: 'test', testEmail: testEmail.trim() || undefined },
        key,
      )
      setEmailResult(res)
      toast.success(res.message)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Test send failed')
    } finally {
      setEmailLoading(null)
    }
  }

  const runDryRun = async () => {
    const key = requireMailKey()
    if (!key) return
    if (selectedCount === 0) {
      toast.error('Select at least one student')
      return
    }
    setEmailLoading('dry_run')
    setEmailResult(null)
    try {
      const res = await jobspyApi.sendDigest(
        { ...buildEmailBody(), mode: 'dry_run', recipientEmails: selectedRecipientEmails },
        key,
      )
      setEmailResult(res)
      toast.success(`Dry run — ${res.recipientCount ?? 0} recipient(s), ${res.sentCount} sent`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Dry run failed')
    } finally {
      setEmailLoading(null)
    }
  }

  const liveGate = {
    selectedCount,
    hasPreview: Boolean(emailPreview),
    confirmText: liveConfirmText,
  }
  const liveSendReady = canAttemptLiveSend(liveGate)
  const liveSendBlocked = liveSendBlockReason(liveGate)

  const runLiveSend = async () => {
    const key = requireMailKey()
    if (!key) return
    if (!liveSendReady) {
      toast.error(liveSendBlocked ?? 'Live send is gated.')
      return
    }
    if (!window.confirm(liveSendConfirmPrompt(selectedCount))) return
    setEmailLoading('live')
    setEmailResult(null)
    try {
      const res = await jobspyApi.sendDigest(
        { ...buildEmailBody(), mode: 'live', recipientEmails: selectedRecipientEmails },
        key,
      )
      setEmailResult(res)
      setLiveConfirmText('')
      toast.success(res.message)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Live send failed')
    } finally {
      setEmailLoading(null)
    }
  }

  const hasStoredKey = Boolean(getJobSpyAdminKey())

  return (
    <div className={adminSectionRootClass}>
      <div className={adminToolbarClass}>
        <div className="min-w-0">
          <h2 className={adminPageTitleClass}>{MAILING_COPY.title}</h2>
          <p className={adminPageSubtitleClass}>{MAILING_COPY.description}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 text-xs"
          onClick={() => void loadStudents()}
          disabled={studentsLoading}
        >
          {studentsLoading ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
          Refresh roster
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden xl:grid-cols-5 xl:grid-rows-1">
        <Card className={cn(adminPaneCardClass, 'min-h-0 p-0 xl:col-span-3')}>
          <div className={adminPaneHeaderClass}>{MAILING_COPY.composeHeading}</div>
          <div className={cn(adminPaneScrollBodyClass, 'space-y-4')}>
            <section className="space-y-4 rounded-[8px] border border-[#E5E7EB] bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Mail className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-xs font-semibold text-[#111827]">Digest content</h3>
                <Badge variant="secondary" className="text-[10px]">
                  India · active jobs
                </Badge>
              </div>
              <div className="flex items-start gap-2 rounded-[8px] border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{MAILING_COPY.liveSendWarning}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="mailing-subject" className="text-xs">
                    Subject (optional override)
                  </Label>
                  <Input
                    id="mailing-subject"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Auto-generated if empty"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mailing-topic" className="text-xs">
                    Keyword / topic
                  </Label>
                  <Input
                    id="mailing-topic"
                    value={emailSearchTerm}
                    onChange={(e) => setEmailSearchTerm(e.target.value)}
                    placeholder="python developer"
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="mailing-intro" className="text-xs">
                    Intro message (plain text)
                  </Label>
                  <Textarea
                    id="mailing-intro"
                    value={emailIntro}
                    onChange={(e) => setEmailIntro(e.target.value)}
                    placeholder="Short note for students — no HTML"
                    rows={3}
                    className="resize-y text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mailing-max-jobs" className="text-xs">
                    Max jobs in digest
                  </Label>
                  <select
                    id="mailing-max-jobs"
                    className="flex h-8 w-full rounded-[8px] border border-[#E5E7EB] bg-white px-3 text-xs"
                    value={emailMaxJobs}
                    onChange={(e) => setEmailMaxJobs(Number(e.target.value))}
                  >
                    {EMAIL_MAX_JOBS_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n} roles
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="mailing-test-email" className="text-xs">
                    Test recipient
                  </Label>
                  <Input
                    id="mailing-test-email"
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="Your inbox for a test send"
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!!emailLoading}
                  onClick={() => void runEmailPreview()}
                >
                  {emailLoading === 'preview' ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Preview digest
                </Button>
                <Button type="button" size="sm" disabled={!!emailLoading} onClick={() => void runTestSend()}>
                  {emailLoading === 'test' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Send test email
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!!emailLoading || selectedCount === 0}
                  onClick={() => void runDryRun()}
                >
                  {emailLoading === 'dry_run' ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  Dry run ({selectedCount})
                </Button>
              </div>
              <div className="space-y-2 rounded-[8px] border border-red-200/80 bg-red-50/40 p-3">
                <Label htmlFor="mailing-live-confirm" className="text-xs text-[#111827]">
                  Live send confirmation — type {LIVE_SEND_CONFIRM_WORD}
                </Label>
                <Input
                  id="mailing-live-confirm"
                  value={liveConfirmText}
                  onChange={(e) => setLiveConfirmText(e.target.value)}
                  placeholder={LIVE_SEND_CONFIRM_WORD}
                  className="h-8 max-w-[12rem] text-xs uppercase"
                  autoComplete="off"
                  aria-describedby="mailing-live-gate-hint"
                />
                <p id="mailing-live-gate-hint" className="text-[10px] text-[#6B7280]">
                  {liveSendBlocked ?? MAILING_COPY.liveSendGateHint}
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="bg-[#2563EB] hover:bg-[#1D4ED8]"
                  disabled={!!emailLoading || !liveSendReady}
                  title={liveSendBlocked ?? undefined}
                  onClick={() => void runLiveSend()}
                >
                  {emailLoading === 'live' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Live send to selected ({selectedCount})
                </Button>
              </div>
            </section>

            {emailPreview && (
              <div className={cn(adminPreviewPanelClass, 'space-y-3 p-4 text-xs')}>
                <p>
                  <span className="font-medium text-[#4B5563]">Subject:</span> {emailPreview.subject}
                </p>
                <p className="text-[#6B7280]">Jobs in digest: {emailPreview.jobCount}</p>
                <details>
                  <summary className="cursor-pointer font-medium text-[#2563EB]">HTML preview</summary>
                  <div
                    className="mt-2 max-h-64 overflow-auto rounded-[8px] border border-[#E5E7EB] bg-white p-2"
                    dangerouslySetInnerHTML={{ __html: emailPreview.html }}
                  />
                </details>
              </div>
            )}

            {emailResult && (
              <div className={cn(adminSuccessPanelClass, 'space-y-1')}>
                <p>
                  <span className="font-medium">Mode:</span> {emailResult.mode}
                </p>
                <p>
                  <span className="font-medium">Message:</span> {emailResult.message}
                </p>
                {emailResult.jobCount != null && <p>Jobs: {emailResult.jobCount}</p>}
                {emailResult.recipientCount != null && <p>Recipients: {emailResult.recipientCount}</p>}
                <p>
                  Sent: {emailResult.sentCount} · Failed: {emailResult.failedCount}
                </p>
              </div>
            )}

            <details
              className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm"
              open={showKeyPanel}
              onToggle={(e) => setShowKeyPanel((e.target as HTMLDetailsElement).open)}
            >
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                {MAILING_COPY.advancedKeySummary}
                {hasStoredKey ? (
                  <span className="ml-2 font-normal text-emerald-700">· saved</span>
                ) : null}
              </summary>
              <div className="mt-3 space-y-2">
                <p className="text-[10px] text-muted-foreground">{MAILING_COPY.advancedKeyHint}</p>
                {hasStoredKey && !editingKey ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-emerald-700">{MAILING_COPY.keyConfigured}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setEditingKey(true)}
                    >
                      {MAILING_COPY.changeKey}
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={saveAdminKey} className="flex flex-col gap-3 sm:flex-row">
                    <div className="flex-1 space-y-1">
                      <Label htmlFor="mailing-admin-key" className="text-xs">
                        Mail API key
                      </Label>
                      <Input
                        id="mailing-admin-key"
                        type="password"
                        value={adminKeyInput}
                        onChange={(e) => setAdminKeyInput(e.target.value)}
                        placeholder={MAILING_COPY.keyPlaceholder}
                        className="h-8 text-xs"
                      />
                    </div>
                    <Button type="submit" size="sm" className="self-end bg-blue-600 hover:bg-blue-700">
                      {MAILING_COPY.saveKey}
                    </Button>
                  </form>
                )}
              </div>
            </details>
          </div>
        </Card>

        <Card className={cn(adminPaneCardClass, 'min-h-0 p-0 xl:col-span-2')}>
          <div className={adminPaneHeaderClass}>{MAILING_COPY.recipientsHeading}</div>
          <div className="flex shrink-0 flex-col gap-2 border-b border-slate-200/80 p-2 dark:border-border">
            <p className="text-[10px] text-muted-foreground">{MAILING_COPY.recipientsHint}</p>
            <Input
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Search name or email…"
              className="h-8 text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] text-muted-foreground">
                <span className={adminCountClass}>{students.length}</span> active ·{' '}
                <span className={adminCountClass}>{selectedCount}</span> selected
              </p>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[10px]"
                  onClick={selectAllVisible}
                >
                  All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-[10px]"
                  onClick={clearVisible}
                >
                  None
                </Button>
              </div>
            </div>
          </div>
          <div className={cn(adminPaneScrollBodyClass, 'space-y-1')}>
            {studentsLoading && (
              <div className="flex items-center justify-center py-8 text-xs text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading students…
              </div>
            )}
            {!studentsLoading && filteredStudents.length === 0 && (
              <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-6 text-center text-[11px] text-muted-foreground">
                No active students match your search.
              </div>
            )}
            {filteredStudents.map((student) => {
              const checked = selectedEmails.has(student.email)
              return (
                <label
                  key={student.id}
                  className={cn(
                    'flex cursor-pointer items-start gap-2 rounded-md border p-2 text-xs transition',
                    checked
                      ? 'border-indigo-300 bg-indigo-50/60'
                      : 'border-transparent hover:bg-muted/30',
                  )}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 rounded"
                    checked={checked}
                    onChange={() => toggleStudent(student.email)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{student.full_name}</span>
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {student.email}
                    </span>
                    {student.batch_name ? (
                      <span className="block text-[10px] text-muted-foreground">{student.batch_name}</span>
                    ) : null}
                  </span>
                </label>
              )
            })}
          </div>
        </Card>
      </div>
    </div>
  )
}
