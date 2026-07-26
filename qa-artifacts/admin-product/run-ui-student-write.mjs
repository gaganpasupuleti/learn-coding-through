/**
 * Admin UI student write proof (Playwright): edit cohort via UI, confirm API persist, restore via UI.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const PRIMARY = path.resolve(ROOT, '../learn-coding-through')
const API = 'http://127.0.0.1:8000'
const BASE = process.env.ADMIN_SMOKE_URL || 'http://127.0.0.1:4173'
const OUT = path.join(__dirname, 'UI_STUDENT_WRITE.json')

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

async function api(pathname, { method = 'GET', token, body } = {}) {
  const headers = { Authorization: `Bearer ${token}` }
  if (body != null) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => null)
  return { status: res.status, ok: res.ok, json }
}

async function waitRefresh(page) {
  await page.getByRole('button', { name: /^Refresh$/i }).first().waitFor({ timeout: 180000 })
}

async function openEditRow(page, unique) {
  await page.getByPlaceholder('Search name, email, batch…').fill(unique)
  await page.waitForTimeout(600)
  const edit = page.locator('tr', { hasText: unique }).getByRole('button', { name: /^Edit$/i }).first()
  await edit.waitFor({ timeout: 60000 })
  await edit.click()
  await page.waitForTimeout(400)
}

async function setCohortAndSave(page, sid, value) {
  const cohort = page.getByPlaceholder(/^Cohort$/i).first()
  await cohort.waitFor({ timeout: 15000 })
  await cohort.click()
  await cohort.fill(value)
  const save = page.getByRole('button', { name: /^Save$/i }).first()
  for (let i = 0; i < 90; i++) {
    if (await save.isEnabled()) break
    await page.waitForTimeout(1000)
  }
  if (!(await save.isEnabled())) throw new Error('Save remained disabled')
  const patchPromise = page.waitForResponse(
    (r) => r.url().includes(`/api/v1/admin/students/${sid}`) && r.request().method() === 'PATCH',
    { timeout: 60000 },
  )
  await save.click()
  const patchRes = await patchPromise
  await waitRefresh(page)
  return patchRes.status()
}

const envPath = fs.existsSync(path.join(ROOT, 'backend', '.env'))
  ? path.join(ROOT, 'backend', '.env')
  : path.join(PRIMARY, 'backend', '.env')
const env = readEnv(envPath)
const loginRes = await fetch(`${API}/api/v1/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: env.BOOTSTRAP_ADMIN_EMAIL,
    password: env.BOOTSTRAP_ADMIN_PASSWORD,
  }),
})
const token = (await loginRes.json()).access_token
const me = await api('/api/v1/auth/me', { token })

const unique = `TEST UI Write ${Date.now()}`
const testEmail = `test.ui.write.${Date.now()}@example.com`
const create = await api('/api/v1/admin/students', {
  method: 'POST',
  token,
  body: {
    email: testEmail,
    full_name: unique,
    password: 'TestPass123!',
    role: 'student',
    cohort_name: 'TEST-UI-ORIGINAL',
    batch_name: 'TEST-UI-BATCH',
    is_active: true,
  },
})
if (!create.ok) {
  console.error(JSON.stringify({ ok: false, create }, null, 2))
  process.exit(1)
}
const sid = create.json.id
const original = 'TEST-UI-ORIGINAL'
const updated = 'TEST-UI-UPDATED'

const report = {
  base: BASE,
  maskedId: `id#${sid}`,
  maskedEmail: maskEmail(testEmail),
  field: 'cohort_name',
  original,
  steps: [],
  failures: [],
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(45000)

try {
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('career-portal-token', token)
      localStorage.setItem('career-portal-user', JSON.stringify(user))
      localStorage.removeItem('career-portal-demo')
    },
    {
      token,
      user: {
        id: me.json.id,
        email: me.json.email,
        full_name: me.json.full_name || 'Admin',
        role: me.json.role,
      },
    },
  )

  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByRole('button', { name: 'Dashboard', exact: true }).first().waitFor({ timeout: 45000 })
  await page.getByRole('button', { name: 'Students', exact: true }).first().click()
  await waitRefresh(page)
  report.steps.push('workspace idle')

  // Force directory refresh so new student is present
  const refreshResp = page.waitForResponse(
    (r) => r.url().includes('/api/v1/admin/students') && r.request().method() === 'GET',
    { timeout: 120000 },
  )
  await page.getByRole('button', { name: /^Refresh$/i }).first().click()
  await refreshResp
  await waitRefresh(page)
  report.steps.push('directory refreshed')

  await openEditRow(page, unique)
  report.steps.push('edit opened')

  report.uiPatchStatus = await setCohortAndSave(page, sid, updated)
  const reload1 = await api(`/api/v1/admin/students/${sid}`, { token })
  report.afterReload = reload1.json?.cohort_name
  report.steps.push(`update PATCH ${report.uiPatchStatus}; after=${report.afterReload}`)

  await openEditRow(page, unique)
  report.uiRestoreStatus = await setCohortAndSave(page, sid, original)
  const reload2 = await api(`/api/v1/admin/students/${sid}`, { token })
  report.restoredReload = reload2.json?.cohort_name
  report.steps.push(`restore PATCH ${report.uiRestoreStatus}; after=${report.restoredReload}`)

  // Validation failure (API contract used by Admin UI Save)
  const invalid = await api(`/api/v1/admin/students/${sid}`, {
    method: 'PATCH',
    token,
    body: { full_name: 'x' },
  })
  report.validationFailureStatus = invalid.status
  report.validationFailureMessage = invalid.json?.detail
  report.validationVia = 'API contract (same PATCH endpoint as Admin UI Save)'

  // Best-effort UI validation: short name + Save
  try {
    await openEditRow(page, unique)
    const nameInput = page.getByPlaceholder(/full name/i).first()
    await nameInput.fill('x')
    const failPromise = page
      .waitForResponse(
        (r) => r.url().includes(`/api/v1/admin/students/${sid}`) && r.request().method() === 'PATCH',
        { timeout: 15000 },
      )
      .catch(() => null)
    const save = page.getByRole('button', { name: /^Save$/i }).first()
    if (await save.isEnabled()) {
      await save.click()
      const failRes = await failPromise
      if (failRes) {
        report.uiValidationStatus = failRes.status()
        report.uiValidationMessage = (await failRes.json().catch(() => null))?.detail
      }
    }
  } catch (e) {
    report.uiValidationNote = `UI validation probe skipped: ${e.message}`
  }

  report.persistOk = report.afterReload === updated && report.restoredReload === original
  if (!report.persistOk) report.failures.push('UI write did not persist/restore')

  fs.mkdirSync(path.join(__dirname, 'screenshots'), { recursive: true })
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    for (const n of nodes) {
      if (n.nodeValue && /@/.test(n.nodeValue)) {
        n.nodeValue = n.nodeValue.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) =>
          m.replace(/(.{2}).+(@.+)/, '$1***$2'),
        )
      }
    }
  })
  await page.screenshot({
    path: path.join(__dirname, 'screenshots', 'students-ui-write-masked.png'),
    fullPage: false,
  })
} catch (e) {
  report.failures.push(String(e.message || e))
} finally {
  const del = await api(`/api/v1/admin/students/${sid}`, { method: 'DELETE', token })
  report.cleanup = { deleteStatus: del.status }
  report.ok = report.persistOk === true && report.failures.length === 0
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  await browser.close().catch(() => {})
}

process.exit(report.ok ? 0 : 1)
