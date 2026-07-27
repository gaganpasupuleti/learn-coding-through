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

import { ImportHistoryPanel } from './ImportHistoryPanel'
import {
  canCommitFacultyImport,
  downloadBlob,
  downloadRowErrorsCsv,
  facultyApiMessage,
  facultyRosterApi,
  previewHasBlockingRejects,
  type FacultyImportCommit,
  type FacultyImportPreview,
} from './facultyRosterApi'

type BatchCatalogImportPanelProps = {
  onCommitted?: () => void
}

export function BatchCatalogImportPanel({ onCommitted }: BatchCatalogImportPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<FacultyImportPreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [previewedSinceFileChange, setPreviewedSinceFileChange] = useState(false)
  const [commitLoading, setCommitLoading] = useState(false)
  const [commitError, setCommitError] = useState<string | null>(null)
  const [commitResult, setCommitResult] = useState<FacultyImportCommit | null>(null)
  const [busyDownload, setBusyDownload] = useState<'template' | 'export' | null>(null)
  const [historyKey, setHistoryKey] = useState(0)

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
    setBusyDownload('template')
    try {
      const blob = await facultyRosterApi.downloadBatchTemplate()
      downloadBlob(blob, 'batch_catalog_template.csv')
      toast.success('Batch template downloaded.')
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Could not download template.'))
    } finally {
      setBusyDownload(null)
    }
  }

  const handleExport = async () => {
    setBusyDownload('export')
    try {
      const blob = await facultyRosterApi.exportBatches()
      downloadBlob(blob, 'batch_catalog_export.csv')
      toast.success('Batch catalog exported.')
    } catch (err) {
      toast.error(facultyApiMessage(err, 'Could not export batches.'))
    } finally {
      setBusyDownload(null)
    }
  }

  const handlePreview = async () => {
    if (!file) {
      setPreviewError('Choose a CSV first.')
      return
    }
    setPreviewLoading(true)
    setPreviewError(null)
    setCommitError(null)
    setCommitResult(null)
    try {
      const next = await facultyRosterApi.previewBatchImport(file)
      setPreview(next)
      setPreviewedSinceFileChange(true)
      if (previewHasBlockingRejects(next)) {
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
    if (!file || !canCommitFacultyImport(preview, previewedSinceFileChange) || !preview) {
      setCommitError('Preview this file successfully before committing.')
      return
    }
    setCommitLoading(true)
    setCommitError(null)
    try {
      const result = await facultyRosterApi.commitBatchImport(file, preview.preview_token)
      setCommitResult(result)
      setPreviewedSinceFileChange(false)
      setHistoryKey((value) => value + 1)
      toast.success(`Batch import committed (job #${result.import_job_id}).`)
      onCommitted?.()
    } catch (err) {
      setCommitError(facultyApiMessage(err, 'Commit failed.'))
    } finally {
      setCommitLoading(false)
    }
  }

  const commitEnabled = canCommitFacultyImport(preview, previewedSinceFileChange)
  const resultErrors = commitResult?.errors?.length ? commitResult.errors : preview?.errors ?? []

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12" data-testid="batch-catalog-import">
      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-5')}>
        <div className={adminPaneHeaderClass}>Batch catalog import</div>
        <div className={adminPaneScrollBodyClass}>
          <p className="rounded-md border border-sky-200/80 bg-sky-50/80 px-2.5 py-2 text-[11px] text-sky-950">
            <span className="font-semibold">Template → export → upload → preview → commit.</span> Faculty
            keys use <span className="font-mono">batch_code</span>. Nothing is written until commit.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyDownload !== null}
              onClick={() => void handleDownloadTemplate()}
            >
              <DownloadSimple size={16} className="mr-1.5" />
              {busyDownload === 'template' ? 'Downloading…' : 'Download template'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busyDownload !== null}
              onClick={() => void handleExport()}
            >
              <DownloadSimple size={16} className="mr-1.5" />
              {busyDownload === 'export' ? 'Exporting…' : 'Export'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <UploadSimple size={16} className="mr-1.5" />
              Choose file
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,text/csv"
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
            <Button type="button" size="sm" disabled={!file || previewLoading} onClick={() => void handlePreview()}>
              {previewLoading ? 'Previewing…' : 'Preview'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={!commitEnabled || commitLoading}
              title={!commitEnabled ? 'Preview this file successfully before commit.' : undefined}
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
              data-testid="batch-import-result"
            >
              <p className="font-semibold">Import result · job #{commitResult.import_job_id}</p>
              <p className="mt-1 tabular-nums">
                Inserted {commitResult.inserted} · Updated {commitResult.updated} · Archived{' '}
                {commitResult.archived} · Deleted {commitResult.deleted} · Skipped {commitResult.skipped} ·
                Rejected {commitResult.rejected}
              </p>
              {resultErrors.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-2 h-7 text-[11px]"
                  onClick={() => downloadRowErrorsCsv(resultErrors, 'batch_import_row_errors.csv')}
                >
                  Download row errors
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-4')}>
        <div className={adminPaneHeaderClass}>Preview results</div>
        <div className={adminPaneScrollBodyClass}>
          {!preview ? (
            <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-10 text-center text-[11px] text-muted-foreground">
              Preview a catalog file to see inserts, updates, archives, and rejects before anything is saved.
            </div>
          ) : (
            <div className="space-y-3">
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

              {preview.errors.length > 0 ? (
                <div className="space-y-2">
                  <ul className="space-y-1 rounded-md border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900">
                    {preview.errors.slice(0, 12).map((err, index) => (
                      <li key={`${err.row}-${index}`} className="break-words">
                        Row {err.row}: {err.detail}
                      </li>
                    ))}
                  </ul>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => downloadRowErrorsCsv(preview.errors, 'batch_preview_row_errors.csv')}
                  >
                    Download row errors
                  </Button>
                </div>
              ) : null}

              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-500">
                      <th className="px-2 py-1.5 font-semibold">Row</th>
                      <th className="px-2 py-1.5 font-semibold">Action</th>
                      <th className="px-2 py-1.5 font-semibold">Status</th>
                      <th className="px-2 py-1.5 font-semibold">batch_code</th>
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

      <ImportHistoryPanel kinds={['batch_catalog']} refreshKey={historyKey} className="lg:col-span-3" />
    </div>
  )
}
