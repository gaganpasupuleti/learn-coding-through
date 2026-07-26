import { useRef, useState, type ChangeEvent } from 'react'
import { DownloadSimple, UploadSimple } from '@phosphor-icons/react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { importAdminQuizBank, type QuizBankImportResult } from '@/lib/api'
import { getAuthToken } from '@/lib/auth'
import { cn } from '@/lib/utils'

import {
  adminPaneCardClass,
  adminPaneHeaderClass,
  adminPaneScrollBodyClass,
} from '../views/dashboardPolish'

import { downloadQuizBankTemplate, QUIZ_BANK_SUPPORTED_TYPES } from './quizImportSchema'

type DirectQuizImportPanelProps = {
  onImported?: () => void
}

export function DirectQuizImportPanel({ onImported }: DirectQuizImportPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [lastResult, setLastResult] = useState<QuizBankImportResult | null>(null)
  const [lastError, setLastError] = useState<string | null>(null)

  const handleUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const token = getAuthToken()
    if (!token) {
      toast.error('Sign in as admin before importing a quiz bank.')
      return
    }

    setIsUploading(true)
    setLastError(null)
    try {
      const result = await importAdminQuizBank(token, file)
      setLastResult(result)
      const summary = `Direct import: inserted ${result.inserted}, rejected ${result.rejected}.`
      if (result.rejected > 0) {
        toast.warning(summary)
      } else {
        toast.success(summary)
      }
      if (result.errors.length > 0) {
        console.warn('Quiz bank rejected rows', result.errors)
      }
      onImported?.()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Quiz bank direct import failed'
      setLastError(message)
      setLastResult(null)
      toast.error(message)
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <Card className={cn(adminPaneCardClass, 'min-h-0 p-0 lg:col-span-5')}>
      <div className={adminPaneHeaderClass}>Direct import</div>
      <div className={adminPaneScrollBodyClass}>
        <p className="rounded-md border border-amber-200/80 bg-amber-50/80 px-2.5 py-2 text-[11px] text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-100">
          <span className="font-semibold">Direct import only.</span> Valid rows are written to the catalog
          immediately. There is no preview or dry-run API — do not expect a review step before commit.
        </p>

        <p className="mt-3 text-sm text-muted-foreground">
          Upload a CSV or Excel quiz bank matching the Code Quest import schema. Download the template for
          readable headers and sample rows for every supported question type.
        </p>

        <div className="mt-3 space-y-1.5 text-[11px] text-muted-foreground">
          <p>
            <span className="font-semibold text-foreground">Required:</span> Quiz Slug, Order, Question
            Type, Title, Prompt, Explanation
          </p>
          <p>
            <span className="font-semibold text-foreground">Types:</span>{' '}
            {QUIZ_BANK_SUPPORTED_TYPES.join(', ')}
          </p>
          <p>
            <span className="font-semibold text-foreground">Choices:</span> Options (pipe-separated),
            Correct Index
          </p>
          <p>
            <span className="font-semibold text-foreground">Text / code:</span> Answer, Acceptable Answers,
            Expected Output, Code Snippet, Language
          </p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={downloadQuizBankTemplate}>
            <DownloadSimple size={16} className="mr-1.5" />
            Download template
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={isUploading}
          >
            <UploadSimple size={16} className="mr-1.5" />
            {isUploading ? 'Importing…' : 'Direct import .csv / .xlsx'}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(event) => void handleUpload(event)}
          />
        </div>

        {lastError ? (
          <p
            role="alert"
            className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
          >
            {lastError}
          </p>
        ) : null}

        {lastResult ? (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-border dark:bg-muted/30 dark:text-foreground">
            <p className="font-semibold">Last direct import result</p>
            <p className="mt-1">
              Inserted {lastResult.inserted} · Rejected {lastResult.rejected}
            </p>
            {lastResult.errors.length > 0 ? (
              <ul className="mt-2 max-h-32 list-disc space-y-0.5 overflow-auto pl-4 text-[11px] text-muted-foreground">
                {lastResult.errors.slice(0, 12).map((err) => (
                  <li key={`${err.row}-${err.detail}`}>
                    Row {err.row}: {err.detail}
                  </li>
                ))}
                {lastResult.errors.length > 12 ? (
                  <li>…and {lastResult.errors.length - 12} more (see console)</li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  )
}
