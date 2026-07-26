import { useCallback, useEffect, useMemo, useState } from 'react'

import { DirectQuizImportPanel } from '@/components/admin/assessments/DirectQuizImportPanel'
import { QuizLibraryTable } from '@/components/admin/assessments/QuizLibraryTable'
import {
  filterQuizLibraryRows,
  toQuizLibraryRow,
  type QuizLibraryRow,
} from '@/components/admin/assessments/quizLibraryModel'
import { fetchCatalogQuizzes } from '@/lib/api'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'

import { adminSectionRootClass, adminToolbarClass } from './dashboardPolish'

export function QuizzesView() {
  const { search } = useAdminWorkspaceContext()
  const [rows, setRows] = useState<QuizLibraryRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadLibrary = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const quizzes = await fetchCatalogQuizzes()
      setRows(quizzes.map(toQuizLibraryRow))
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load quiz catalog'
      setError(message)
      setRows([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLibrary()
  }, [loadLibrary])

  const visibleRows = useMemo(() => filterQuizLibraryRows(rows, search), [rows, search])

  return (
    <div className={adminSectionRootClass}>
      <div className={adminToolbarClass}>
        <div>
          <p className="text-xs font-semibold text-foreground">Assessments</p>
          <p className="text-[11px] text-muted-foreground">
            Quiz library from the live catalog · direct import only (no preview)
          </p>
        </div>
        <p className="text-[10px] text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">{visibleRows.length}</span>
          {search.trim() ? ` matching · ${rows.length} total` : ' quizzes'}
        </p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-hidden lg:grid-cols-12">
        <QuizLibraryTable
          rows={visibleRows}
          isLoading={isLoading}
          error={error}
          onRefresh={() => void loadLibrary()}
        />
        <DirectQuizImportPanel onImported={() => void loadLibrary()} />
      </div>
    </div>
  )
}
