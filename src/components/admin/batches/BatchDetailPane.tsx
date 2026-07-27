import { Card } from '@/components/ui/card'
import type { AdminBatch, AdminClassInsights } from '@/lib/api'
import { cn } from '@/lib/utils'

import {
  adminBatchCodeClass,
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'
import { StatusBadge } from '../widgets/StatusBadge'

import {
  SCHEDULE_FOLLOW_UP_NOTE,
  batchDetailFields,
  formatBatchCode,
  rosterCount,
} from './batchWorkspaceModel'

type BatchDetailPaneProps = {
  selectedBatch: AdminBatch | null
  classInsights: AdminClassInsights | null
}

export function BatchDetailPane({ selectedBatch, classInsights }: BatchDetailPaneProps) {
  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0')}>
      <div className={adminPaneHeaderClass}>Batch detail</div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {!selectedBatch && (
          <div className="p-2">
            <p className="text-[11px] text-muted-foreground">Select a batch to see roster and details.</p>
          </div>
        )}
        {selectedBatch && (
          <>
            <div className="shrink-0 space-y-1 border-b border-[#E5E7EB] p-2 text-[11px] dark:border-border">
              <p className={adminBatchCodeClass}>{formatBatchCode(selectedBatch)}</p>
              {batchDetailFields(selectedBatch).map((field) => (
                <p key={field.key} className="flex flex-wrap items-center gap-1">
                  <span className="text-[#6B7280]">{field.label}:</span>
                  {field.key === 'mode' ? (
                    <StatusBadge text={field.value} />
                  ) : field.key === 'code' ? (
                    <span className="break-all font-mono font-semibold text-[#111827]">{field.value}</span>
                  ) : field.key === 'name' ? (
                    <span className="break-words font-medium text-[#111827]">{field.value}</span>
                  ) : (
                    <span className="text-[#4B5563]">{field.value}</span>
                  )}
                </p>
              ))}
              <p>
                <span className="text-muted-foreground">Roster count:</span>{' '}
                <span className="font-medium tabular-nums">
                  {rosterCount(selectedBatch, classInsights)}
                </span>
                {classInsights?.batch.id === selectedBatch.id ? (
                  <span className="text-muted-foreground"> (from insights)</span>
                ) : (
                  <span className="text-muted-foreground"> (from seats filled)</span>
                )}
              </p>

              {classInsights && classInsights.batch.id === selectedBatch.id && classInsights.attendance_pie.length > 0 && (
                <div className="border-t border-slate-200/80 pt-2 dark:border-border">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Attendance
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {classInsights.attendance_pie.map((slice) => (
                      <div key={slice.label} className="rounded border px-1.5 py-0.5">
                        <p className="text-[9px] text-muted-foreground">{slice.label}</p>
                        <p className="text-xs font-semibold tabular-nums">{slice.value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {classInsights &&
                classInsights.batch.id === selectedBatch.id &&
                classInsights.project_status_pie.length > 0 && (
                  <div className="border-t border-slate-200/80 pt-2 dark:border-border">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Projects
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {classInsights.project_status_pie.map((slice) => (
                        <div key={slice.label} className="rounded border px-1.5 py-0.5">
                          <p className="text-[9px] text-muted-foreground">{slice.label}</p>
                          <p className="text-xs font-semibold tabular-nums">{slice.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              <p className="border-t border-slate-200/80 pt-2 text-[10px] leading-snug text-muted-foreground dark:border-border">
                {SCHEDULE_FOLLOW_UP_NOTE}
              </p>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-slate-200/80 dark:border-border">
              <p className="shrink-0 border-b border-slate-200/80 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground dark:border-border">
                Roster
              </p>
              <div className={cn(adminPaneScrollBodyClass, 'space-y-2')}>
                {(classInsights?.batch.id === selectedBatch.id ? classInsights.students : []).map((student) => (
                  <div key={student.user_id} className="rounded-md border p-2">
                    <p className="text-xs font-semibold">{student.full_name}</p>
                    <p className="text-[10px] text-muted-foreground">
                      {student.enrollment_role} · {student.attendance_pct}% · {student.project_status}
                    </p>
                  </div>
                ))}
                {(classInsights?.batch.id === selectedBatch.id
                  ? classInsights.students.length
                  : 0) === 0 && (
                  <p className="text-[11px] text-muted-foreground">No roster rows for this batch.</p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
