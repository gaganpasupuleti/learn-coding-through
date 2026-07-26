import { Pencil, Trash } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AdminBatch } from '@/lib/api'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'
import { StatusBadge } from '../widgets/StatusBadge'

import {
  formatBatchCode,
  formatSeatSummary,
  formatStandingCadence,
} from './batchWorkspaceModel'

type BatchListPaneProps = {
  batches: AdminBatch[]
  selectedBatchId: number | null
  isLoading: boolean
  onSelect: (batchId: number) => void
  onEdit: (batch: AdminBatch) => void
  onDelete: (batchId: number) => void
}

export function BatchListPane({
  batches,
  selectedBatchId,
  isLoading,
  onSelect,
  onEdit,
  onDelete,
}: BatchListPaneProps) {
  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0')}>
      <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between')}>
        <span>Batches</span>
        <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
          {batches.length} total
        </span>
      </div>
      <div className={cn(adminPaneScrollBodyClass, 'space-y-2')}>
        {batches.map((batch) => (
          <div
            key={batch.id}
            className={`rounded-md border p-2 transition ${
              selectedBatchId === batch.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/30'
            }`}
          >
            <button
              type="button"
              className="w-full text-left"
              onClick={() => onSelect(batch.id)}
            >
              <div className="flex items-center justify-between gap-1">
                <p className="truncate text-xs font-semibold">{batch.name}</p>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {formatBatchCode(batch)}
                </span>
              </div>
              <p className="truncate text-[10px] text-muted-foreground">{batch.track}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">
                {formatStandingCadence(batch)}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                Mentor: {batch.mentor_name?.trim() || '—'}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <StatusBadge text={batch.mode} />
                <span className="text-[10px] text-muted-foreground">{formatSeatSummary(batch)}</span>
              </div>
            </button>
            <div className="mt-1.5 flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                onClick={() => onEdit(batch)}
                aria-label={`Edit batch ${batch.name}`}
              >
                <Pencil size={12} />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-red-500 hover:text-red-700"
                onClick={() => {
                  if (
                    window.confirm(
                      `Delete batch "${batch.name}" (${formatBatchCode(batch)})? This permanently removes the batch and cascaded enrollments/sessions.`,
                    )
                  ) {
                    onDelete(batch.id)
                  }
                }}
                disabled={isLoading}
                aria-label={`Delete batch ${batch.name}`}
              >
                <Trash size={12} />
              </Button>
            </div>
          </div>
        ))}
        {batches.length === 0 && (
          <p className="text-[11px] text-muted-foreground">No batches match this search.</p>
        )}
      </div>
    </Card>
  )
}
