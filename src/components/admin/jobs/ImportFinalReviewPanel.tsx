import { AlertTriangle, Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type {
  JobEnrichmentImportCommitResponse,
  JobEnrichmentImportPreviewResponse,
} from '@/lib/jobspy-api'

export const IMPORT_COMMIT_CONFIRM_TEXT = 'CONFIRM IMPORT'

function StatCard({ label, value, accent }: { label: string; value: string | number; accent?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${accent ?? 'text-slate-900'}`}>{value}</p>
    </div>
  )
}

export type ImportFinalReviewPanelProps = {
  preview: JobEnrichmentImportPreviewResponse
  confirmText: string
  onConfirmTextChange: (value: string) => void
  commitAllowed: boolean
  commitEnabled: boolean
  commitLoading: boolean
  previewedSinceCommit: boolean
  onCommit: () => void
  commitResult: JobEnrichmentImportCommitResponse | null
}

/** Final review + typed confirmation before an import write. */
export function ImportFinalReviewPanel({
  preview,
  confirmText,
  onConfirmTextChange,
  commitAllowed,
  commitEnabled,
  commitLoading,
  previewedSinceCommit,
  onCommit,
  commitResult,
}: ImportFinalReviewPanelProps) {
  if (preview.invalid_rows > 0) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>Fix invalid rows and preview again before import can continue.</span>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/60 p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden />
          <p className="text-sm font-medium text-red-900">
            This will write job data into the database. Continue only after reviewing warnings.
          </p>
        </div>

        <p className="text-xs tabular-nums text-slate-600">
          total rows: {preview.total_rows} · valid: {preview.valid_rows} · invalid:{' '}
          {preview.invalid_rows} · warnings: {preview.warning_rows}
        </p>

        {!previewedSinceCommit && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Preview again before another commit.
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Label htmlFor="jobs-import-commit-confirm">
              Type {IMPORT_COMMIT_CONFIRM_TEXT} to enable commit
            </Label>
            <Input
              id="jobs-import-commit-confirm"
              type="text"
              autoComplete="off"
              className="mt-1"
              value={confirmText}
              onChange={(e) => onConfirmTextChange(e.target.value)}
              disabled={!commitAllowed}
              aria-describedby="jobs-import-commit-hint"
            />
            <p id="jobs-import-commit-hint" className="mt-1 text-xs text-slate-500">
              Must match exactly: {IMPORT_COMMIT_CONFIRM_TEXT}
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            onClick={onCommit}
            disabled={!commitEnabled}
            aria-busy={commitLoading}
          >
            {commitLoading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                Committing…
              </>
            ) : (
              'Commit Import'
            )}
          </Button>
        </div>
      </div>

      {commitResult && (
        <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
          <p className="text-sm font-semibold text-emerald-800" role="status">
            Import committed successfully.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <StatCard label="Inserted" value={commitResult.inserted_count} accent="text-emerald-700" />
            <StatCard label="Updated" value={commitResult.updated_count} />
            <StatCard
              label="Skipped"
              value={commitResult.skipped_count}
              accent={commitResult.skipped_count ? 'text-red-700' : undefined}
            />
            <StatCard label="Invalid Rows" value={commitResult.invalid_rows} />
            <StatCard
              label="Warning Rows"
              value={commitResult.warning_rows}
              accent="text-amber-700"
            />
          </div>
          <div>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Saved Job IDs
            </h3>
            {commitResult.saved_job_ids.length === 0 ? (
              <p className="text-sm text-slate-500">None</p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {commitResult.saved_job_ids.map((id) => (
                  <Badge key={id} variant="outline" className="font-mono text-xs">
                    {id}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          {commitResult.skipped_job_ids.length > 0 && (
            <div>
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-red-700">
                Skipped Job IDs (not saved)
              </h3>
              <div className="flex flex-wrap gap-1">
                {commitResult.skipped_job_ids.map((id) => (
                  <Badge
                    key={id}
                    variant="outline"
                    className="border-red-300 bg-red-50 font-mono text-xs text-red-900"
                  >
                    {id}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
