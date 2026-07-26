import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type StudentBulkBarProps = {
  selectedCount: number
  busy: boolean
  batchOptions: string[]
  batchQuery: string
  onBatchQueryChange: (value: string) => void
  selectedBatch: string
  onSelectedBatchChange: (value: string) => void
  cohortValue: string
  onCohortValueChange: (value: string) => void
  onActivate: () => void
  onDeactivate: () => void
  onAssignBatch: () => void
  onAssignCohort: () => void
  onClearSelection: () => void
}

export function StudentBulkBar({
  selectedCount,
  busy,
  batchOptions,
  batchQuery,
  onBatchQueryChange,
  selectedBatch,
  onSelectedBatchChange,
  cohortValue,
  onCohortValueChange,
  onActivate,
  onDeactivate,
  onAssignBatch,
  onAssignCohort,
  onClearSelection,
}: StudentBulkBarProps) {
  const filteredBatches = batchOptions.filter((name) =>
    name.toLowerCase().includes(batchQuery.trim().toLowerCase()),
  )

  if (selectedCount === 0) return null

  return (
    <div
      className="flex shrink-0 flex-col gap-2 rounded-md border border-primary/25 bg-primary/[0.04] px-2.5 py-2"
      data-testid="student-bulk-bar"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium">
          <span className="tabular-nums">{selectedCount}</span> selected
        </p>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={onClearSelection}>
          Clear
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Button type="button" size="sm" className="h-8 text-xs" disabled={busy} onClick={onActivate}>
          Activate
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 text-xs"
          disabled={busy}
          onClick={onDeactivate}
        >
          Deactivate
        </Button>

        <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            Assign batch
          </label>
          <Input
            value={batchQuery}
            onChange={(event) => onBatchQueryChange(event.target.value)}
            placeholder="Search batches…"
            className="h-8 text-xs"
            list="student-bulk-batch-options"
          />
          <datalist id="student-bulk-batch-options">
            {filteredBatches.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            value={selectedBatch}
            onChange={(event) => onSelectedBatchChange(event.target.value)}
            aria-label="Batch to assign"
          >
            <option value="">Choose batch…</option>
            {filteredBatches.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 text-xs"
            disabled={busy || !selectedBatch}
            onClick={onAssignBatch}
          >
            Assign batch
          </Button>
        </div>

        <div className="flex min-w-[10rem] flex-1 flex-col gap-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            Assign cohort
          </label>
          <Input
            value={cohortValue}
            onChange={(event) => onCohortValueChange(event.target.value)}
            placeholder="Cohort name"
            className="h-8 text-xs"
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 text-xs"
            disabled={busy || !cohortValue.trim()}
            onClick={onAssignCohort}
          >
            Assign cohort
          </Button>
        </div>
      </div>
    </div>
  )
}
