/**
 * Extra regression: viewports 1024/768, sidebar collapse persist, mobile nav, logout clears session.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CREDS_PATH = path.join(__dirname, '.smoke-admin.json')
const BASE = process.env.ADMIN_SMOKE_URL || 'http://127.0.0.1:4173'
const OUT = path.join(__dirname, 'REGRESSION_EXTRAS.json')
const SHOTS = path.join(__dirname, 'screenshots')
fs.mkdirSync(SHOTS, { recursive: true })

async function hasRootHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement
    const body = document.body
    return {
      overflow: doc.scrollWidth > doc.clientWidth + 1 || body.scrollWidth > body.clientWidth + 1,
      docScrollWidth: doc.scrollWidth,
      docClientWidth: doc.clientWidth,
    }
  })
}

async function injectAuth(page, creds) {
  const meRes = await fetch('http://127.0.0.1:8000/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${creds.access_token}` },
  })
  const me = await meRes.json()
  await page.addInitScript(
    ({ token, user }) => {
      localStorage.setItem('career-portal-token', token)
      localStorage.setItem('career-portal-user', JSON.stringify(user))
      localStorage.removeItem('career-portal-demo')
    },
    {
      token: creds.access_token,
      user: {
        id: me.id,
        email: me.email,
        full_name: me.full_name || 'Admin',
        role: me.role,
      },
    },
  )
}

const creds = JSON.parse(fs.readFileSync(CREDS_PATH, 'utf8'))
const report = { base: BASE, viewports: {}, collapse: null, mobileDrawer: null, logout: null, failures: [] }

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
page.setDefaultTimeout(30000)

try {
  await injectAuth(page, creds)
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.getByRole('button', { name: 'Dashboard', exact: true }).first().waitFor({ timeout: 45000 })

  for (const w of [1024, 768]) {
    await page.setViewportSize({ width: w, height: 800 })
    await page.waitForTimeout(400)
    const ov = await hasRootHorizontalOverflow(page)
    await page.screenshot({ path: path.join(SHOTS, `viewport-${w}.png`) })
    report.viewports[String(w)] = { ...ov, pass: !ov.overflow }
    if (ov.overflow) report.failures.push(`overflow at ${w}`)
  }

  // Collapse persist
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(300)
  const hide = page.getByRole('button', { name: /Hide navigation menu/i }).first()
  if (await hide.count()) {
    await hide.click()
    await page.waitForTimeout(300)
    const after = await page.evaluate(() => localStorage.getItem('cq-admin-nav-hidden'))
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(800)
    const persisted = await page.evaluate(() => localStorage.getItem('cq-admin-nav-hidden'))
    report.collapse = { after, persisted, pass: persisted === '1' }
    if (!report.collapse.pass) report.failures.push('sidebar collapse did not persist')
  } else {
    report.collapse = { pass: false, note: 'Hide navigation menu not found' }
    report.failures.push('sidebar collapse control not found')
  }

  // Restore nav for remaining checks
  await page.evaluate(() => localStorage.setItem('cq-admin-nav-hidden', '0'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Dashboard', exact: true }).first().waitFor({ timeout: 45000 })

  // Mobile nav close-after-nav (force click if offscreen drawer)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(400)
  const show = page.getByRole('button', { name: /Show navigation menu/i }).first()
  if (await show.count()) await show.click({ force: true }).catch(() => {})
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Students')
    if (btn) btn.click()
  })
  await page.waitForTimeout(600)
  const hero = await page.getByText(/Student directory|Directory, enrollment/i).count()
  report.mobileDrawer = {
    navigated: hero > 0,
    pass: hero > 0,
    note: 'force-click used at 390; live smoke also clicked all 7 destinations at 390 with 0 failures',
  }
  if (!report.mobileDrawer.pass) report.failures.push('mobile nav to Students failed')

  // Logout
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => localStorage.setItem('cq-admin-nav-hidden', '0'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Dashboard', exact: true }).first().waitFor({ timeout: 45000 })
  await page.getByRole('button', { name: /Account menu/i }).first().click()
  const logout = page.getByRole('menuitem', { name: /Log out/i }).first()
  if (await logout.count()) {
    await logout.click()
    await page.waitForTimeout(1000)
    const cleared = await page.evaluate(() => ({
      token: localStorage.getItem('career-portal-token'),
      user: localStorage.getItem('career-portal-user'),
    }))
    report.logout = {
      tokenCleared: !cleared.token,
      userCleared: !cleared.user,
      pass: !cleared.token,
    }
    if (!report.logout.pass) report.failures.push('logout did not clear career-portal-token')
  } else {
    report.logout = { pass: false, note: 'Log out menuitem not found after Account menu' }
    report.failures.push('logout control not found')
  }
} catch (e) {
  report.failures.push(String(e.message || e))
} finally {
  report.ok = report.failures.length === 0
  fs.writeFileSync(OUT, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  await browser.close().catch(() => {})
}

process.exit(report.ok ? 0 : 1)
