import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { Progress } from '@/components/ui/progress'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { CodeDisplay } from '@/components/CodeDisplay'
import {
  CatalogQuiz as Quiz,
  CatalogQuizSummary,
  CatalogQuizQuestion as QuizQuestion,
  QuizAttemptSubmitResult,
  fetchCatalogQuizzes,
  fetchCatalogQuiz,
  startCatalogQuizAttempt,
  submitCatalogQuizAttempt,
} from '@/lib/api'
import { logQuizWrongAnswersToMistakesReview } from '@/lib/quiz-mistakes-adapter'
import { applyAttemptShuffle } from '@/lib/quiz-shuffle'
import { ArrowLeft, ArrowRight, CheckCircle, Clock, ListChecks, Lock, XCircle } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { isDemoUser } from '@/lib/auth'
import {
  canAttemptDemoQuiz,
  recordDemoQuizAttempt,
  triggerQuizLockedError,
} from '@/lib/demo-limits'
import {
  CQ_BODY,
  CQ_CARD,
  CQ_CARD_BODY,
  CQ_CHIP,
  CQ_META,
  CQ_METRIC,
  CQ_PAGE_BG,
  CQ_PAGE_CONTAINER,
  CQ_PAGE_PAD,
  CQ_PAGE_TITLE,
  CQ_SECTION_TITLE,
  CQ_STACK_GAP,
} from '@/components/student-dashboard/cq/cqTheme'
import { cn } from '@/lib/utils'

const normalizeText = (value: string) => value.trim().replace(/\r\n/g, '\n')

const getQuestionTypeLabel = (type: QuizQuestion['type']) => {
  switch (type) {
    case 'multiple-choice':
      return 'Multiple Choice'
    case 'true-false':
      return 'True or False'
    case 'code-completion':
      return 'Code Completion'
    case 'code-output':
      return 'Code Output'
    case 'fill-blank':
      return 'Fill in the Blank'
    case 'sql-query':
      return 'SQL Query'
    case 'python-debug':
      return 'Python Debugging'
    case 'scenario':
      return 'Scenario'
  }
}

const isChoiceQuestion = (question: QuizQuestion): question is QuizQuestion & { options: string[]; correctIndex: number } =>
  question.type === 'multiple-choice' ||
  question.type === 'true-false' ||
  (question.type === 'scenario' && Array.isArray(question.options) && question.options.length > 0)

const isTextAnswerQuestion = (
  question: QuizQuestion,
): question is QuizQuestion & { answer: string; acceptableAnswers?: string[] | null } =>
  question.type === 'code-completion' ||
  question.type === 'fill-blank' ||
  question.type === 'sql-query' ||
  question.type === 'python-debug' ||
  (question.type === 'scenario' && (!question.options || question.options.length === 0))

const getLetter = (index: number) => String.fromCharCode(65 + index)

const getCorrectAnswerText = (question: QuizQuestion) => {
  if (isChoiceQuestion(question)) {
    const correctOption = question.options[question.correctIndex]
    return `${getLetter(question.correctIndex)}. ${correctOption}`
  }

  if (isTextAnswerQuestion(question)) {
    return question.answer
  }

  if (question.type === 'code-output') {
    return question.expectedOutput
  }

  return ''
}

const getUserAnswerText = (question: QuizQuestion, answer: string | number | undefined) => {
  if (answer === undefined) {
    return 'No answer provided'
  }

  if (isChoiceQuestion(question)) {
    const selectedIndex = Number(answer)
    const selectedOption = question.options[selectedIndex]

    if (!selectedOption) {
      return 'No answer provided'
    }

    return `${getLetter(selectedIndex)}. ${selectedOption}`
  }

  return String(answer)
}

const getWhyWrongText = (question: QuizQuestion, answer: string | number | undefined) => {
  if (isChoiceQuestion(question)) {
    const userAnswer = getUserAnswerText(question, answer)
    const correctAnswer = getCorrectAnswerText(question)
    return `You selected ${userAnswer}, but the correct choice is ${correctAnswer}. ${question.explanation}`
  }

  if (isTextAnswerQuestion(question)) {
    return `Your answer does not match the expected response. ${question.explanation}`
  }

  if (question.type === 'code-output') {
    return `Your output does not match the exact expected output. ${question.explanation}`
  }

  return question.explanation
}

/** Challenge countdown length (HackerRank-style timer); does not auto-submit when it hits zero. */
const QUIZ_CHALLENGE_SECONDS = 15 * 60

const getWhyRightText = (question: QuizQuestion) => {
  if (isChoiceQuestion(question)) {
    return `${getCorrectAnswerText(question)} is correct because ${question.explanation.charAt(0).toLowerCase()}${question.explanation.slice(1)}`
  }

  return question.explanation
}

interface QuizPageProps {
  /** Quiz IDs that should be shown as locked (demo limit reached). */
  lockedQuizIds?: string[]
  /** Called before a quiz is selected; return false to block selection. */
  onBeforeSelect?: (quizId: string) => boolean
  /** Pre-select a specific quiz by slug on mount. */
  initialQuizId?: string
  /** Called when the user clicks "Finish Quiz" on the last question. */
  onComplete?: (passed: boolean) => void
  /** Override the "back to list" action (e.g. navigate back to roadmap). */
  onBack?: () => void
  /** Compact chrome when embedded inside Assignments. */
  embedded?: boolean
}

export function QuizPage({
  lockedQuizIds = [],
  onBeforeSelect,
  initialQuizId,
  onComplete,
  onBack,
  embedded = false,
}: QuizPageProps = {}) {
  const [quizList, setQuizList] = useState<CatalogQuizSummary[]>([])
  const [quizzesLoading, setQuizzesLoading] = useState(true)
  const [quizListError, setQuizListError] = useState(false)
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(initialQuizId ?? null)
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null)
  const [quizLoading, setQuizLoading] = useState(false)
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0)
  const [draftAnswers, setDraftAnswers] = useState<Record<number, string | number>>({})
  const [submittedAnswers, setSubmittedAnswers] = useState<Record<number, boolean>>({})
  /** Elapsed seconds for the active quiz; starts when the quiz payload is ready (not when the list is shown). Resets per quiz id. */
  const [elapsedSec, setElapsedSec] = useState(0)
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [quizResult, setQuizResult] = useState<QuizAttemptSubmitResult | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const demoMode = isDemoUser()

  useEffect(() => {
    if (!selectedQuiz) {
      setElapsedSec(0)
      return
    }
    setElapsedSec(0)
    const t0 = Date.now()
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - t0) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [selectedQuiz?.id])

  const loadQuizList = useCallback(() => {
    setQuizzesLoading(true)
    setQuizListError(false)
    fetchCatalogQuizzes()
      .then((list) => {
        setQuizList(list)
      })
      .catch(() => {
        setQuizList([])
        setQuizListError(true)
      })
      .finally(() => setQuizzesLoading(false))
  }, [])

  useEffect(() => {
    loadQuizList()
  }, [loadQuizList])

  useEffect(() => {
    if (!selectedQuizId) return
    setQuizLoading(true)
    setQuizResult(null)
    setAttemptId(null)
    Promise.all([fetchCatalogQuiz(selectedQuizId), startCatalogQuizAttempt(selectedQuizId)])
      .then(([quiz, attempt]) => {
        if (attempt) {
          setAttemptId(attempt.attempt_id)
          setSelectedQuiz(applyAttemptShuffle(quiz, attempt))
          return
        }
        setSelectedQuiz(quiz)
      })
      .catch(() => setSelectedQuiz(null))
      .finally(() => setQuizLoading(false))
  }, [selectedQuizId])

  const resetQuizState = () => {
    setCurrentQuestionIndex(0)
    setDraftAnswers({})
    setSubmittedAnswers({})
    setSelectedQuiz(null)
    setAttemptId(null)
    setQuizResult(null)
    setIsSubmitting(false)
  }

  const handleSelectQuiz = (quizId: string) => {
    if (onBeforeSelect && !onBeforeSelect(quizId)) return

    if (demoMode && !canAttemptDemoQuiz(quizId)) {
      triggerQuizLockedError()
      return
    }

    if (demoMode) {
      recordDemoQuizAttempt(quizId)
    }

    resetQuizState()
    setSelectedQuizId(quizId)
  }

  const handleBackToList = () => {
    if (onBack) { onBack(); return }
    resetQuizState()
    setSelectedQuizId(null)
  }

  const evaluateAnswer = (question: QuizQuestion, answer: string | number) => {
    if (isChoiceQuestion(question)) {
      return Number(answer) === question.correctIndex
    }

    if (isTextAnswerQuestion(question)) {
      const normalized = normalizeText(String(answer))
      const acceptableAnswers = question.acceptableAnswers ?? [question.answer]
      return acceptableAnswers.some((option) => normalizeText(option) === normalized)
    }

    if (question.type === 'code-output') {
      return normalizeText(String(answer)) === normalizeText(question.expectedOutput)
    }

    return false
  }

  const handleFinishQuiz = async (quiz: Quiz) => {
    const answers = quiz.questions
      .filter((item) => draftAnswers[item.id] !== undefined)
      .map((item) => ({
        question_id: item.id,
        answer: draftAnswers[item.id],
      }))
    const answeredCorrect = Object.values(submittedAnswers).filter(Boolean).length
    const localPassed = answeredCorrect >= Math.ceil(quiz.questions.length * 0.6)

    if (!attemptId) {
      onComplete?.(localPassed)
      handleBackToList()
      return
    }

    setIsSubmitting(true)
    try {
      const result = await submitCatalogQuizAttempt(attemptId, answers, elapsedSec)
      if (!result) {
        toast.error('Could not save quiz attempt. Showing local score only.')
        onComplete?.(localPassed)
        handleBackToList()
        return
      }
      setQuizResult(result)
      logQuizWrongAnswersToMistakesReview(result.wrong_answers, quiz.title)
      onComplete?.(result.passed)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitAnswer = (question: QuizQuestion) => {
    const answer = draftAnswers[question.id]

    if (answer === undefined || String(answer).trim() === '') {
      toast.error('Pick or type an answer first.')
      return
    }

    if (submittedAnswers[question.id] !== undefined) {
      return
    }

    const isCorrect = evaluateAnswer(question, answer)
    setSubmittedAnswers((prev) => ({ ...prev, [question.id]: isCorrect }))

    if (isCorrect) {
      toast.success('Nice! That is correct.')
    } else {
      toast.error('Not quite. Review the explanation.')
    }
  }

  const handleNext = (quiz: Quiz) => {
    if (currentQuestionIndex < quiz.questions.length - 1) {
      setCurrentQuestionIndex(currentQuestionIndex + 1)
    }
  }

  if (!selectedQuiz) {
    return (
      <div className={cn(embedded ? 'min-h-0' : CQ_PAGE_BG, embedded ? '' : CQ_PAGE_PAD)}>
        <div className={cn(embedded ? 'p-3 sm:p-4' : CQ_PAGE_CONTAINER, 'flex flex-col', CQ_STACK_GAP)}>
          <header className={embedded ? undefined : 'max-w-3xl'}>
            <h1 className={CQ_PAGE_TITLE}>Assessments</h1>
            <p className={cn(CQ_BODY, 'mt-1')}>
              Catalog quizzes from your cohort. Attempts and scores are saved when the API is available.
            </p>
          </header>

          {quizzesLoading || quizLoading ? (
            <div className={cn(CQ_CARD, CQ_CARD_BODY, CQ_META)} role="status" aria-live="polite">
              {quizLoading ? 'Loading quiz…' : 'Loading assessments…'}
            </div>
          ) : quizListError ? (
            <div
              className={cn(CQ_CARD, CQ_CARD_BODY, 'border-rose-200 bg-rose-50/40')}
              role="alert"
            >
              <p className="text-[14px] font-semibold text-[#111827]">Could not load assessments</p>
              <p className={cn(CQ_BODY, 'mt-1')}>Check that the API is running, then retry.</p>
              <Button type="button" onClick={loadQuizList} className="mt-3">
                Retry
              </Button>
            </div>
          ) : quizList.length === 0 ? (
            <div className={cn(CQ_CARD, CQ_CARD_BODY)} role="status">
              <p className="text-[14px] font-semibold text-[#111827]">No assessments published yet</p>
              <p className={cn(CQ_META, 'mt-1')}>Check back when your faculty publishes quizzes.</p>
              <Button type="button" variant="outline" onClick={loadQuizList} className="mt-3">
                Refresh
              </Button>
            </div>
          ) : (
            <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
              {quizList.map((quiz) => {
                const isLockedByProps = lockedQuizIds.includes(quiz.id)
                const isLockedByDemo = demoMode && !canAttemptDemoQuiz(quiz.id)
                const isLocked = isLockedByProps || isLockedByDemo
                return (
                  <li key={quiz.id}>
                    <div
                      className={cn(
                        CQ_CARD,
                        CQ_CARD_BODY,
                        'relative flex h-full flex-col gap-3',
                        isLocked && 'opacity-70',
                      )}
                    >
                      {isLocked && (
                        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg bg-white/70 px-4 text-center backdrop-blur-[1px]">
                          <Lock size={18} className="text-[#6B7280]" />
                          <p className={CQ_META}>Demo limit reached. Upgrade for full access.</p>
                        </div>
                      )}
                      <div className="min-w-0 space-y-1">
                        <h2 className="text-[15px] font-semibold text-[#111827]">{quiz.title}</h2>
                        <p className={cn(CQ_META, 'line-clamp-2')}>{quiz.description}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className={cn(CQ_CHIP, 'bg-zinc-100 text-zinc-700')}>
                          {quiz.difficulty}
                        </span>
                        <span className={cn(CQ_CHIP, 'bg-sky-50 text-sky-800')}>
                          {quiz.estimatedTime}
                        </span>
                        <span className={cn(CQ_CHIP, 'bg-amber-50 text-amber-900')}>
                          {quiz.questionCount} questions
                        </span>
                      </div>
                      <Button
                        className="mt-auto w-full bg-[#2563EB] hover:bg-[#1D4ED8]"
                        onClick={() => handleSelectQuiz(quiz.id)}
                        disabled={isLocked}
                      >
                        {isLocked ? (
                          <>
                            <Lock size={16} className="mr-2" />
                            Locked
                          </>
                        ) : (
                          <>
                            Start assessment
                            <ArrowRight className="ml-2" size={18} weight="bold" />
                          </>
                        )}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    )
  }

  if (quizResult) {
    return (
      <div className={cn(embedded ? 'min-h-0' : CQ_PAGE_BG, embedded ? '' : CQ_PAGE_PAD)}>
        <div className={cn(embedded ? 'p-3 sm:p-4' : CQ_PAGE_CONTAINER, 'mx-auto max-w-3xl')}>
          <div className={cn(CQ_CARD, CQ_CARD_BODY, 'flex flex-col gap-4')}>
            <div className="text-center space-y-1">
              <h1 className={CQ_PAGE_TITLE}>Assessment result</h1>
              <p className={CQ_META}>{selectedQuiz.title}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">Score</p>
                <p className={CQ_METRIC}>{quizResult.score}%</p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">Correct</p>
                <p className={CQ_METRIC}>
                  {quizResult.correct_count}/{quizResult.total_questions}
                </p>
              </div>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-center">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">Time</p>
                <p className={CQ_METRIC}>{quizResult.time_taken_seconds}s</p>
              </div>
            </div>
            <div className="text-center">
              <span
                className={cn(
                  CQ_CHIP,
                  quizResult.passed ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800',
                )}
              >
                {quizResult.passed ? 'Passed' : 'Keep practicing'}
              </span>
            </div>
            {quizResult.wrong_answers.length > 0 ? (
              <div className="space-y-2">
                <h2 className={CQ_SECTION_TITLE}>Wrong answers saved to Mistakes Review</h2>
                <ul className="space-y-2">
                  {quizResult.wrong_answers.map((item) => (
                    <li
                      key={item.question_id}
                      className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-[13px]"
                    >
                      <p className="font-semibold text-rose-900">{item.title}</p>
                      <p className="mt-1 text-rose-800">
                        Your answer: {item.user_answer} · Correct: {item.correct_answer}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Button className="w-full bg-[#2563EB] hover:bg-[#1D4ED8]" onClick={handleBackToList}>
              Back to assessments
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const question = selectedQuiz.questions[currentQuestionIndex]
  const isSubmitted = submittedAnswers[question.id] !== undefined
  const isCorrect = submittedAnswers[question.id] === true
  const answeredCount = Object.keys(submittedAnswers).length
  const correctCount = Object.values(submittedAnswers).filter(Boolean).length
  const progressValue = (answeredCount / selectedQuiz.questions.length) * 100
  const draftAnswer = draftAnswers[question.id]
  const isLastQuestion = currentQuestionIndex === selectedQuiz.questions.length - 1
  const remainingSec = Math.max(0, QUIZ_CHALLENGE_SECONDS - elapsedSec)
  const challengeTimeLabel = `${String(Math.floor(remainingSec / 60)).padStart(2, '0')}:${String(remainingSec % 60).padStart(2, '0')}`

  return (
    <div className={cn(embedded ? 'min-h-0 flex-1' : CQ_PAGE_BG, 'flex min-h-0 flex-col')}>
      <header className="sticky top-0 z-30 shrink-0 border-b border-[#E5E7EB] bg-[#F4F5F7]/95 backdrop-blur-md">
        <div className="mx-auto w-full max-w-6xl space-y-3 px-3 py-3 sm:px-4 md:px-5">
          <div className="flex flex-wrap items-center gap-3 justify-between">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Button variant="ghost" size="sm" onClick={handleBackToList} className="shrink-0 hover:bg-zinc-100 -ml-2">
                <ArrowLeft className="mr-1" size={18} />
                <span className="hidden sm:inline">Back</span>
              </Button>
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-semibold tracking-normal text-[#111827] md:text-[16px]">
                  {selectedQuiz.title}
                </h1>
                <p className={cn(CQ_META, 'truncate md:max-w-md')}>{selectedQuiz.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
              <span className={cn(CQ_CHIP, 'bg-amber-50 text-amber-900')}>Challenge</span>
              <span className={cn(CQ_CHIP, 'bg-zinc-100 text-zinc-700 tabular-nums')}>
                Q{currentQuestionIndex + 1} / {selectedQuiz.questions.length}
              </span>
              <span
                className={cn(CQ_CHIP, 'inline-flex items-center gap-1 border border-[#E5E7EB] bg-white tabular-nums')}
                title="Time remaining for this attempt (optional pacing aid; quiz does not auto-submit)."
              >
                <Clock size={14} weight="duotone" className="opacity-80" />
                {challengeTimeLabel}
              </span>
              <span className={cn(CQ_CHIP, 'hidden bg-sky-50 text-sky-800 md:inline-flex')}>
                {correctCount}/{selectedQuiz.questions.length} correct
              </span>
              <span className={cn(CQ_CHIP, 'hidden bg-zinc-100 text-zinc-700 md:inline-flex')}>
                {answeredCount} answered
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progress</span>
              <span className="tabular-nums">{Math.round(progressValue)}%</span>
            </div>
            <Progress value={progressValue} className="h-2" />
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 md:px-6 py-6 max-w-6xl space-y-5">
        <div className="flex flex-wrap gap-2 overflow-x-auto pb-1">
          {selectedQuiz.questions.map((item, index) => {
            const submitted = submittedAnswers[item.id] !== undefined
            const isCurrent = index === currentQuestionIndex
            const isCorrectAnswer = submittedAnswers[item.id] === true

            return (
              <Badge
                key={item.id}
                variant={isCurrent ? 'default' : 'secondary'}
                className={`px-3 py-2 text-sm transition-all cursor-pointer shrink-0 ${
                  isCurrent
                    ? 'bg-accent text-accent-foreground scale-105'
                    : submitted
                      ? isCorrectAnswer
                        ? 'bg-emerald-500/15 text-emerald-700'
                        : 'bg-rose-500/15 text-rose-700'
                      : 'bg-secondary'
                }`}
                onClick={() => setCurrentQuestionIndex(index)}
              >
                Q{item.id}
              </Badge>
            )
          })}
        </div>

        <Card className="border-2 animate-slide-in-right overflow-hidden">
          <div className="grid md:grid-cols-2 md:divide-x md:divide-border">
            {/* Stem: prompt, type, reference code */}
            <div className="p-6 md:p-8 space-y-5 md:pr-8 bg-muted/10">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center text-primary shrink-0">
                  <ListChecks size={20} weight="duotone" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                    Question {currentQuestionIndex + 1} of {selectedQuiz.questions.length}
                  </div>
                  <h2 className="text-xl md:text-2xl font-bold leading-snug">{question.title}</h2>
                </div>
              </div>
              <Separator className="md:hidden" />
              <div className="space-y-3">
                <Badge variant="outline" className="px-3 py-1">
                  {getQuestionTypeLabel(question.type)}
                </Badge>
                <p className="text-base md:text-lg leading-relaxed text-foreground">{question.prompt}</p>
              </div>
              {question.code ? (
                <CodeDisplay
                  code={question.code}
                  language={question.language ?? 'javascript'}
                  title="Code"
                  maxHeight="280px"
                />
              ) : null}
            </div>

            {/* Answer controls + feedback */}
            <div className="p-6 md:p-8 space-y-5 md:pl-8">
              {isChoiceQuestion(question) ? (
                <div className="grid gap-3">
                  {question.options.map((option, index) => {
                    const isSelected = draftAnswer === index
                    const isCorrectOption = index === question.correctIndex
                    return (
                      <Button
                        key={option}
                        variant={isSelected ? 'default' : 'outline'}
                        className={`justify-start text-left h-auto py-3 ${
                          isSubmitted && isCorrectOption ? 'ring-2 ring-emerald-500/40' : ''
                        }`}
                        onClick={() =>
                          setDraftAnswers((prev) => ({
                            ...prev,
                            [question.id]: index,
                          }))
                        }
                        disabled={isSubmitted}
                      >
                        <span className="mr-3 text-xs font-semibold text-muted-foreground">
                          {getLetter(index)}
                        </span>
                        {option}
                      </Button>
                    )
                  })}
                </div>
              ) : null}

              {isTextAnswerQuestion(question) ? (
                <div className="space-y-2">
                  <Input
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(event) =>
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [question.id]: event.target.value,
                      }))
                    }
                    placeholder={
                      question.type === 'sql-query'
                        ? 'Type your SQL query'
                        : question.type === 'python-debug'
                          ? 'Type the corrected Python line'
                          : question.type === 'fill-blank'
                            ? 'Fill in the blank'
                            : 'Type the missing line'
                    }
                    disabled={isSubmitted}
                  />
                  <p className="text-sm text-muted-foreground">Keep the answer short and exact.</p>
                </div>
              ) : null}

              {question.type === 'code-output' ? (
                <div className="space-y-2">
                  <Textarea
                    value={typeof draftAnswer === 'string' ? draftAnswer : ''}
                    onChange={(event) =>
                      setDraftAnswers((prev) => ({
                        ...prev,
                        [question.id]: event.target.value,
                      }))
                    }
                    placeholder="Type the exact output"
                    rows={4}
                    disabled={isSubmitted}
                  />
                  <p className="text-sm text-muted-foreground">
                    Match the output exactly, including line breaks if any.
                  </p>
                </div>
              ) : null}

              {isSubmitted && (
                <div
                  className={`rounded-lg border-2 p-4 ${
                    isCorrect
                      ? 'border-emerald-300 bg-emerald-500/10'
                      : 'border-rose-300 bg-rose-500/10'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {isCorrect ? (
                      <CheckCircle size={20} weight="fill" className="text-emerald-600" />
                    ) : (
                      <XCircle size={20} weight="fill" className="text-rose-600" />
                    )}
                    {isCorrect ? 'Correct!' : 'Not quite.'}
                  </div>
                  <p className="text-sm text-muted-foreground mt-2">{question.explanation}</p>

                  {!isCorrect && (
                    <div className="mt-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-md border border-rose-300 bg-rose-500/10 p-3">
                          <div className="text-xs font-semibold text-rose-700">Your answer</div>
                          {question.type === 'code-output' || isTextAnswerQuestion(question) ? (
                            <pre className="mt-2 whitespace-pre-wrap text-sm text-rose-900">
                              {getUserAnswerText(question, draftAnswer)}
                            </pre>
                          ) : (
                            <p className="mt-2 text-sm text-rose-900">
                              {getUserAnswerText(question, draftAnswer)}
                            </p>
                          )}
                        </div>

                        <div className="rounded-md border border-emerald-300 bg-emerald-500/10 p-3">
                          <div className="text-xs font-semibold text-emerald-700">Correct answer</div>
                          {question.type === 'code-output' || isTextAnswerQuestion(question) ? (
                            <pre className="mt-2 whitespace-pre-wrap text-sm text-emerald-900">
                              {getCorrectAnswerText(question)}
                            </pre>
                          ) : (
                            <p className="mt-2 text-sm text-emerald-900">
                              {getCorrectAnswerText(question)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {!isCorrect && (
                      <div className="rounded-md border border-rose-300 bg-rose-500/10 p-3">
                        <div className="text-xs font-semibold text-rose-700">Why this answer is wrong</div>
                        <p className="mt-2 text-sm text-rose-900">
                          {getWhyWrongText(question, draftAnswer)}
                        </p>
                      </div>
                    )}

                    <div className="rounded-md border border-emerald-300 bg-emerald-500/10 p-3">
                      <div className="text-xs font-semibold text-emerald-700">Why the correct answer is right</div>
                      <p className="mt-2 text-sm text-emerald-900">
                        {getWhyRightText(question)}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <Separator />

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
                <Button
                  variant="outline"
                  onClick={() => handleSubmitAnswer(question)}
                  disabled={isSubmitted}
                  className="w-full sm:w-auto"
                >
                  Check Answer
                </Button>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-stretch sm:justify-end">
                  {!isLastQuestion ? (
                    <Button
                      onClick={() => handleNext(selectedQuiz)}
                      disabled={currentQuestionIndex >= selectedQuiz.questions.length - 1}
                      className="flex-1 sm:flex-initial"
                    >
                      Next Question
                      <ArrowRight className="ml-2" size={16} />
                    </Button>
                  ) : (
                    <Button
                      onClick={() => void handleFinishQuiz(selectedQuiz)}
                      disabled={isSubmitting}
                      className="bg-primary hover:bg-primary/90 flex-1 sm:flex-initial"
                    >
                      {isSubmitting ? 'Submitting…' : 'Finish Quiz'}
                      <ArrowRight className="ml-2" size={16} />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
