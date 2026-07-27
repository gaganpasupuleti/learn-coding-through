import { useCallback, useEffect, useMemo, useState } from 'react'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

import { useAdminWorkspaceContext } from '../AdminWorkspaceContext'
import { adminCountClass, adminPageEyebrowClass, adminPageSubtitleClass, adminPageTitleClass, adminSectionRootClass, adminToolbarClass } from '../views/dashboardPolish'

import {
  assessmentApi,
  AssessmentApiError,
  type AssessmentQuizListItem,
} from './assessmentApi'
import { AssignmentsTab } from './AssignmentsTab'
import {
  ASSESSMENT_TAB_IDS,
  ASSESSMENT_TAB_LABELS,
  facultyApiMessage,
  filterQuizLibrary,
  type AssessmentTabId,
} from './assessmentsModel'
import { LibraryTab } from './LibraryTab'
import { QuestionsTab } from './QuestionsTab'
import { UploadTab } from './UploadTab'

export function AssessmentsWorkspace() {
  const { search } = useAdminWorkspaceContext()
  const [tab, setTab] = useState<AssessmentTabId>('library')
  const [rows, setRows] = useState<AssessmentQuizListItem[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [selectedQuizCode, setSelectedQuizCode] = useState<string | null>(null)

  const loadLibrary = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    setUnavailable(false)
    try {
      const quizzes = await assessmentApi.listQuizzes()
      setRows(quizzes)
      setSelectedQuizCode((current) => {
        if (current && quizzes.some((q) => q.quiz_code === current)) return current
        return quizzes[0]?.quiz_code ?? null
      })
    } catch (err) {
      setRows([])
      const message = facultyApiMessage(err, 'Failed to load assessments.')
      setError(message)
      setUnavailable(
        err instanceof AssessmentApiError
          ? err.unavailable
          : /unavailable|failed to fetch|network/i.test(message),
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadLibrary()
  }, [loadLibrary])

  const visibleRows = useMemo(() => filterQuizLibrary(rows, search), [rows, search])

  const openQuestions = (quizCode: string) => {
    setSelectedQuizCode(quizCode)
    setTab('questions')
  }

  return (
    <div className={adminSectionRootClass}>
      <div className={adminToolbarClass}>
        <div className="min-w-0">
          <p className={adminPageEyebrowClass}>Content and careers</p>
          <h2 className={adminPageTitleClass}>Assessments</h2>
          <p className={adminPageSubtitleClass}>
            Quiz library, questions, guarded upload, and batch assignments
          </p>
        </div>
        <p className="text-[10px] text-[#6B7280]">
          <span className={adminCountClass}>{visibleRows.length}</span>
          {search.trim() ? ` matching · ${rows.length} total` : ' quizzes'}
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => {
          if ((ASSESSMENT_TAB_IDS as readonly string[]).includes(value)) {
            setTab(value as AssessmentTabId)
          }
        }}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden"
      >
        <TabsList aria-label="Assessment sections" className="h-auto w-full flex-wrap justify-start">
          {ASSESSMENT_TAB_IDS.map((id) => (
            <TabsTrigger key={id} value={id} className="text-[11px]">
              {ASSESSMENT_TAB_LABELS[id]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="library" className="mt-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden">
          <LibraryTab
            rows={visibleRows}
            selectedQuizCode={selectedQuizCode}
            isLoading={isLoading}
            error={error}
            unavailable={unavailable}
            onSelect={setSelectedQuizCode}
            onRefresh={() => void loadLibrary()}
            onOpenQuestions={openQuestions}
          />
        </TabsContent>

        <TabsContent value="questions" className="mt-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden">
          <QuestionsTab quizCode={selectedQuizCode} />
        </TabsContent>

        <TabsContent value="upload" className="mt-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden">
          <UploadTab onCommitted={() => void loadLibrary()} />
        </TabsContent>

        <TabsContent
          value="assignments"
          className="mt-0 min-h-0 flex-1 overflow-hidden data-[state=inactive]:hidden"
        >
          <AssignmentsTab preferredQuizCode={selectedQuizCode} workspaceSearch={search} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
