import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'

const API = 'http://127.0.0.1:8002'
const BASE = 'http://127.0.0.1:5003'
const SAMPLE = 'qa-artifacts/resume-lab/fixtures/sample-resume-safe.pdf'
const OUT = 'qa-artifacts/resume-lab/screenshots'
fs.mkdirSync(OUT, { recursive: true })

const login = await (
  await fetch(`${API}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'demo@student.com', password: 'DemoStudent@123' }),
  })
).json()
const token = login.access_token
const me = await (
  await fetch(`${API}/api/v1/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
).json()
const user = {
  id: me.id,
  email: me.email,
  full_name: me.full_name,
  role: me.role,
  password_setup_required: false,
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const consoleErr = []
const net = []
page.on('console', (m) => {
  if (m.type() === 'error') consoleErr.push(m.text().slice(0, 200))
})
page.on('response', (r) => {
  if (r.status() >= 400) net.push({ status: r.status(), url: r.url().slice(0, 180) })
})

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.evaluate(
  ({ t, u }) => {
    localStorage.setItem('career-portal-token', t)
    localStorage.setItem('career-portal-user', JSON.stringify(u))
  },
  { t: token, u: user },
)
await page.goto(`${BASE}/?page=resume-builder`, { waitUntil: 'networkidle', timeout: 90000 })
await page.waitForTimeout(5000)
const iframe = page.frameLocator('iframe[title*="Resume Matcher"]')
const body1 = (await iframe.locator('body').innerText()).slice(0, 800)
await page.screenshot({ path: path.join(OUT, '06-rm-dashboard.png'), fullPage: true })

const clickNames = [
  /INITIALIZE MASTER RESUME/i,
  /CREATE RESUME/i,
  /Upload/i,
  /Get started/i,
  /New Resume/i,
]
for (const name of clickNames) {
  const btn = iframe.getByRole('button', { name }).first()
  if ((await btn.count()) > 0) {
    await btn.click({ timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(2500)
  }
  const link = iframe.getByRole('link', { name }).first()
  if ((await link.count()) > 0) {
    await link.click({ timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(2500)
  }
}

// text click fallback
const initText = iframe.getByText(/INITIALIZE MASTER RESUME|CREATE RESUME/i).first()
if ((await initText.count()) > 0) {
  await initText.click({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(3000)
}

const body2 = (await iframe.locator('body').innerText()).slice(0, 1000)
await page.screenshot({ path: path.join(OUT, '07-after-init-click.png'), fullPage: true })

const fileInputs = iframe.locator('input[type="file"]')
const fileCount = await fileInputs.count()
let uploaded = false
if (fileCount > 0) {
  await fileInputs.first().setInputFiles(SAMPLE)
  await page.waitForTimeout(12000)
  uploaded = true
}

const body3 = (await iframe.locator('body').innerText()).slice(0, 1200)
await page.screenshot({ path: path.join(OUT, '08-after-upload-attempt.png'), fullPage: true })

// Hub connector state
await page.goto(`${BASE}/?page=resume`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
const hub = (await page.locator('body').innerText()).slice(0, 700)
await page.screenshot({ path: path.join(OUT, '09-hub-connector.png'), fullPage: true })

const out = {
  body1,
  body2,
  body3,
  fileCount,
  uploaded,
  hub,
  consoleErr: consoleErr.filter((t) => !t.includes('_spark')).slice(0, 20),
  net: net.filter((n) => !n.url.includes('_spark')).slice(0, 30),
}
fs.writeFileSync('qa-artifacts/resume-lab/_r5_rm_flow.json', JSON.stringify(out, null, 2))
console.log(JSON.stringify({ fileCount, uploaded, body2Head: body2.slice(0, 200) }, null, 2))
await browser.close()
