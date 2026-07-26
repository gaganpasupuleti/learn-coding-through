import type { AdminStudent } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

import { workflowStageMeta } from '../constants'
import type { StudentWorkflowStage } from '../types'
import { StatusBadge } from '../widgets/StatusBadge'

import type { StagedStudent } from './filterStudents'

type StudentDirectoryTableProps = {
  rows: StagedStudent[]
  selectedIds: Set<number>
  selectedStudentId: number | null
  onToggleOne: (id: number, checked: boolean) => void
  onToggleAllVisible: (checked: boolean) => void
  onView: (student: AdminStudent) => void
  onEdit: (student: AdminStudent) => void
}

function stageBadgeVariant(stage: StudentWorkflowStage): 'default' | 'success' | 'warning' | 'danger' {
  switch (stage) {
    case 'new':
      return 'default'
    case 'enrolled':
      return 'success'
    case 'in_progress':
      return 'warning'
    case 'needs_attention':
      return 'danger'
    default: {
      const _exhaustive: never = stage
      return _exhaustive
    }
  }
}

export function StudentDirectoryTable({
  rows,
  selectedIds,
  selectedStudentId,
  onToggleOne,
  onToggleAllVisible,
  onView,
  onEdit,
}: StudentDirectoryTableProps) {
  const allVisibleSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id))
  const someVisibleSelected = rows.some((row) => selectedIds.has(row.id))

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-full min-w-[44rem] border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-muted/90">
          <tr className="border-b border-slate-200/80 dark:border-border">
            <th className="w-10 px-2 py-2">
              <Checkbox
                checked={allVisibleSelected ? true : someVisibleSelected ? 'indeterminate' : false}
                onCheckedChange={(value) => onToggleAllVisible(value === true)}
                aria-label="Select all visible students"
              />
            </th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Name</th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Email</th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Batch</th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Active</th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Status</th>
            <th className="px-2 py-2 font-semibold text-slate-600 dark:text-muted-foreground">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((student) => {
            const selected = selectedIds.has(student.id)
            const stageLabel = workflowStageMeta[student.stage].title
            return (
              <tr
                key={student.id}
                className={cn(
                  'border-b border-slate-100 dark:border-border/60',
                  selectedStudentId === student.id ? 'bg-primary/5' : 'hover:bg-muted/30',
                  selected ? 'bg-primary/[0.04]' : '',
                )}
              >
                <td className="px-2 py-2 align-middle">
                  <Checkbox
                    checked={selected}
                    onCheckedChange={(value) => onToggleOne(student.id, value === true)}
                    aria-label={`Select ${student.full_name}`}
                  />
                </td>
                <td className="max-w-[10rem] truncate px-2 py-2 font-medium">{student.full_name}</td>
                <td className="max-w-[12rem] truncate px-2 py-2 text-muted-foreground">{student.email}</td>
                <td className="max-w-[8rem] truncate px-2 py-2 text-muted-foreground">
                  {student.batch_name || '—'}
                </td>
                <td className="px-2 py-2">
                  {student.is_active ? (
                    <StatusBadge text="Active" variant="success" />
                  ) : (
                    <StatusBadge text="Inactive" variant="danger" />
                  )}
                </td>
                <td className="px-2 py-2">
                  <StatusBadge text={stageLabel} variant={stageBadgeVariant(student.stage)} />
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => onView(student)}
                    >
                      View
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => onEdit(student)}
                    >
                      Edit
                    </Button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
