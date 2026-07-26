import { ArrowClockwise } from '@phosphor-icons/react'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

import { StatusBadge } from '../widgets/StatusBadge'
import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import type { QuizLibraryRow } from './quizLibraryModel'

type QuizLibraryTableProps = {
  rows: QuizLibraryRow[]
  isLoading: boolean
  error: string | null
  onRefresh: () => void
}

function statusVariant(status: QuizLibraryRow['status']): 'success' | 'warning' {
  return status === 'ready' ? 'success' : 'warning'
}

function statusLabel(status: QuizLibraryRow['status']): string {
  return status === 'ready' ? 'Ready' : 'Empty'
}

export function QuizLibraryTable({ rows, isLoading, error, onRefresh }: QuizLibraryTableProps) {
  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-7')}>
      <div className={cn(adminPaneHeaderClass, 'flex items-center justify-between gap-2')}>
        <span>Quiz library</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 px-2 text-[10px]"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <ArrowClockwise size={12} className={cn('mr-1', isLoading && 'animate-spin')} />
          Refresh
        </Button>
      </div>
      <div className={adminPaneScrollBodyClass}>
        {error ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
          >
            {error}
          </div>
        ) : null}

        {!error && isLoading && rows.length === 0 ? (
          <p className="px-1 py-8 text-center text-xs text-muted-foreground">Loading quiz catalog…</p>
        ) : null}

        {!error && !isLoading && rows.length === 0 ? (
          <div className="rounded-md border border-dashed border-border/80 bg-muted/20 px-3 py-8 text-center text-[11px] text-muted-foreground">
            No quizzes in the catalog yet. Use <span className="font-medium text-foreground">direct import</span>{' '}
            to add questions.
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-[10px] uppercase tracking-[0.1em] text-slate-500 dark:border-border dark:text-muted-foreground">
                  <th className="px-2 py-1.5 font-semibold">Title</th>
                  <th className="px-2 py-1.5 font-semibold">Topic</th>
                  <th className="px-2 py-1.5 font-semibold">Difficulty</th>
                  <th className="px-2 py-1.5 font-semibold tabular-nums">Questions</th>
                  <th className="px-2 py-1.5 font-semibold">Status</th>
                  <th className="px-2 py-1.5 font-semibold">Est. time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-slate-100 last:border-0 dark:border-border/60"
                  >
                    <td className="px-2 py-2 align-top">
                      <p className="font-semibold text-foreground">{row.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{row.id}</p>
                    </td>
                    <td className="max-w-[220px] px-2 py-2 align-top text-muted-foreground">
                      <p className="line-clamp-2">{row.topic}</p>
                    </td>
                    <td className="px-2 py-2 align-top capitalize">{row.difficulty}</td>
                    <td className="px-2 py-2 align-top tabular-nums">{row.questionCount}</td>
                    <td className="px-2 py-2 align-top">
                      <StatusBadge text={statusLabel(row.status)} variant={statusVariant(row.status)} />
                    </td>
                    <td className="px-2 py-2 align-top text-muted-foreground">{row.estimatedTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <p className="mt-3 text-[10px] text-muted-foreground">
          Catalog has no last-updated timestamp. Est. time is the only time field returned by the quiz
          catalog API. Assignment and results are not available in Admin.
        </p>
      </div>
    </Card>
  )
}
