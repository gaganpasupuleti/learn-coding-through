import { useMemo, useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { toast } from 'sonner'

import {
  type AdminStudent,
  type AdminStudentUpdatePayload,
  fetchAdminStudents,
} from '@/lib/api'
import { getAuthToken } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import { workflowStageMeta } from '../constants'
import type { StudentWorkflowStage } from '../types'
import { ConfirmBulkDialog } from '../students/ConfirmBulkDialog'
import {
  applyBulkStudentPatch,
  describeBulkPayload,
  mergeStudentsAfterBulk,
} from '../students/bulkStudentOps'
import {
  type ActiveFilter,
  type StageFilter,
  filterDirectoryStudents,
  uniqueBatchNames,
} from '../students/filterStudents'
import { StudentBulkBar } from '../students/StudentBulkBar'
import { type DetailMode, StudentDetailPanel } from '../students/StudentDetailPanel'
import { StudentDirectoryTable } from '../students/StudentDirectoryTable'

import {
  adminPaneCardClass,
  adminSectionRootClass,
  adminToolbarClass,
} from './dashboardPolish'

type PendingBulk = {
  title: string
  description: string
  payload: AdminStudentUpdatePayload
}

export function StudentsView() {
  const {
    search,
    setSearch,
    students,
    setStudents,
    selectedStudentId,
    setSelectedStudentId,
    selectedStudent,
    createPayload,
    setCreatePayload,
    isLoading,
    handleUpdateStudent,
    handleCreateStudent,
    handleDeleteStudent,
    getWorkflowStage,
    batches,
    token,
  } = useAdminWorkspaceContext()

  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>('all')
  const [batchFilter, setBatchFilter] = useState('')
  const [stageFilter, setStageFilter] = useState<StageFilter>('all')
  const [detailMode, setDetailMode] = useState<DetailMode | null>(null)
  const [directoryError, setDirectoryError] = useState<string | null>(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [pendingBulk, setPendingBulk] = useState<PendingBulk | null>(null)
  const [assignBatchQuery, setAssignBatchQuery] = useState('')
  const [assignBatchValue, setAssignBatchValue] = useState('')
  const [assignCohortValue, setAssignCohortValue] = useState('')
  const [lastBulkProof, setLastBulkProof] = useState<string | null>(null)
  const [directoryLoading, setDirectoryLoading] = useState(false)

  const stagedStudents = useMemo(
    () => students.map((student) => ({ ...student, stage: getWorkflowStage(student) })),
    [students, getWorkflowStage],
  )

  const filteredRows = useMemo(
    () =>
      filterDirectoryStudents(stagedStudents, {
        search,
        active: activeFilter,
        batch: batchFilter,
        stage: stageFilter,
      }),
    [stagedStudents, search, activeFilter, batchFilter, stageFilter],
  )

  const batchOptions = useMemo(() => {
    const fromStudents = uniqueBatchNames(students)
    const fromBatches = batches.map((batch) => batch.name).filter(Boolean)
    return [...new Set([...fromBatches, ...fromStudents])].sort((a, b) => a.localeCompare(b))
  }, [students, batches])

  const selectedStage: StudentWorkflowStage | null = selectedStudent
    ? getWorkflowStage(selectedStudent)
    : null

  const refreshDirectory = async () => {
    const t = token.trim() || getAuthToken() || ''
    if (!t) {
      setDirectoryError('No admin token available. Please log in.')
      return
    }
    setDirectoryLoading(true)
    setDirectoryError(null)
    try {
      const rows = await fetchAdminStudents(t, search)
      setStudents(rows)
    } catch (error) {
      setDirectoryError(error instanceof Error ? error.message : 'Failed to load students')
    } finally {
      setDirectoryLoading(false)
    }
  }

  const toggleOne = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleAllVisible = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const row of filteredRows) {
        if (checked) next.add(row.id)
        else next.delete(row.id)
      }
      return next
    })
  }

  const openView = (student: AdminStudent) => {
    setSelectedStudentId(student.id)
    setDetailMode('view')
  }

  const openEdit = (student: AdminStudent) => {
    setSelectedStudentId(student.id)
    setDetailMode('edit')
  }

  const patchSelected = (patch: Partial<AdminStudent>) => {
    if (!selectedStudentId) return
    setStudents((prev) =>
      prev.map((item) => (item.id === selectedStudentId ? { ...item, ...patch } : item)),
    )
  }

  const queueBulk = (title: string, payload: AdminStudentUpdatePayload) => {
    const ids = [...selectedIds]
    if (ids.length === 0) return
    setPendingBulk({
      title,
      description: `Apply “${describeBulkPayload(payload)}” to ${ids.length} student(s) via PATCH /api/v1/admin/students/{id}? This writes to the server.`,
      payload,
    })
  }

  const runPendingBulk = async () => {
    if (!pendingBulk) return
    const t = token.trim() || getAuthToken() || ''
    if (!t) {
      toast.error('No admin token available. Please log in.')
      return
    }

    const ids = [...selectedIds]
    const beforeSnapshot = students
      .filter((row) => ids.includes(row.id))
      .map((row) => ({
        id: row.id,
        is_active: row.is_active,
        batch_name: row.batch_name,
        cohort_name: row.cohort_name,
      }))

    setBulkBusy(true)
    setDirectoryError(null)
    try {
      const result = await applyBulkStudentPatch(t, ids, pendingBulk.payload)
      setStudents((prev) => mergeStudentsAfterBulk(prev, result.updated))

      const afterSnapshot = result.updated.map((row) => ({
        id: row.id,
        is_active: row.is_active,
        batch_name: row.batch_name,
        cohort_name: row.cohort_name,
      }))
      setLastBulkProof(
        JSON.stringify({ op: describeBulkPayload(pendingBulk.payload), before: beforeSnapshot, after: afterSnapshot }),
      )

      if (result.updated.length > 0) {
        toast.success(`Updated ${result.updated.length} student(s)`)
      }
      if (result.failed.length > 0) {
        const message = `Failed ${result.failed.length}: ${result.failed
          .slice(0, 3)
          .map((item) => `#${item.id} ${item.error}`)
          .join('; ')}`
        setDirectoryError(message)
        toast.error(message)
      }
      if (result.updated.length === 0 && result.failed.length > 0) {
        // no fake success — leave selection so faculty can retry
      } else if (result.failed.length === 0) {
        setSelectedIds(new Set())
      }
      setPendingBulk(null)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bulk update failed'
      setDirectoryError(message)
      toast.error(message)
    } finally {
      setBulkBusy(false)
    }
  }

  const showPanel = detailMode !== null
  const listLoading = isLoading || directoryLoading
  const busy = listLoading || bulkBusy

  return (
    <div className={adminSectionRootClass} data-testid="students-operations">
      {/* Bulk Upload + Groups/tags intentionally omitted — see students/HIDDEN_CAPABILITIES.md */}
      <div className={adminToolbarClass}>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-muted-foreground">
            Learning ops
          </p>
          <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-foreground">Student directory</h2>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={() => void refreshDirectory()}
            disabled={busy}
          >
            {listLoading ? 'Loading…' : 'Refresh'}
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs"
            onClick={() => {
              setDetailMode('create')
              setSelectedStudentId(null)
            }}
          >
            <Plus size={14} className="mr-1" /> New
          </Button>
        </div>
      </div>

      <div className={cn(adminPaneCardClass, 'min-h-0 flex-1 gap-0 p-0')}>
        <div className="flex shrink-0 flex-col gap-2 border-b border-slate-200/80 p-2 dark:border-border">
          <div className="flex flex-wrap gap-2">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, email, batch…"
              className="h-8 min-w-[12rem] flex-1 text-xs"
              aria-label="Search students"
            />
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={activeFilter}
              onChange={(event) => setActiveFilter(event.target.value as ActiveFilter)}
              aria-label="Filter by active status"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <Input
              value={batchFilter}
              onChange={(event) => setBatchFilter(event.target.value)}
              placeholder="Filter batch…"
              className="h-8 w-[9rem] text-xs"
              list="student-directory-batch-filter"
              aria-label="Filter by batch"
            />
            <datalist id="student-directory-batch-filter">
              {batchOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
            <select
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              value={stageFilter}
              onChange={(event) => setStageFilter(event.target.value as StageFilter)}
              aria-label="Filter by workflow status"
            >
              <option value="all">All stages</option>
              {(Object.keys(workflowStageMeta) as StudentWorkflowStage[]).map((stage) => (
                <option key={stage} value={stage}>
                  {workflowStageMeta[stage].title}
                </option>
              ))}
            </select>
          </div>
          <p className="text-[10px] text-muted-foreground">
            <span className="font-semibold tabular-nums text-foreground">{filteredRows.length}</span> shown ·{' '}
            <span className="tabular-nums">{students.length}</span> loaded · checkbox select for bulk ops
          </p>
        </div>

        <StudentBulkBar
          selectedCount={selectedIds.size}
          busy={busy}
          batchOptions={batchOptions}
          batchQuery={assignBatchQuery}
          onBatchQueryChange={setAssignBatchQuery}
          selectedBatch={assignBatchValue}
          onSelectedBatchChange={setAssignBatchValue}
          cohortValue={assignCohortValue}
          onCohortValueChange={setAssignCohortValue}
          onActivate={() => queueBulk('Activate students', { is_active: true })}
          onDeactivate={() => queueBulk('Deactivate students', { is_active: false })}
          onAssignBatch={() =>
            queueBulk('Assign batch', { batch_name: assignBatchValue.trim() || null })
          }
          onAssignCohort={() =>
            queueBulk('Assign cohort', { cohort_name: assignCohortValue.trim() || null })
          }
          onClearSelection={() => setSelectedIds(new Set())}
        />

        {directoryError && (
          <div
            role="alert"
            className="mx-2 mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
            data-testid="students-directory-error"
          >
            {directoryError}
          </div>
        )}

        {lastBulkProof && (
          <p className="sr-only" data-testid="students-bulk-proof">
            {lastBulkProof}
          </p>
        )}

        {listLoading && students.length === 0 && (
          <div className="flex flex-1 items-center justify-center px-3 py-10 text-[11px] text-muted-foreground">
            Loading students…
          </div>
        )}

        {!listLoading && directoryError && students.length === 0 && (
          <div
            className="m-2 flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-red-200 bg-red-50/50 px-3 py-10 text-center text-[11px] text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
            data-testid="students-directory-error-empty"
          >
            Could not load students. {directoryError}
          </div>
        )}

        {!listLoading && !directoryError && filteredRows.length === 0 && (
          <div
            className="m-2 flex flex-1 flex-col items-center justify-center rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-10 text-center text-[11px] text-muted-foreground"
            data-testid="students-directory-empty"
          >
            {students.length === 0
              ? 'No students loaded. Use Refresh after signing in as admin.'
              : 'No students match the current filters.'}
          </div>
        )}

        {filteredRows.length > 0 && (
          <div className={cn('flex min-h-0 flex-1 gap-2 p-2', showPanel ? 'xl:grid xl:grid-cols-[1fr_18rem]' : '')}>
            <div className={cn(adminPaneCardClass, 'min-h-0 flex-1 overflow-hidden')}>
              <StudentDirectoryTable
                rows={filteredRows}
                selectedIds={selectedIds}
                selectedStudentId={selectedStudentId}
                onToggleOne={toggleOne}
                onToggleAllVisible={toggleAllVisible}
                onView={openView}
                onEdit={openEdit}
              />
            </div>
            {showPanel && (
              <StudentDetailPanel
                mode={detailMode ?? 'view'}
                student={selectedStudent}
                stage={selectedStage}
                createPayload={createPayload}
                setCreatePayload={setCreatePayload}
                onPatchStudent={patchSelected}
                onSave={() => void handleUpdateStudent()}
                onCreate={() => void handleCreateStudent()}
                onDeactivate={() => {
                  if (selectedStudentId != null) void handleDeleteStudent(selectedStudentId)
                }}
                onRequestEdit={() => setDetailMode('edit')}
                onClose={() => setDetailMode(null)}
                busy={busy}
              />
            )}
          </div>
        )}

        {filteredRows.length === 0 && showPanel && detailMode === 'create' && (
          <div className="p-2 xl:max-w-sm">
            <StudentDetailPanel
              mode="create"
              student={null}
              stage={null}
              createPayload={createPayload}
              setCreatePayload={setCreatePayload}
              onPatchStudent={() => undefined}
              onSave={() => undefined}
              onCreate={() => void handleCreateStudent()}
              onDeactivate={() => undefined}
              onRequestEdit={() => undefined}
              onClose={() => setDetailMode(null)}
              busy={busy}
            />
          </div>
        )}
      </div>

      <ConfirmBulkDialog
        open={pendingBulk != null}
        onOpenChange={(open) => {
          if (!open && !bulkBusy) setPendingBulk(null)
        }}
        title={pendingBulk?.title ?? 'Confirm'}
        description={pendingBulk?.description ?? ''}
        busy={bulkBusy}
        onConfirm={() => void runPendingBulk()}
      />
    </div>
  )
}
