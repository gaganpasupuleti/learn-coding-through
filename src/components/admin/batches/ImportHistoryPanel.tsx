import { useCallback, useEffect, useState } from 'react'
import { ArrowClockwise } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import {
  facultyApiMessage,
  facultyRosterApi,
  type PersistedImportHistoryEntry,
} from './facultyRosterApi'

type ImportHistoryPanelProps = {
  kinds?: Array<'batch_catalog' | 'student_batch'>
  refreshKey?: number
  className?: string
}

function kindLabel(kind: PersistedImportHistoryEntry['kind']): string {
  switch (kind) {
    case 'batch_catalog':
      return 'Batch catalog'
    case 'student_batch':
      return 'Student roster'
    default:
      return 'Import'
  }
}

export function ImportHistoryPanel({
  kinds,
  refreshKey = 0,
  className,
}: ImportHistoryPanelProps) {
  const [rows, setRows] = useState<PersistedImportHistoryEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const kindsKey = kinds?.slice().sort().join('|') ?? ''

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const all = await facultyRosterApi.listPersistedImportHistory()
      const allowed = kindsKey ? new Set(kindsKey.split('|')) : null
      const filtered = allowed ? all.filter((row) => allowed.has(row.kind)) : all
      setRows(filtered)
    } catch (err) {
      setRows([])
      setError(facultyApiMessage(err, 'Could not load import history.'))
    } finally {
      setLoading(false)
    }
  }, [kindsKey])

  useEffect(() => {
    void load()
  }, [load, refreshKey])

  return (
    <div className={cn(adminPaneCardClass, 'min-h-0 p-0', className)} data-testid="import-history-panel">
      <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between gap-2')}>
        <span>Import history</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-[10px] normal-case tracking-normal"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh import history"
        >
          <ArrowClockwise size={14} className={cn(loading && 'animate-spin')} />
        </Button>
      </div>
      <div className={adminPaneScrollBodyClass}>
        <p className="mb-2 text-[11px] text-muted-foreground">
          Persisted import jobs only (commit audit). Preview-only uploads are not listed.
        </p>
        {error ? (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-xs text-red-800">
            {error}
          </p>
        ) : null}
        {!error && !loading && rows.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-8 text-center text-[11px] text-muted-foreground">
            No committed import jobs yet.
          </div>
        ) : null}
        <ul className="space-y-2">
          {rows.map((row, index) => (
            <li
              key={`${row.action}-${row.import_job_id ?? 'x'}-${row.created_at}-${index}`}
              className="rounded-md border border-border/70 px-2.5 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold">{kindLabel(row.kind)}</span>
                <span className="tabular-nums text-[10px] text-muted-foreground">
                  {row.created_at_ist || row.created_at}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Job{' '}
                <span className="font-mono text-foreground">
                  {row.import_job_id != null ? `#${row.import_job_id}` : '—'}
                </span>
                {row.details ? ` · ${row.details}` : null}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
