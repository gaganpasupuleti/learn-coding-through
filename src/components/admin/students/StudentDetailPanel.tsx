import { type Dispatch, type SetStateAction } from 'react'
import { Plus } from '@phosphor-icons/react'

import type { AdminStudent, AdminStudentCreatePayload } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { workflowStageMeta } from '../constants'
import type { StudentWorkflowStage } from '../types'
import { adminPaneHeaderClass, adminPaneScrollBodyClass } from '../views/dashboardPolish'

export type DetailMode = 'view' | 'edit' | 'create'

type StudentDetailPanelProps = {
  mode: DetailMode
  student: AdminStudent | null
  stage: StudentWorkflowStage | null
  createPayload: AdminStudentCreatePayload
  setCreatePayload: Dispatch<SetStateAction<AdminStudentCreatePayload>>
  onPatchStudent: (patch: Partial<AdminStudent>) => void
  onSave: () => void
  onCreate: () => void
  onDeactivate: () => void
  onRequestEdit: () => void
  onClose: () => void
  busy: boolean
}

export function StudentDetailPanel({
  mode,
  student,
  stage,
  createPayload,
  setCreatePayload,
  onPatchStudent,
  onSave,
  onCreate,
  onDeactivate,
  onRequestEdit,
  onClose,
  busy,
}: StudentDetailPanelProps) {
  const title = mode === 'create' ? 'Create student' : mode === 'view' ? 'View student' : 'Edit student'

  return (
    <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200/80 bg-white dark:border-border dark:bg-card">
      <div className={adminPaneHeaderClass}>
        <div className="flex items-center justify-between gap-2">
          <span>{title}</span>
          <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-[10px]" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
      <div className={adminPaneScrollBodyClass}>
        {mode === 'create' && (
          <div className="space-y-2">
            <Input
              value={createPayload.full_name}
              onChange={(event) => setCreatePayload((prev) => ({ ...prev, full_name: event.target.value }))}
              placeholder="Full name"
              className="h-8 text-xs"
            />
            <Input
              value={createPayload.email}
              onChange={(event) => setCreatePayload((prev) => ({ ...prev, email: event.target.value }))}
              placeholder="Email"
              type="email"
              className="h-8 text-xs"
            />
            <Input
              value={createPayload.password}
              onChange={(event) => setCreatePayload((prev) => ({ ...prev, password: event.target.value }))}
              placeholder="Password"
              type="password"
              className="h-8 text-xs"
            />
            <Input
              value={createPayload.role}
              onChange={(event) => setCreatePayload((prev) => ({ ...prev, role: event.target.value }))}
              placeholder="Role"
              className="h-8 text-xs"
            />
            <Input
              value={createPayload.cohort_name ?? ''}
              onChange={(event) =>
                setCreatePayload((prev) => ({ ...prev, cohort_name: event.target.value || null }))
              }
              placeholder="Cohort"
              className="h-8 text-xs"
            />
            <Input
              value={createPayload.batch_name ?? ''}
              onChange={(event) =>
                setCreatePayload((prev) => ({ ...prev, batch_name: event.target.value || null }))
              }
              placeholder="Batch"
              className="h-8 text-xs"
            />
            <label className="flex items-center gap-2 text-[11px]">
              <input
                type="checkbox"
                checked={createPayload.is_active}
                onChange={(event) =>
                  setCreatePayload((prev) => ({ ...prev, is_active: event.target.checked }))
                }
              />
              Active
            </label>
            <Button type="button" size="sm" className="h-8 w-full text-xs" onClick={onCreate} disabled={busy}>
              <Plus size={14} className="mr-1" /> Create
            </Button>
          </div>
        )}

        {mode !== 'create' && !student && (
          <p className="text-[11px] text-muted-foreground">Select a student from the directory.</p>
        )}

        {mode !== 'create' && student && (
          <div className="space-y-2">
            {stage && (
              <p className="text-[11px] text-muted-foreground">
                Status: <span className="font-medium text-foreground">{workflowStageMeta[stage].title}</span>
                <span className="ml-1 text-[10px]">(derived; not drag-and-drop)</span>
              </p>
            )}
            <Input
              value={student.full_name}
              onChange={(event) => onPatchStudent({ full_name: event.target.value })}
              placeholder="Full name"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <Input value={student.email} disabled className="h-8 text-xs" />
            <Input
              value={student.role}
              onChange={(event) => onPatchStudent({ role: event.target.value })}
              placeholder="Role"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <Input
              value={String(student.credit_balance)}
              onChange={(event) => onPatchStudent({ credit_balance: Number(event.target.value || 0) })}
              placeholder="Credits"
              type="number"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <Input
              value={String(student.xp_points)}
              onChange={(event) => onPatchStudent({ xp_points: Number(event.target.value || 0) })}
              placeholder="XP"
              type="number"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <Input
              value={student.cohort_name ?? ''}
              onChange={(event) => onPatchStudent({ cohort_name: event.target.value || null })}
              placeholder="Cohort"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <Input
              value={student.batch_name ?? ''}
              onChange={(event) => onPatchStudent({ batch_name: event.target.value || null })}
              placeholder="Batch"
              className="h-8 text-xs"
              disabled={mode === 'view'}
            />
            <label className="flex items-center gap-2 text-[11px]">
              <input
                type="checkbox"
                checked={student.is_active}
                disabled={mode === 'view'}
                onChange={(event) => onPatchStudent({ is_active: event.target.checked })}
              />
              Active
            </label>
            {mode === 'edit' && (
              <div className="flex flex-col gap-1.5">
                <Button type="button" size="sm" className="h-8 w-full text-xs" onClick={onSave} disabled={busy}>
                  Save
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 w-full text-xs text-red-600"
                  onClick={onDeactivate}
                  disabled={busy}
                >
                  Deactivate
                </Button>
              </div>
            )}
            {mode === 'view' && (
              <Button type="button" size="sm" variant="outline" className="h-8 w-full text-xs" onClick={onRequestEdit}>
                Edit
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
