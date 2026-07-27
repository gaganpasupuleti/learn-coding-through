import { Pencil, Trash } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { AdminBatch } from '@/lib/api'
import { cn } from '@/lib/utils'

import {
  adminActionLabelClass,
  adminBatchCodeClass,
  adminEmptyPanelClass,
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
        <span className="text-[10px] font-normal normal-case tracking-normal text-[#6B7280]">
          <span className="font-semibold tabular-nums text-[#111827]">{batches.length}</span> total
        </span>
      </div>
      <div className={cn(adminPaneScrollBodyClass, 'space-y-2')}>
        {batches.map((batch) => {
          const code = formatBatchCode(batch)
          return (
            <div
              key={batch.id}
              className={cn(
                'rounded-[8px] border p-2 transition',
                selectedBatchId === batch.id
                  ? 'border-[#2563EB]/40 bg-[#EFF6FF]'
                  : 'border-[#E5E7EB] hover:bg-[#F4F5F7]',
              )}
            >
              <button type="button" className="w-full text-left" onClick={() => onSelect(batch.id)}>
                <p className={adminBatchCodeClass}>{code}</p>
                <p className="mt-1 break-words text-xs font-semibold text-[#111827]">{batch.name}</p>
                <p className="truncate text-[10px] text-[#6B7280]">{batch.track}</p>
                <p className="mt-0.5 text-[10px] text-[#6B7280]">{formatStandingCadence(batch)}</p>
                <p className="mt-0.5 truncate text-[10px] text-[#6B7280]">
                  Mentor: {batch.mentor_name?.trim() || '—'}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <StatusBadge text={batch.mode} />
                  <span className="text-[10px] text-[#6B7280]">{formatSeatSummary(batch)}</span>
                </div>
              </button>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className={adminActionLabelClass}
                  onClick={() => onEdit(batch)}
                  aria-label={`Edit batch ${code}`}
                >
                  <Pencil size={12} className="mr-1" />
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className={cn(adminActionLabelClass, 'text-red-700')}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Delete impact: permanently remove batch "${code}" (${batch.name})? Enrollments and sessions for this batch are removed. Prefer archive when history must be kept.`,
                      )
                    ) {
                      onDelete(batch.id)
                    }
                  }}
                  disabled={isLoading}
                  aria-label={`Delete batch ${code}`}
                >
                  <Trash size={12} className="mr-1" />
                  Delete
                </Button>
              </div>
            </div>
          )
        })}
        {batches.length === 0 && (
          <div className={adminEmptyPanelClass}>No batches match this search.</div>
        )}
      </div>
    </Card>
  )
}
