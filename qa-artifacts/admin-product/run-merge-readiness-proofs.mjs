/**
 * Merge-readiness API proofs for Phase 31 Admin product (PR #117).
 * Never prints secrets/passwords/raw emails. Writes MERGE_PROOFS.json.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const PRIMARY = path.resolve(ROOT, '../learn-coding-through')
const API = process.env.CQ_API_BASE || 'http://127.0.0.1:8000'
const OUT = path.join(__dirname, 'MERGE_PROOFS.json')

function maskEmail(email) {
  return String(email || '').replace(/(.{1}).+(@.+)/, '$1***$2')
}

function maskId(id) {
  return `id#${id}`
}

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {}
  const out = {}
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    if (!line || line.trim().startsWith('#')) continue
    const i = line.indexOf('=')
    if (i < 0) continue
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return out
}

async function api(pathname, { method = 'GET', token, adminKey, body, formData, headers = {} } = {}) {
  const h = { ...headers }
  if (token) h.Authorization = `Bearer ${token}`
  if (adminKey) h['X-Admin-Key'] = adminKey
  let payload = body
  if (formData) {
    payload = formData
  } else if (body != null) {
    h['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(`${API}${pathname}`, { method, headers: h, body: payload })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = { raw: text.slice(0, 400) }
  }
  return { status: res.status, ok: res.ok, json }
}

function findBootstrap() {
  const candidates = [
    path.join(ROOT, 'backend', '.env'),
    path.join(PRIMARY, 'backend', '.env'),
  ]
  for (const p of candidates) {
    const env = readEnvFile(p)
    if (env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD) {
      return {
        email: env.BOOTSTRAP_ADMIN_EMAIL,
        password: env.BOOTSTRAP_ADMIN_PASSWORD,
        adminJobKey: env.ADMIN_JOB_KEY || '',
        jobMailEnabled: String(env.JOB_MAIL_ENABLED || '').toLowerCase(),
        jobMailTestRecipient: env.JOB_MAIL_TEST_RECIPIENT || '',
        envPath: p.replace(ROOT, 'worktree').replace(PRIMARY, 'primary'),
      }
    }
  }
  throw new Error('Bootstrap admin credentials not found in backend/.env')
}

async function main() {
  const report = {
    api: API,
    startedAt: new Date().toISOString(),
    studentWrite: null,
    assessmentImport: null,
    mailing: null,
    jobs: null,
    failures: [],
    cleanup: [],
  }

  const boot = findBootstrap()
  report.bootstrapAdminMasked = maskEmail(boot.email)
  report.adminJobKeyPresent = Boolean(boot.adminJobKey)
  report.jobMailEnabled = boot.jobMailEnabled || '(unset)'
  report.jobMailTestRecipientConfigured = Boolean(boot.jobMailTestRecipient)

  const login = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { email: boot.email, password: boot.password },
  })
  if (!login.ok || !login.json?.access_token) {
    report.failures.push(`admin login failed status=${login.status}`)
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
    console.log(JSON.stringify({ ok: false, failures: report.failures }, null, 2))
    process.exit(1)
  }
  const token = login.json.access_token
  const me = await api('/api/v1/auth/me', { token })
  report.adminRole = me.json?.role
  report.adminIdMasked = maskId(me.json?.id)

  // Persist smoke creds for UI harness (gitignored pattern expected)
  const smokePath = path.join(__dirname, '.smoke-admin.json')
  fs.writeFileSync(
    smokePath,
    JSON.stringify({ access_token: token, email: boot.email, role: me.json?.role }, null, 2),
  )
  report.smokeAdminWritten = true

  // --- Students write proof ---
  const testEmail = `test.merge.readiness.${Date.now()}@example.com`
  const create = await api('/api/v1/admin/students', {
    method: 'POST',
    token,
    body: {
      email: testEmail,
      full_name: 'TEST Merge Readiness Student',
      password: 'TestPass123!',
      role: 'student',
      cohort_name: 'TEST-ORIGINAL-COHORT',
      batch_name: 'TEST-BATCH',
      is_active: true,
    },
  })
  if (!create.ok) {
    report.failures.push(`create TEST student failed status=${create.status} detail=${JSON.stringify(create.json?.detail || create.json)}`)
  } else {
    const sid = create.json.id
    const original = create.json.cohort_name
    const updatedName = 'TEST-UPDATED-COHORT'
    const patch = await api(`/api/v1/admin/students/${sid}`, {
      method: 'PATCH',
      token,
      body: { cohort_name: updatedName },
    })
    const reload1 = await api(`/api/v1/admin/students/${sid}`, { token })
    const restore = await api(`/api/v1/admin/students/${sid}`, {
      method: 'PATCH',
      token,
      body: { cohort_name: original },
    })
    const reload2 = await api(`/api/v1/admin/students/${sid}`, { token })
    const invalid = await api(`/api/v1/admin/students/${sid}`, {
      method: 'PATCH',
      token,
      body: { full_name: 'x' },
    })
    report.studentWrite = {
      maskedId: maskId(sid),
      maskedEmail: maskEmail(testEmail),
      field: 'cohort_name',
      original,
      updatedApiStatus: patch.status,
      afterReload: reload1.json?.cohort_name,
      restoreApiStatus: restore.status,
      restoredReload: reload2.json?.cohort_name,
      validationFailureStatus: invalid.status,
      validationFailureMessage: invalid.json?.detail || invalid.json,
      persistOk:
        patch.ok &&
        reload1.json?.cohort_name === updatedName &&
        restore.ok &&
        reload2.json?.cohort_name === original,
      validationFailedAsExpected: invalid.status === 422 || invalid.status === 400,
    }
    if (!report.studentWrite.persistOk) report.failures.push('student write persist/restore failed')
    if (!report.studentWrite.validationFailedAsExpected) {
      report.failures.push(`expected validation failure, got ${invalid.status}`)
    }

    // Cleanup: deactivate TEST student (delete if available)
    const del = await api(`/api/v1/admin/students/${sid}`, { method: 'DELETE', token })
    report.cleanup.push({
      student: maskId(sid),
      deleteStatus: del.status,
      note: del.ok ? 'deleted' : 'delete failed — left TEST-prefixed inactive attempt',
    })
    if (!del.ok) {
      await api(`/api/v1/admin/students/${sid}`, {
        method: 'PATCH',
        token,
        body: { is_active: false, cohort_name: 'TEST-CLEANUP-INACTIVE' },
      })
    }
  }

  // --- Assessment import (direct-only) ---
  const quizSlug = `test-merge-readiness-${Date.now()}`
  const validCsv = [
    'Quiz Slug,Order,Question Type,Title,Prompt,Explanation,Options,Correct Index,Answer,Acceptable Answers,Expected Output,Code Snippet,Language',
    `${quizSlug},1,mcq,TEST MR Q1,Which is 2+2?,Four.,1|2|3|4,3,,,,,`,
    `${quizSlug},2,true_false,TEST MR Q2,Sky is blue.,True statement.,True|False,0,,,,,`,
  ].join('\n')
  const invalidCsv = [
    'Quiz Slug,Order,Question Type,Title,Prompt,Explanation,Options,Correct Index,Answer,Acceptable Answers,Expected Output,Code Snippet,Language',
    `${quizSlug}-bad,1,mcq,Bad row,Missing options?,No options provided.,,, ,,,,,`,
    `,2,mcq,Missing slug,Prompt,Explain,a|b,0,,,,,`,
  ].join('\n')

  const catalogBefore = await api('/api/v1/quiz/catalog', { token })
  const beforeCount = Array.isArray(catalogBefore.json) ? catalogBefore.json.length : null

  async function importCsv(name, csv) {
    const fd = new FormData()
    fd.append('file', new Blob([csv], { type: 'text/csv' }), name)
    return api('/api/v1/admin/quiz-bank/import', { method: 'POST', token, formData: fd })
  }

  const validImport = await importCsv(`${quizSlug}-valid.csv`, validCsv)
  const invalidImport = await importCsv(`${quizSlug}-invalid.csv`, invalidCsv)
  const catalogAfter = await api('/api/v1/quiz/catalog', { token })
  const afterCount = Array.isArray(catalogAfter.json) ? catalogAfter.json.length : null
  const found = Array.isArray(catalogAfter.json)
    ? catalogAfter.json.find((q) => q.slug === quizSlug)
    : null

  report.assessmentImport = {
    contract: 'POST /api/v1/admin/quiz-bank/import — direct insert (no preview endpoint)',
    catalogCountBefore: beforeCount,
    catalogCountAfter: afterCount,
    valid: {
      status: validImport.status,
      inserted: validImport.json?.inserted,
      rejected: validImport.json?.rejected,
      errors: validImport.json?.errors || [],
    },
    invalid: {
      status: invalidImport.status,
      inserted: invalidImport.json?.inserted,
      rejected: invalidImport.json?.rejected,
      errors: (invalidImport.json?.errors || []).slice(0, 5),
    },
    quizSlugCreated: quizSlug,
    quizFoundInCatalog: Boolean(found),
    skippedField: 'not returned by API (inserted/rejected only)',
    cleanup: 'No admin delete-quiz endpoint — left TEST-prefixed slug; document residual',
  }
  if (!validImport.ok || validImport.json?.inserted !== 2) {
    report.failures.push(`valid quiz import unexpected: status=${validImport.status} body=${JSON.stringify(validImport.json)}`)
  }
  if (!invalidImport.ok || !(invalidImport.json?.rejected >= 1)) {
    report.failures.push(`invalid quiz import unexpected: status=${invalidImport.status} body=${JSON.stringify(invalidImport.json)}`)
  }
  report.cleanup.push({
    quizSlug,
    note: 'No safe delete API; TEST-prefixed slug retained in catalog',
  })

  // --- Mailing ---
  const mail = {
    keyGate: boot.adminJobKey ? 'ADMIN_JOB_KEY present locally' : 'ADMIN_JOB_KEY missing',
    liveBackendGate: 'JOB_MAIL_ENABLED must be true for live; currently unset/false',
    jobMailEnabled: boot.jobMailEnabled || '(unset)',
    preview: null,
    dryRun: null,
    testSend: null,
    liveProbe: null,
  }
  if (!boot.adminJobKey) {
    mail.note = 'Cannot exercise mail/jobs key routes without ADMIN_JOB_KEY'
    report.failures.push('ADMIN_JOB_KEY missing — mailing/jobs key paths untested')
  } else {
    const preview = await api('/api/admin/jobs/email-preview', {
      method: 'POST',
      adminKey: boot.adminJobKey,
      body: {
        jobIds: [],
        searchTerm: 'python developer',
        location: 'India',
        subjectOverride: 'TEST Merge Readiness Preview',
        introMessage: 'Controlled merge-readiness preview only.',
        maxJobs: 3,
      },
    })
    mail.preview = {
      status: preview.status,
      ok: preview.ok,
      subject: preview.json?.subject,
      jobCount: preview.json?.jobCount,
      hasHtml: Boolean(preview.json?.html),
      hasPlain: Boolean(preview.json?.text || preview.json?.plain || preview.json?.plainText),
      htmlLen: preview.json?.html ? String(preview.json.html).length : 0,
      error: preview.ok ? null : preview.json?.detail || preview.json,
    }

    // Controlled dry-run: use TEST student email if still known, else empty selection expected fail
    const dry = await api('/api/admin/jobs/send-digest', {
      method: 'POST',
      adminKey: boot.adminJobKey,
      body: {
        jobIds: [],
        searchTerm: 'python developer',
        location: 'India',
        subjectOverride: 'TEST Merge Readiness DryRun',
        introMessage: 'Dry run only',
        maxJobs: 3,
        mode: 'dry_run',
        recipientEmails: [testEmail],
      },
    })
    mail.dryRun = {
      status: dry.status,
      ok: dry.ok,
      mode: dry.json?.mode,
      message: dry.json?.message,
      recipientCount: dry.json?.recipientCount,
      sentCount: dry.json?.sentCount,
      failedCount: dry.json?.failedCount,
      error: dry.ok ? null : dry.json?.detail || dry.json,
    }

    const testRecipient = boot.jobMailTestRecipient || `test.mail.${Date.now()}@example.com`
    const testSend = await api('/api/admin/jobs/send-digest', {
      method: 'POST',
      adminKey: boot.adminJobKey,
      body: {
        jobIds: [],
        searchTerm: 'python developer',
        location: 'India',
        subjectOverride: 'TEST Merge Readiness TestSend',
        introMessage: 'Test send probe',
        maxJobs: 1,
        mode: 'test',
        testEmail: testRecipient,
      },
    })
    mail.testSend = {
      status: testSend.status,
      ok: testSend.ok,
      maskedRecipient: maskEmail(testRecipient),
      mode: testSend.json?.mode,
      message: testSend.json?.message,
      sentCount: testSend.json?.sentCount,
      failedCount: testSend.json?.failedCount,
      error: testSend.ok ? null : testSend.json?.detail || testSend.json,
      providerConfigured: false,
      note: 'No SMTP/BREVO/RESEND/SENDGRID in local .env — expect provider failure or noop',
    }

    const live = await api('/api/admin/jobs/send-digest', {
      method: 'POST',
      adminKey: boot.adminJobKey,
      body: {
        jobIds: [],
        searchTerm: 'python developer',
        location: 'India',
        maxJobs: 1,
        mode: 'live',
        recipientEmails: [testEmail],
      },
    })
    mail.liveProbe = {
      status: live.status,
      blockedAsExpected: live.status === 400 || live.status === 403,
      detail: live.json?.detail || live.json?.message || live.json,
      note: 'Did not perform successful live send; confirming backend gate only',
    }
    if (!mail.liveProbe.blockedAsExpected && live.ok) {
      report.failures.push('UNEXPECTED: live send succeeded — investigate immediately')
    }
  }
  report.mailing = mail

  // --- Jobs Management (read path only) ---
  const jobs = { adminKeyPresent: Boolean(boot.adminJobKey) }
  if (boot.adminJobKey) {
    const stats = await api('/api/admin/jobs/stats', { adminKey: boot.adminJobKey })
    jobs.stats = {
      status: stats.status,
      ok: stats.ok,
      // mask/shape only — avoid dumping large payloads
      keys: stats.json && typeof stats.json === 'object' ? Object.keys(stats.json).slice(0, 20) : [],
      totalJobs:
        stats.json?.totalJobs ??
        stats.json?.total ??
        stats.json?.count ??
        stats.json?.jobCount ??
        null,
      sample: stats.json
        ? {
            openJobs: stats.json.openJobs ?? stats.json.open_jobs ?? null,
            total: stats.json.total ?? stats.json.totalJobs ?? null,
            bySource: stats.json.bySource ? '[redacted-keys-only:' + Object.keys(stats.json.bySource).length + ']' : null,
          }
        : null,
      error: stats.ok ? null : stats.json?.detail || stats.json,
    }
    const review = await api('/api/admin/jobs/enrichment/review', { adminKey: boot.adminJobKey })
    jobs.review = {
      status: review.status,
      ok: review.ok,
      keys: review.json && typeof review.json === 'object' ? Object.keys(review.json).slice(0, 15) : [],
      itemCount: Array.isArray(review.json?.items)
        ? review.json.items.length
        : Array.isArray(review.json?.jobs)
          ? review.json.jobs.length
          : Array.isArray(review.json)
            ? review.json.length
            : null,
      error: review.ok ? null : review.json?.detail || review.json,
    }
    // One detail if available
    const firstId =
      review.json?.items?.[0]?.jobId ||
      review.json?.items?.[0]?.id ||
      review.json?.jobs?.[0]?.id ||
      null
    if (firstId) {
      const detail = await api(`/api/admin/jobs/enrichment/${encodeURIComponent(firstId)}`, {
        adminKey: boot.adminJobKey,
      })
      jobs.detail = {
        status: detail.status,
        ok: detail.ok,
        idMasked: typeof firstId === 'string' ? String(firstId).slice(0, 8) + '…' : maskId(firstId),
        keys: detail.json && typeof detail.json === 'object' ? Object.keys(detail.json).slice(0, 15) : [],
      }
    } else {
      jobs.detail = { note: 'No enrichment review row available for detail probe' }
    }
    jobs.mutations = 'NOT RUN (no scrape / production mutate)'
  } else {
    jobs.gate = 'Honest FE key gate expected; JWT-only follow-up'
  }
  report.jobs = jobs

  report.finishedAt = new Date().toISOString()
  report.ok = report.failures.length === 0
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
  console.log(
    JSON.stringify(
      {
        ok: report.ok,
        failures: report.failures,
        studentPersistOk: report.studentWrite?.persistOk,
        validInserted: report.assessmentImport?.valid?.inserted,
        invalidRejected: report.assessmentImport?.invalid?.rejected,
        mailPreviewOk: report.mailing?.preview?.ok,
        mailDryRunStatus: report.mailing?.dryRun?.status,
        mailTestStatus: report.mailing?.testSend?.status,
        liveBlocked: report.mailing?.liveProbe?.blockedAsExpected,
        jobsStatsOk: report.jobs?.stats?.ok,
        out: OUT,
      },
      null,
      2,
    ),
  )
}

main().catch((err) => {
  console.error(String(err?.stack || err))
  process.exit(1)
})
