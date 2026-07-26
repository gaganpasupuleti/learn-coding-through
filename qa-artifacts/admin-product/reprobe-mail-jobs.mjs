import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const PRIMARY = path.resolve(ROOT, '../learn-coding-through')
const API = 'http://127.0.0.1:8000'

function readEnv(filePath) {
  const out = {}
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue
    const i = line.indexOf('=')
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return out
}

function maskEmail(email) {
  return String(email || '').replace(/(.{1}).+(@.+)/, '$1***$2')
}

const envPath = fs.existsSync(path.join(ROOT, 'backend', '.env'))
  ? path.join(ROOT, 'backend', '.env')
  : path.join(PRIMARY, 'backend', '.env')
const env = readEnv(envPath)

const login = await (
  await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: env.BOOTSTRAP_ADMIN_EMAIL,
      password: env.BOOTSTRAP_ADMIN_PASSWORD,
    }),
  })
).json()
const token = login.access_token
const key = env.ADMIN_JOB_KEY

const email = `test.merge.mail.${Date.now()}@example.com`
const createRes = await fetch(`${API}/api/v1/admin/students`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email,
    full_name: 'TEST Mail DryRun Student',
    password: 'TestPass123!',
    role: 'student',
    is_active: true,
  }),
})
const create = await createRes.json()

const dryRes = await fetch(`${API}/api/admin/jobs/send-digest`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Admin-Key': key },
  body: JSON.stringify({
    jobIds: [],
    searchTerm: 'python developer',
    location: 'India',
    subjectOverride: 'TEST DryRun Active',
    introMessage: 'dry',
    maxJobs: 2,
    mode: 'dry_run',
    recipientEmails: [email],
  }),
})
const dry = await dryRes.json()

const catalog = await (await fetch(`${API}/api/v1/quiz/catalog`)).json()
const review = await (
  await fetch(`${API}/api/admin/jobs/enrichment/review`, {
    headers: { 'X-Admin-Key': key },
  })
).json()
const rows = Array.isArray(review.rows) ? review.rows : []
let detail = null
let detailId = null
if (rows[0]) {
  detailId = rows[0].job_id || rows[0].jobId || rows[0].id
  if (detailId) {
    const dRes = await fetch(`${API}/api/admin/jobs/enrichment/${encodeURIComponent(detailId)}`, {
      headers: { 'X-Admin-Key': key },
    })
    detail = { status: dRes.status, body: await dRes.json() }
  }
}

// also try latestJobs from stats for one row/detail
const stats = await (
  await fetch(`${API}/api/admin/jobs/stats`, { headers: { 'X-Admin-Key': key } })
).json()
const latest = Array.isArray(stats.latestJobs) ? stats.latestJobs[0] : null

const del = await fetch(`${API}/api/v1/admin/students/${create.id}`, {
  method: 'DELETE',
  headers: { Authorization: `Bearer ${token}` },
})

const proofsPath = path.join(__dirname, 'MERGE_PROOFS.json')
const proofs = JSON.parse(fs.readFileSync(proofsPath, 'utf8'))
proofs.mailing.dryRunActiveStudent = {
  status: dryRes.status,
  maskedRecipient: maskEmail(email),
  mode: dry.mode,
  message: dry.message,
  recipientCount: dry.recipientCount,
  sentCount: dry.sentCount,
  failedCount: dry.failedCount,
}
proofs.assessmentImport.catalogIsArray = Array.isArray(catalog)
proofs.assessmentImport.catalogTopKeys =
  catalog && typeof catalog === 'object' && !Array.isArray(catalog)
    ? Object.keys(catalog).slice(0, 12)
    : []
const arr = Array.isArray(catalog)
  ? catalog
  : catalog?.items || catalog?.quizzes || catalog?.data || []
proofs.assessmentImport.catalogLen = Array.isArray(arr) ? arr.length : null
proofs.assessmentImport.slugMatch =
  Array.isArray(arr) && arr.some((q) => String(q.slug || '').startsWith('test-merge-readiness-'))
proofs.jobs.review.rowCount = rows.length
proofs.jobs.review.sampleKeys = rows[0] ? Object.keys(rows[0]).slice(0, 12) : []
proofs.jobs.oneRowFromStats = latest
  ? {
      keys: Object.keys(latest).slice(0, 12),
      hasTitle: Boolean(latest.title || latest.job_title),
      // intentionally omit company/source internals
    }
  : null
proofs.jobs.detail = detail
  ? {
      status: detail.status,
      ok: detail.status >= 200 && detail.status < 300,
      keys: detail.body && typeof detail.body === 'object' ? Object.keys(detail.body).slice(0, 15) : [],
      idMasked: detailId ? String(detailId).slice(0, 8) + '…' : null,
    }
  : { note: 'no enrichment detail row; stats.latestJobs used for one-row proof' }
proofs.cleanup.push({
  studentMailProbe: `id#${create.id}`,
  deleteStatus: del.status,
  note: del.ok ? 'deleted' : 'delete failed',
})
fs.writeFileSync(proofsPath, JSON.stringify(proofs, null, 2))
console.log(
  JSON.stringify(
    {
      dryRun: proofs.mailing.dryRunActiveStudent,
      catalogLen: proofs.assessmentImport.catalogLen,
      slugMatch: proofs.assessmentImport.slugMatch,
      reviewRows: rows.length,
      latestJobKeys: proofs.jobs.oneRowFromStats?.keys || null,
      detail: proofs.jobs.detail,
      studentDeleted: del.status,
    },
    null,
    2,
  ),
)
