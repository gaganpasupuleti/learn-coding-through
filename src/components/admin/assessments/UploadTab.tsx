import { useRef, useState, type ChangeEvent } from 'react'
import { DownloadSimple, UploadSimple } from '@phosphor-icons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import {
  assessmentApi,
  type AssessmentUploadCommit,
  type AssessmentUploadPreview,
} from './assessmentApi'
import {
  facultyApiMessage,
  previewHasBlockingErrors,
  uploadCommitEnabled,
  uploadKindLabel,
} from './assessmentsModel'

type UploadTabProps = {
  onCommitted?: () => void
}

export function UploadTab({ onCommitted }: UploadTabProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<AssessmentUploadPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewedSinceFileChange, setPreviewedSinceFileChange] = useState(false)
  const [commitLoading, setCommitLoading] = useState(false)
  const [commitError, setCommitError] = useState<string | null>(null)
  const [commitResult, setCommitResult] = useState<AssessmentUploadCommit | null>(null)
  const [templateLoading, setTemplateLoading] = useState(false)

  const resetPreviewState = () => {
    setPreview(null)
    setPreviewError(null)
    setPreviewedSinceFileChange(false)
    setCommitError(null)
    setCommitResult(null)
  }

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null
    event.target.value = ''
    setFile(next)
    resetPreviewState()
  }

  const handleDownloadTemplate = async () => {
    setTemplateLoading(true)
    try {
      const blob = await assessmentApi.downloadTemplate()
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'codequest-faculty-upload-v1.xlsx'
      anchor.click()
      URL.revokeObjectURL(url)
      toast.success('Template downloaded.')
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Could not download template.'))
    } finally {
      setTemplateLoading(false)
    }
  }

  const handlePreview = async () => {
    if (!file) {
      setPreviewError('Choose a spreadsheet first.')
      return
    }
    setPreviewLoading(true)
    setPreviewError(null)
    setCommitError(null)
    setCommitResult(null)
    try {
      const next = await assessmentApi.previewUpload(file)
      setPreview(next)
      setPreviewedSinceFileChange(true)
      if (previewHasBlockingErrors(next)) {
        toast.warning('Preview found rows to fix before commit.')
      } else {
        toast.success('Preview ready. Review the forecast, then commit.')
      }
    } catch (err) {
      setPreview(null)
      setPreviewedSinceFileChange(false)
      setPreviewError(facultyApiMessage(err, 'Preview failed.'))
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleCommit = async () => {
    if (!uploadCommitEnabled(preview, previewedSinceFileChange) || !preview) {
      setCommitError('Preview this file successfully before committing. Commit cannot skip preview.')
      return
    }
    setCommitLoading(true)
    setCommitError(null)
    try {
      const result = await assessmentApi.commitUpload(preview.preview_token)
      setCommitResult(result)
      setPreviewedSinceFileChange(false)
      toast.success('Upload committed.')
      onCommitted?.()
    } catch (err) {
      setCommitError(facultyApiMessage(err, 'Commit failed.'))
    } finally {
      setCommitLoading(false)
    }
  }

  const commitEnabled = uploadCommitEnabled(preview, previewedSinceFileChange)

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-5')}>
        <div className={adminPaneHeaderClass}>Upload</div>
        <div className={adminPaneScrollBodyClass}>
          <p className="rounded-md border border-sky-200/80 bg-sky-50/80 px-2.5 py-2 text-[11px] text-sky-950">
            <span className="font-semibold">Template → preview → commit.</span> Nothing is written until
            you preview and then commit. Commit stays disabled until preview succeeds.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={templateLoading}
              onClick={() => void handleDownloadTemplate()}
            >
              <DownloadSimple size={16} className="mr-1.5" />
              {templateLoading ? 'Downloading…' : 'Download template'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
            >
              <UploadSimple size={16} className="mr-1.5" />
              Choose file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFile}
            />
          </div>

          <p className="mt-3 break-all text-[11px] text-muted-foreground">
            {file ? (
              <>
                Selected: <span className="font-medium text-foreground">{file.name}</span>
              </>
            ) : (
              'No file selected yet.'
            )}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!file || previewLoading}
              onClick={() => void handlePreview()}
            >
              {previewLoading ? 'Previewing…' : 'Preview'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={!commitEnabled || commitLoading}
              title={
                !commitEnabled
                  ? 'Preview this file successfully before commit. Commit cannot skip preview.'
                  : undefined
              }
              onClick={() => void handleCommit()}
            >
              {commitLoading ? 'Committing…' : 'Commit'}
            </Button>
          </div>

          {previewError ? (
            <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
              {previewError}
            </p>
          ) : null}

          {commitError ? (
            <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
              {commitError}
            </p>
          ) : null}

          {commitResult ? (
            <div
              role="status"
              className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-xs text-emerald-900"
            >
              <p className="font-semibold">Commit successful</p>
              <p className="mt-1 tabular-nums">
                Inserted {commitResult.inserted} · Updated {commitResult.updated} · Skipped{' '}
                {commitResult.skipped} · Rejected {commitResult.rejected} · Archived{' '}
                {commitResult.archived} · Deleted {commitResult.deleted}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-7')}>
        <div className={adminPaneHeaderClass}>Preview results</div>
        <div className={adminPaneScrollBodyClass}>
          {!preview ? (
            <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-10 text-center text-[11px] text-muted-foreground">
              Preview a spreadsheet to see inserts, updates, and rejected rows before anything is saved.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="rounded-md bg-muted px-2 py-0.5 font-semibold text-foreground">
                  {uploadKindLabel(preview.kind)}
                </span>
                <span className="text-muted-foreground">Checksum {preview.checksum}</span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {(
                  [
                    ['Insert', preview.forecast.insert],
                    ['Update', preview.forecast.update],
                    ['Archive', preview.forecast.archive],
                    ['Delete', preview.forecast.delete],
                    ['Skip', preview.forecast.skip],
                    ['Reject', preview.forecast.reject],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="rounded-md border border-border/70 px-2 py-2 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {label}
                    </p>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">{value}</p>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-muted-foreground">
                Touches quizzes {preview.impact.quizzes_touched}, questions{' '}
                {preview.impact.questions_touched}, assignments {preview.impact.assignments_touched}.
              </p>

              {previewHasBlockingErrors(preview) ? (
                <p
                  role="alert"
                  className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950"
                >
                  Fix rejected rows and preview again before commit is enabled.
                </p>
              ) : null}

              {preview.errors.length > 0 ? (
                <ul className="space-y-1 rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900">
                  {preview.errors.slice(0, 12).map((err, index) => (
                    <li key={`${err.row ?? 'x'}-${index}`} className="break-words">
                      {err.row != null ? `Row ${err.row}: ` : ''}
                      {typeof err.detail === 'string' ? err.detail : 'Validation error'}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-500">
                      <th className="px-2 py-1.5 font-semibold">Row</th>
                      <th className="px-2 py-1.5 font-semibold">Action</th>
                      <th className="px-2 py-1.5 font-semibold">Status</th>
                      <th className="px-2 py-1.5 font-semibold">Key</th>
                      <th className="px-2 py-1.5 font-semibold">Message</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.slice(0, 40).map((row) => (
                      <tr key={`${row.row_number}-${row.entity_key}`} className="border-b border-slate-100">
                        <td className="px-2 py-1.5 tabular-nums">{row.row_number}</td>
                        <td className="px-2 py-1.5">{row.action}</td>
                        <td className="px-2 py-1.5 capitalize">{row.status}</td>
                        <td className="max-w-[160px] break-all px-2 py-1.5 font-mono text-[10px]">
                          {row.entity_key || '—'}
                        </td>
                        <td className="max-w-[220px] break-words px-2 py-1.5 text-muted-foreground">
                          {row.message || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
