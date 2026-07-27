import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export type BatchOption = {
  code: string
  name: string
}

type StudentBulkBarProps = {
  selectedCount: number
  busy: boolean
  batchOptions: BatchOption[]
  batchQuery: string
  onBatchQueryChange: (value: string) => void
  selectedBatchCode: string
  onSelectedBatchCodeChange: (value: string) => void
  tagValue: string
  onTagValueChange: (value: string) => void
  onActivate: () => void
  onDeactivate: () => void
  onAssignBatch: () => void
  onAddTags: () => void
  onRemoveTags: () => void
  onClearSelection: () => void
}

export function StudentBulkBar({
  selectedCount,
  busy,
  batchOptions,
  batchQuery,
  onBatchQueryChange,
  selectedBatchCode,
  onSelectedBatchCodeChange,
  tagValue,
  onTagValueChange,
  onActivate,
  onDeactivate,
  onAssignBatch,
  onAddTags,
  onRemoveTags,
  onClearSelection,
}: StudentBulkBarProps) {
  const q = batchQuery.trim().toLowerCase()
  const filteredBatches = batchOptions.filter((batch) => {
    if (!q) return true
    return batch.code.toLowerCase().includes(q) || batch.name.toLowerCase().includes(q)
  })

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
            placeholder="Search batch_code…"
            className="h-8 text-xs"
            list="student-bulk-batch-options"
          />
          <datalist id="student-bulk-batch-options">
            {filteredBatches.map((batch) => (
              <option key={batch.code} value={batch.code}>
                {batch.name}
              </option>
            ))}
          </datalist>
          <select
            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            value={selectedBatchCode}
            onChange={(event) => onSelectedBatchCodeChange(event.target.value)}
            aria-label="Batch code to assign"
          >
            <option value="">Choose batch_code…</option>
            {filteredBatches.map((batch) => (
              <option key={batch.code} value={batch.code}>
                {batch.code} — {batch.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-8 text-xs"
            disabled={busy || !selectedBatchCode}
            onClick={onAssignBatch}
          >
            Assign batch
          </Button>
        </div>

        <div className="flex min-w-[12rem] flex-1 flex-col gap-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            Tags (persisted)
          </label>
          <Input
            value={tagValue}
            onChange={(event) => onTagValueChange(event.target.value)}
            placeholder="tag-a, tag-b"
            className="h-8 text-xs"
            aria-label="Student tags"
          />
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="h-8 text-xs"
              disabled={busy || !tagValue.trim()}
              onClick={onAddTags}
            >
              Add tags
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={busy || !tagValue.trim()}
              onClick={onRemoveTags}
              title="Import upsert adds tags only; removal needs a dedicated tag API."
            >
              Remove tags
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
