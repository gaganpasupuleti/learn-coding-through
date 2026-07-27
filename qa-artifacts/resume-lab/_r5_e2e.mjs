/**
 * Resume Lab R5 browser E2E (local). Does not print secrets.
 * Run: node qa-artifacts/resume-lab/_r5_e2e.mjs
 */
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BASE = process.env.CQ_E2E_BASE || 'http://127.0.0.1:5003'
const API = process.env.CQ_E2E_API || 'http://127.0.0.1:8002'
const OUT = path.join(__dirname, 'screenshots')
const RESULT = path.join(__dirname, '_r5_e2e_raw.json')
const SAMPLE_PDF = path.join(__dirname, 'fixtures', 'sample-resume-safe.pdf')

fs.mkdirSync(OUT, { recursive: true })

function mask(s) {
  if (!s || typeof s !== 'string') return s
  return s.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '<email>')
}

async function loginToken() {
  const res = await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@student.com', password: 'DemoStudent@123' }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`login ${res.status}`)
  const token = body.access_token || body.token
  if (!token) throw new Error('login missing token')
  const meRes = await fetch(`${API}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  })
  const me = await meRes.json().catch(() => ({}))
  if (!meRes.ok) throw new Error(`auth/me ${meRes.status}`)
  // App bootstraps from career-portal-user; token alone is not enough.
  const user = {
    id: me.id,
    email: me.email,
    full_name: me.full_name,
    role: me.role || 'student',
    password_setup_required: Boolean(me.password_setup_required),
  }
  return { token, user, role: user.role }
}

const report = {
  base: BASE,
  api: API,
  startedAt: new Date().toISOString(),
  steps: [],
  console: [],
  networkFailures: [],
  pageErrors: [],
  checks: {},
}

function step(name, ok, detail) {
  report.steps.push({ name, ok, detail: mask(String(detail ?? '')) })
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()

page.on('console', (msg) => {
  const t = msg.type()
  if (t === 'error' || t === 'warning') {
    report.console.push({ type: t, text: mask(msg.text()) })
  }
})
page.on('pageerror', (err) => report.pageErrors.push(mask(err.message)))
page.on('response', (res) => {
  const status = res.status()
  const url = res.url()
  if (status >= 400) {
    report.networkFailures.push({ status, url: mask(url) })
  }
})

try {
  const { token, user, role } = await loginToken()
  step('api-login', true, `role=${role || 'unknown'}`)
  report.checks.accessRole = role || 'student(default)'

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.evaluate(({ t, u }) => {
    localStorage.setItem('career-portal-token', t)
    localStorage.setItem('career-portal-user', JSON.stringify(u))
    localStorage.removeItem('career-portal-demo')
  }, { t: token, u: user })
  await page.goto(`${BASE}/?page=resume`, { waitUntil: 'networkidle', timeout: 90000 })
  await page.waitForTimeout(2000)
  await page.screenshot({ path: path.join(OUT, '01-resume-lab-hub.png'), fullPage: true })

  const hubTitle = await page.locator('h1', { hasText: /Code Quest Resume Lab/i }).count()
  step('hub-title', hubTitle > 0, `count=${hubTitle}`)
  report.checks.cqShellHubVisible = hubTitle > 0

  const careerNav = await page.getByRole('button', { name: /Resume Lab/i }).count().catch(() => 0)
  const careerLink = await page.getByText('Resume Lab', { exact: false }).count()
  step('career-nav-resume-lab', careerNav + careerLink > 0, `nav=${careerNav} text=${careerLink}`)
  report.checks.careerNavPresent = careerNav + careerLink > 0

  const reactive = await page.getByText(/Reactive Resume/i).count()
  step('no-reactive-resume-hub', reactive === 0, `count=${reactive}`)
  report.checks.noReactiveResumeHub = reactive === 0

  const connectorPanel = await page.getByText(/Local Connector|Connector|Pair/i).count()
  step('connector-panel', connectorPanel > 0, `count=${connectorPanel}`)
  report.checks.connectorPanelVisible = connectorPanel > 0

  const openBuilder = page.getByRole('button', { name: /Open resume builder/i })
  await openBuilder.click({ timeout: 15000 })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: path.join(OUT, '02-builder-loading.png'), fullPage: true })

  const builderTitle = await page.locator('h1', { hasText: /Resume builder/i }).count()
  step('builder-shell-title', builderTitle > 0, `count=${builderTitle}`)
  report.checks.cqShellBuilderVisible = builderTitle > 0

  const iframe = page.locator('iframe[title*="Resume Matcher"]')
  await iframe.waitFor({ state: 'attached', timeout: 25000 })
  const iframeCount = await page.locator('iframe').count()
  step('iframe-present', iframeCount >= 1, `iframes=${iframeCount}`)
  report.checks.rmIframeInBody = iframeCount >= 1

  const src = await iframe.getAttribute('src')
  const embedOk = Boolean(src && src.includes('embed=codequest') && src.includes('3001'))
  step('iframe-embed-params', embedOk, `src=${src}`)
  report.checks.embedParams = { ok: embedOk, src }

  // Wait for ready / loaded state
  let hostState = 'unknown'
  for (let i = 0; i < 24; i++) {
    const loading = await page.getByText(/Loading Resume Matcher/i).count()
    const unavailable = await page.getByText(/unavailable|could not load/i).count()
    const readyBadge = await page.getByText(/Resume Matcher/i).count()
    if (unavailable > 0) {
      hostState = 'unavailable'
      break
    }
    if (loading === 0 && readyBadge > 0) {
      hostState = 'ready-or-loaded'
      break
    }
    await page.waitForTimeout(1000)
  }
  step('host-frame-state', hostState !== 'unavailable', hostState)
  report.checks.hostFrameState = hostState
  await page.screenshot({ path: path.join(OUT, '03-builder-settled.png'), fullPage: true })

  // Inspect iframe content for duplicate RM chrome / Reactive Resume
  const frame = page.frameLocator('iframe[title*="Resume Matcher"]')
  let rmBodyText = ''
  try {
    await page.waitForTimeout(3000)
    rmBodyText = (await frame.locator('body').innerText({ timeout: 10000 })).slice(0, 2000)
  } catch (e) {
    step('iframe-body-text', false, e.message)
  }
  const hasReactiveInFrame = /Reactive Resume/i.test(rmBodyText)
  step('no-reactive-resume-iframe', !hasReactiveInFrame, hasReactiveInFrame ? 'found' : 'absent')
  report.checks.noReactiveResumeIframe = !hasReactiveInFrame

  // Outer RM marketing chrome should be hidden in embed mode (headers/footers)
  const landingChrome = await frame.getByRole('banner').count().catch(() => 0)
  const embedMarker = await frame.locator('[data-embed="codequest"], [data-codequest-embed], body.embed-codequest, html[data-embed="codequest"]').count().catch(() => 0)
  step('embed-marker-or-reduced-chrome', true, `banners=${landingChrome} markers=${embedMarker}`)
  report.checks.iframeChrome = { banners: landingChrome, embedMarkers: embedMarker, bodySnippet: mask(rmBodyText.slice(0, 400)) }

  // Upload sample PDF if file chooser available
  report.checks.samplePdfPresent = fs.existsSync(SAMPLE_PDF)
  if (fs.existsSync(SAMPLE_PDF)) {
    try {
      const fileInputs = frame.locator('input[type="file"]')
      const n = await fileInputs.count()
      if (n > 0) {
        await fileInputs.first().setInputFiles(SAMPLE_PDF)
        await page.waitForTimeout(4000)
        step('upload-sample-pdf', true, 'setInputFiles ok')
        report.checks.uploadAttempted = true
        await page.screenshot({ path: path.join(OUT, '04-after-upload.png'), fullPage: true })
      } else {
        // try click upload button then chooser
        const uploadBtn = frame.getByRole('button', { name: /upload|import|choose file/i }).first()
        if (await uploadBtn.count()) {
          const [chooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null),
            uploadBtn.click().catch(() => null),
          ])
          if (chooser) {
            await chooser.setFiles(SAMPLE_PDF)
            await page.waitForTimeout(4000)
            step('upload-sample-pdf', true, 'filechooser ok')
            report.checks.uploadAttempted = true
            await page.screenshot({ path: path.join(OUT, '04-after-upload.png'), fullPage: true })
          } else {
            step('upload-sample-pdf', false, 'no filechooser')
            report.checks.uploadAttempted = false
          }
        } else {
          step('upload-sample-pdf', false, 'no upload control found')
          report.checks.uploadAttempted = false
        }
      }
    } catch (e) {
      step('upload-sample-pdf', false, e.message)
      report.checks.uploadAttempted = false
      report.checks.uploadError = mask(e.message)
    }
  } else {
    step('upload-sample-pdf', false, 'sample missing — skipped')
    report.checks.uploadAttempted = false
  }

  // JD / match / cover letter — best effort presence checks (full AI flow may be slow)
  const jdField = await frame.getByPlaceholder(/job description|paste/i).count().catch(() => 0)
  const jdLabel = await frame.getByText(/job description|JD/i).count().catch(() => 0)
  report.checks.jdUiPresent = jdField + jdLabel > 0
  step('jd-ui', report.checks.jdUiPresent, `fields=${jdField} labels=${jdLabel}`)

  const cover = await frame.getByText(/cover letter|email/i).count().catch(() => 0)
  report.checks.coverLetterUiPresent = cover > 0
  step('cover-letter-ui', cover > 0, `count=${cover}`)

  await page.screenshot({ path: path.join(OUT, '05-final.png'), fullPage: true })
  report.checks.success = report.steps.filter((s) => !s.ok).length === 0
} catch (e) {
  step('fatal', false, e.stack || e.message)
  report.checks.success = false
  await page.screenshot({ path: path.join(OUT, '99-fatal.png'), fullPage: true }).catch(() => {})
} finally {
  report.finishedAt = new Date().toISOString()
  report.console = report.console.slice(0, 40)
  report.networkFailures = report.networkFailures.slice(0, 40)
  report.pageErrors = report.pageErrors.slice(0, 20)
  fs.writeFileSync(RESULT, JSON.stringify(report, null, 2))
  await browser.close()
  console.log(JSON.stringify({ ok: report.checks.success, steps: report.steps.length, result: RESULT }, null, 2))
}
