import { Plus } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import type { AdminBatchCreatePayload } from '@/lib/api'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

type BatchFormPaneProps = {
  mode: 'create' | 'edit'
  payload: AdminBatchCreatePayload
  isLoading: boolean
  onPayloadChange: (next: AdminBatchCreatePayload | ((prev: AdminBatchCreatePayload) => AdminBatchCreatePayload)) => void
  onCreate: () => void
  onSave: () => void
  onCancelEdit: () => void
}

export function BatchFormPane({
  mode,
  payload,
  isLoading,
  onPayloadChange,
  onCreate,
  onSave,
  onCancelEdit,
}: BatchFormPaneProps) {
  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0')}>
      <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between gap-2')}>
        <span>{mode === 'create' ? 'Create batch' : 'Edit batch'}</span>
        {mode === 'edit' && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 shrink-0 px-2 text-[10px]"
            onClick={onCancelEdit}
          >
            Cancel
          </Button>
        )}
      </div>
      <div className={adminPaneScrollBodyClass}>
        <div className="space-y-2">
          <Input
            value={payload.name}
            onChange={(event) => onPayloadChange((prev) => ({ ...prev, name: event.target.value }))}
            placeholder="Batch name"
            className="h-8 text-xs"
            aria-label="Batch name"
          />
          <Input
            value={payload.track}
            onChange={(event) => onPayloadChange((prev) => ({ ...prev, track: event.target.value }))}
            placeholder="Track"
            className="h-8 text-xs"
            aria-label="Track"
          />
          <Input
            value={payload.days}
            onChange={(event) => onPayloadChange((prev) => ({ ...prev, days: event.target.value }))}
            placeholder="Days (e.g. Mon Wed Fri)"
            className="h-8 text-xs"
            aria-label="Days"
          />
          <Input
            value={payload.time_ist}
            onChange={(event) => onPayloadChange((prev) => ({ ...prev, time_ist: event.target.value }))}
            placeholder="Time IST"
            className="h-8 text-xs"
            aria-label="Time IST"
          />
          <div className="flex gap-2">
            <select
              value={payload.mode}
              onChange={(event) => onPayloadChange((prev) => ({ ...prev, mode: event.target.value }))}
              className="flex h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 text-xs"
              aria-label="Mode"
            >
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>
            <Input
              value={String(payload.seats_total)}
              onChange={(event) =>
                onPayloadChange((prev) => ({ ...prev, seats_total: Number(event.target.value || 30) }))
              }
              placeholder="Seats"
              type="number"
              className="h-8 w-[5.5rem] shrink-0 text-xs"
              aria-label="Seats total"
            />
          </div>
          <Input
            value={payload.start_date}
            onChange={(event) => onPayloadChange((prev) => ({ ...prev, start_date: event.target.value }))}
            placeholder="Start date"
            type="date"
            className="h-8 text-xs"
            aria-label="Start date"
          />
          <p className="text-[10px] text-muted-foreground">
            Mentor is assigned by the API to the admin who creates the batch. Reassignment is not available in this form.
          </p>
          {mode === 'create' ? (
            <Button type="button" size="sm" className="h-8 w-full text-xs" onClick={onCreate} disabled={isLoading}>
              <Plus size={14} className="mr-1" /> Create batch
            </Button>
          ) : (
            <Button type="button" size="sm" className="h-8 w-full text-xs" onClick={onSave} disabled={isLoading}>
              Save batch
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
