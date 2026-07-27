import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

import type { AssessmentDeleteImpact } from './assessmentApi'
import { deleteImpactSummary } from './assessmentsModel'

type DeleteImpactDialogProps = {
  open: boolean
  quizTitle: string
  impact: AssessmentDeleteImpact | null
  isLoading: boolean
  isDeleting: boolean
  error: string | null
  onClose: () => void
  onArchive: () => void
  onHardDelete: () => void
}

export function DeleteImpactDialog({
  open,
  quizTitle,
  impact,
  isLoading,
  isDeleting,
  error,
  onClose,
  onArchive,
  onHardDelete,
}: DeleteImpactDialogProps) {
  const summary = impact ? deleteImpactSummary(impact) : null

  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete quiz?</DialogTitle>
          <DialogDescription className="break-words">
            Review impact for <span className="font-medium text-foreground">{quizTitle}</span> before
            removing it.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Checking delete impact…</p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}

        {summary ? (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {summary.counts.map((count) => (
                <div
                  key={count.label}
                  className="rounded-md border border-border/80 bg-muted/30 px-2 py-2 text-center"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {count.label}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                    {count.value}
                  </p>
                </div>
              ))}
            </div>

            {summary.recommendArchive ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                Recommended: archive this quiz instead of permanently deleting it.
              </p>
            ) : (
              <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                No student attempts or assignments block a hard delete.
              </p>
            )}

            {summary.reasons.length > 0 ? (
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {summary.reasons.map((reason) => (
                  <li key={reason} className="break-words">
                    {reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onClose} disabled={isDeleting}>
            Cancel
          </Button>
          <Button type="button" variant="secondary" onClick={onArchive} disabled={isDeleting || isLoading}>
            Archive instead
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onHardDelete}
            disabled={!summary?.hardDeleteEnabled || isDeleting || isLoading}
            title={
              summary && !summary.hardDeleteEnabled
                ? 'Hard delete is blocked. Archive instead.'
                : undefined
            }
          >
            {isDeleting ? 'Deleting…' : 'Hard delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
