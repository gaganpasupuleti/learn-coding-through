/**
 * Faculty quiz-bank template aligned with backend
 * `KNOWN_COLUMNS` + header normalization in `quiz_bank_import.py`.
 */

/** Canonical keys accepted by the import parser (supported fields only). */
export const QUIZ_BANK_CANONICAL_COLUMNS = [
  'quiz_slug',
  'order',
  'question_type',
  'title',
  'prompt',
  'explanation',
  'options',
  'correct_index',
  'answer',
  'acceptable_answers',
  'expected_output',
  'code_snippet',
  'language',
] as const

export type QuizBankCanonicalColumn = (typeof QUIZ_BANK_CANONICAL_COLUMNS)[number]

/** Readable CSV headers — normalize to canonical keys via the same rules as the backend. */
export const QUIZ_BANK_TEMPLATE_HEADERS = [
  'Quiz Slug',
  'Order',
  'Question Type',
  'Title',
  'Prompt',
  'Explanation',
  'Options',
  'Correct Index',
  'Answer',
  'Acceptable Answers',
  'Expected Output',
  'Code Snippet',
  'Language',
] as const

const HEADER_ALIASES: Record<string, QuizBankCanonicalColumn> = {
  quiz: 'quiz_slug',
  slug: 'quiz_slug',
  type: 'question_type',
  question: 'title',
  question_title: 'title',
  text: 'prompt',
  question_prompt: 'prompt',
  correct_answer: 'answer',
  expected: 'expected_output',
  code: 'code_snippet',
}

/** Mirrors backend `_normalize_header` for template verification. */
export function normalizeQuizBankHeader(value: string): string {
  let key = value.trim().toLowerCase().replace(/ /g, '_').replace(/-/g, '_')
  while (key.includes('__')) key = key.replace(/__/g, '_')
  return HEADER_ALIASES[key] ?? key
}

export const QUIZ_BANK_SUPPORTED_TYPES = [
  'mcq',
  'true_false',
  'fill_blank',
  'code_output',
  'sql_query',
  'python_debug',
  'scenario',
] as const

/** Example rows covering each supported question type (valid under import rules). */
export const QUIZ_BANK_TEMPLATE_SAMPLE_ROWS: Record<QuizBankCanonicalColumn, string>[] = [
  {
    quiz_slug: 'sample-foundations',
    order: '1',
    question_type: 'mcq',
    title: 'HTML landmark',
    prompt: 'Which element is the primary page landmark?',
    explanation: 'The main element marks the primary content.',
    options: 'div|main|span|section',
    correct_index: '1',
    answer: '',
    acceptable_answers: '',
    expected_output: '',
    code_snippet: '',
    language: '',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '2',
    question_type: 'true_false',
    title: 'CSS cascade',
    prompt: 'CSS stands for Cascading Style Sheets.',
    explanation: 'True — cascading is part of the name.',
    options: 'True|False',
    correct_index: '0',
    answer: '',
    acceptable_answers: '',
    expected_output: '',
    code_snippet: '',
    language: '',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '3',
    question_type: 'fill_blank',
    title: 'Array length',
    prompt: 'What is len([1, 2, 3]) in Python?',
    explanation: 'Three elements.',
    options: '',
    correct_index: '',
    answer: '3',
    acceptable_answers: '3|three',
    expected_output: '',
    code_snippet: '',
    language: 'python',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '4',
    question_type: 'code_output',
    title: 'Print output',
    prompt: 'What does this print?',
    explanation: 'print outputs the string.',
    options: '',
    correct_index: '',
    answer: '',
    acceptable_answers: '',
    expected_output: 'hello',
    code_snippet: 'print("hello")',
    language: 'python',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '5',
    question_type: 'sql_query',
    title: 'Select all',
    prompt: 'Write SQL to select every column from students.',
    explanation: 'SELECT * FROM students',
    options: '',
    correct_index: '',
    answer: 'SELECT * FROM students',
    acceptable_answers: 'SELECT * FROM students|select * from students',
    expected_output: '',
    code_snippet: '',
    language: 'sql',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '6',
    question_type: 'python_debug',
    title: 'Off-by-one',
    prompt: 'Fix the loop so it prints 0 1 2.',
    explanation: 'range(3) yields 0..2.',
    options: '',
    correct_index: '',
    answer: 'for i in range(3): print(i)',
    acceptable_answers: '',
    expected_output: '',
    code_snippet: 'for i in range(2): print(i)',
    language: 'python',
  },
  {
    quiz_slug: 'sample-foundations',
    order: '7',
    question_type: 'scenario',
    title: 'Deploy choice',
    prompt: 'A hotfix must ship tonight. Best first step?',
    explanation: 'Reproduce, then patch on a short-lived branch.',
    options: 'Rewrite the app|Reproduce the bug|Ignore monitoring|Delete prod',
    correct_index: '1',
    answer: '',
    acceptable_answers: '',
    expected_output: '',
    code_snippet: '',
    language: '',
  },
]

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

export function buildQuizBankTemplateCsv(): string {
  const headerLine = QUIZ_BANK_TEMPLATE_HEADERS.map(csvEscape).join(',')
  const body = QUIZ_BANK_TEMPLATE_SAMPLE_ROWS.map((row) =>
    QUIZ_BANK_CANONICAL_COLUMNS.map((col) => csvEscape(row[col] ?? '')).join(','),
  )
  return [headerLine, ...body].join('\n') + '\n'
}

export const QUIZ_BANK_TEMPLATE_FILENAME = 'codequest-quiz-bank-template.csv'

export function downloadQuizBankTemplate(): void {
  const csv = buildQuizBankTemplateCsv()
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = QUIZ_BANK_TEMPLATE_FILENAME
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
