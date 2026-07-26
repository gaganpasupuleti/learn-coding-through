/**
 * Phase 31 faculty Admin product smoke (live).
 * Reads qa-artifacts/admin-product/.smoke-admin.json (not committed).
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const ART = __dirname
const SHOTS = path.join(ART, 'screenshots')
const BASE = process.env.ADMIN_SMOKE_URL || 'http://127.0.0.1:5000'
const CREDS_PATH = path.join(ART, '.smoke-admin.json')

const EXPECTED_NAV = [
  'Dashboard',
  'Students',
  'Batches',
  'Jobs Management',
  'Assessments',
  'Mailing',
  'Governance',
]

const FORBIDDEN_NAV = [
  'Workflow Board',
  'JobSpy Ops',
  'Job Enrichment',
  'Email Station',
  'Classes & Schedule',
]

// "Quizzes" as exact nav label; Activity/Feedback/Access as top-level
const FORBIDDEN_EXACT = new Set([
  'Quizzes',
  'Activity',
  'Feedback',
  'Access',
  'Access Control',
  'Classes',
])

const BANNED_FACULTY_STRINGS = [
  /JobSpy/i,
  /sister[- ]repo/i,
  /scraper package/i,
]

fs.mkdirSync(SHOTS, { recursive: true })

function maskEmailInText(text) {
  return String(text || '').replace(
    /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    (m) => m.replace(/(.{2}).+(@.+)/, '$1***$2'),
  )
}

async function injectAuth(page, creds) {
  const meRes = await fetch('http://127.0.0.1:8000/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${creds.access_token}` },
  })
  const me = await meRes.json()
  if (!meRes.ok || me.role !== 'admin') {
    throw new Error(`auth/me failed or not admin: ${meRes.status}`)
  }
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
  return me
}

async function sidebarLabels(page) {
  // Sidebar nav buttons (exclude brand/user chrome)
  const labels = await page.locator('aside button[aria-current], aside button').evaluateAll((nodes) => {
    // Prefer the left shell: look for nav-like buttons with truncated span labels
    return nodes
      .map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
  })
  // Deduplicate while preserving order
  const seen = new Set()
  const out = []
  for (const l of labels) {
    if (seen.has(l)) continue
    seen.add(l)
    out.push(l)
  }
  return out
}

async function collectSidebarNav(page) {
  // AdminSidebarBody renders section buttons; also try role navigation
  const buttons = page.locator('button').filter({ hasText: /^(Dashboard|Students|Batches|Jobs Management|Assessments|Mailing|Governance)$/ })
  const count = await buttons.count()
  const found = []
  for (let i = 0; i < count; i++) {
    const t = (await buttons.nth(i).innerText()).replace(/\s+/g, ' ').trim()
    if (!found.includes(t)) found.push(t)
  }
  // Broader: any button in the dark sidebar column (w-60 shell)
  const shellButtons = await page.locator('.w-60 button, [class*="w-60"] button').evaluateAll((nodes) =>
    nodes.map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 40),
  )
  return { exactSevenButtons: found, shellButtons: [...new Set(shellButtons)] }
}

async function openSection(page, label) {
  const btn = page.getByRole('button', { name: label, exact: true }).first()
  await btn.click()
  await page.waitForTimeout(350)
}

async function pageTextSample(page) {
  const text = await page.locator('main, [class*="flex min-h-0 flex-1"]').first().innerText({ timeout: 5000 }).catch(async () => {
    return page.locator('body').innerText()
  })
  return maskEmailInText(text).slice(0, 1200)
}

async function hasRootHorizontalOverflow(page) {
  return page.evaluate(() => {
    const doc = document.documentElement
    const body = document.body
    const rootOverflow = doc.scrollWidth > doc.clientWidth + 1
    const bodyOverflow = body.scrollWidth > body.clientWidth + 1
    return {
      overflow: rootOverflow || bodyOverflow,
      docScrollWidth: doc.scrollWidth,
      docClientWidth: doc.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      bodyClientWidth: body.clientWidth,
    }
  })
}

async function scanBannedStrings(page) {
  const text = await page.locator('body').innerText()
  const hits = []
  for (const re of BANNED_FACULTY_STRINGS) {
    if (re.test(text)) hits.push(re.toString())
  }
  // Also scan HTML for JobSpy in visible text nodes already covered; check title attributes lightly
  const html = await page.content()
  if (/JobSpy/i.test(html.replace(/jobspy-api|jobspy-ops/gi, ''))) {
    // Allow internal keys in DOM value attrs if only in data; flag visible chrome separately
  }
  return { bodyHits: hits, bodyHasJobSpy: /JobSpy/i.test(text) }
}

async function countDraggable(page) {
  return page.evaluate(() => {
    const draggable = document.querySelectorAll('[draggable="true"]').length
    const dndAttrs = document.querySelectorAll('[ondragstart],[ondrop]').length
    return { draggable, dndAttrs }
  })
}

async function paletteNavLabels(page) {
  // Prefer explicit hero control if present
  const openBtn = page.getByRole('button', { name: /command palette/i })
  if (await openBtn.count()) {
    await openBtn.first().click()
  } else {
    await page.keyboard.press('Control+k')
  }
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible', timeout: 8000 })
  const items = await dialog.locator('[cmdk-item], [role="option"]').evaluateAll((nodes) =>
    nodes.map((n) => (n.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean),
  )
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {})
  return items
}

async function screenshot(page, name) {
  // Mask emails in DOM before shot
  await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    const nodes = []
    while (walker.nextNode()) nodes.push(walker.currentNode)
    for (const n of nodes) {
      if (n.nodeValue && /@/.test(n.nodeValue)) {
        n.nodeValue = n.nodeValue.replace(
          /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
          (m) => m.replace(/(.{2}).+(@.+)/, '$1***$2'),
        )
      }
    }
  })
  const file = path.join(SHOTS, name)
  await page.screenshot({ path: file, fullPage: false })
  return path.relative(ROOT, file).replace(/\\/g, '/')
}

async function main() {
  if (!fs.existsSync(CREDS_PATH)) {
    throw new Error('Missing .smoke-admin.json — run _bootstrap-login.mjs first')
  }
  const creds = JSON.parse(fs.readFileSync(CREDS_PATH, 'utf8'))
  const results = {
    meta: {
      when: new Date().toISOString(),
      baseUrl: BASE,
      head: null,
      apiHealth: null,
      adminEmailMasked: null,
    },
    checks: {},
    destinations: {},
    viewports: {},
    screenshots: [],
    failures: [],
    untested: [],
  }

  // git head
  try {
    const { execSync } = await import('child_process')
    results.meta.head = execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim()
  } catch {
    results.meta.head = 'unknown'
  }

  const health = await fetch('http://127.0.0.1:8000/health').then((r) => r.json()).catch((e) => ({ error: String(e) }))
  results.meta.apiHealth = health

  console.error('[smoke] launching chromium…')
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(20000)
  const me = await injectAuth(page, creds)
  results.meta.adminEmailMasked = String(me.email).replace(/(.{2}).+(@.+)/, '$1***$2')
  console.error('[smoke] auth injected, opening', BASE)

  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 45000 })
  await page.getByRole('button', { name: 'Dashboard', exact: true }).first().waitFor({ timeout: 30000 })
  console.error('[smoke] admin shell visible')

  // Confirm admin shell
  const onAdmin = await page.getByRole('button', { name: 'Dashboard', exact: true }).count()
  if (!onAdmin) {
    results.failures.push('Did not land on Admin shell after auth inject')
    await screenshot(page, '00-not-admin.png')
    fs.writeFileSync(path.join(ART, 'smoke-raw.json'), JSON.stringify(results, null, 2))
    await browser.close()
    process.exit(1)
  }

  // Sidebar
  const nav = await collectSidebarNav(page)
  const shellNavProduct = nav.shellButtons.filter((l) => EXPECTED_NAV.includes(l) || FORBIDDEN_NAV.includes(l) || FORBIDDEN_EXACT.has(l))
  const presentExpected = EXPECTED_NAV.filter((l) => nav.shellButtons.includes(l) || nav.exactSevenButtons.includes(l))
  const presentForbidden = [...FORBIDDEN_NAV, ...FORBIDDEN_EXACT].filter((l) => nav.shellButtons.includes(l))
  results.checks.sidebarExpected = {
    present: presentExpected,
    missing: EXPECTED_NAV.filter((l) => !presentExpected.includes(l)),
    pass: presentExpected.length === 7,
  }
  results.checks.sidebarForbidden = {
    present: presentForbidden,
    pass: presentForbidden.length === 0,
  }
  results.checks.sidebarRaw = nav

  if (!results.checks.sidebarExpected.pass) results.failures.push(`Sidebar missing: ${results.checks.sidebarExpected.missing.join(', ')}`)
  if (!results.checks.sidebarForbidden.pass) results.failures.push(`Sidebar still shows: ${presentForbidden.join(', ')}`)

  // Palette
  let paletteItems = []
  try {
    paletteItems = await paletteNavLabels(page)
  } catch (e) {
    results.failures.push(`Command palette failed: ${e.message}`)
    results.untested.push('Command palette Navigation labels')
  }
  const paletteNav = paletteItems.filter((l) =>
    EXPECTED_NAV.some((e) => l.includes(e)) ||
    FORBIDDEN_NAV.some((f) => l.includes(f)) ||
    [...FORBIDDEN_EXACT].some((f) => l === f || l.startsWith(f + ' ')),
  )
  const paletteHasExpected = EXPECTED_NAV.every((e) => paletteItems.some((i) => i.includes(e)))
  const paletteHasForbidden = [...FORBIDDEN_NAV, 'Quizzes', 'Workflow Board', 'Email Station', 'JobSpy'].some((f) =>
    paletteItems.some((i) => i === f || i.startsWith(f + ' ') || (f === 'Quizzes' && /\bQuizzes\b/.test(i) && !/Assessments/.test(i))),
  )
  // Top-level Activity/Feedback/Access in Navigation group: if item is exactly those labels
  const paletteTopLevelDemoted = paletteItems.filter((i) =>
    ['Activity', 'Feedback', 'Access', 'Access Control', 'Classes & Schedule', 'Job Enrichment', 'JobSpy Ops', 'Workflow Board', 'Email Station', 'Quizzes'].includes(i),
  )
  results.checks.palette = {
    items: paletteItems.map(maskEmailInText),
    hasAllExpected: paletteHasExpected,
    forbiddenTopLevel: paletteTopLevelDemoted,
    pass: paletteHasExpected && paletteTopLevelDemoted.length === 0,
  }
  if (!results.checks.palette.pass) {
    results.failures.push(
      `Palette IA fail: expectedAll=${paletteHasExpected} forbidden=[${paletteTopLevelDemoted.join(', ')}]`,
    )
  }

  // Destinations
  const destNotes = {
    Dashboard: /overview|metric|KPI|student|waitlist|dashboard|No overview/i,
    Students: /student|directory|email|cohort|batch|No students|Create/i,
    Batches: /batch|seat|track|roster|insights|No batches|Create/i,
    'Jobs Management': /pipeline|scrape|enrich|import|stats|Jobs Management|admin access key|refresh|cleanup/i,
    Assessments: /assessment|quiz|import|library|inserted|rejected|CSV|JSON/i,
    Mailing: /mailing|digest|preview|dry-run|send|recipient/i,
    Governance: /activity|feedback|access|waitlist|governance/i,
  }

  for (const label of EXPECTED_NAV) {
    console.error('[smoke] destination', label)
    const entry = { label, opened: false, sample: '', banned: null, dnd: null, shot: null, notes: '' }
    try {
      await openSection(page, label)
      entry.opened = true
      await page.waitForTimeout(450)
      entry.sample = await pageTextSample(page)
      entry.banned = await scanBannedStrings(page)
      entry.dnd = await countDraggable(page)
      if (entry.banned.bodyHasJobSpy) {
        results.failures.push(`${label}: faculty-visible JobSpy string`)
      }
      if (entry.dnd.draggable > 0) {
        results.failures.push(`${label}: draggable=true elements present (${entry.dnd.draggable})`)
      }
      const re = destNotes[label]
      entry.realOrHonestEmpty = re.test(entry.sample)
      if (!entry.realOrHonestEmpty) {
        entry.notes = 'Content sample did not match expected patterns — review manually'
        results.failures.push(`${label}: content pattern weak/empty unexpectedly`)
      }
      // Governance tabs
      if (label === 'Governance') {
        entry.tabs = {}
        for (const tab of ['Activity', 'Feedback', 'Access']) {
          await page.getByRole('tab', { name: tab, exact: true }).click()
          await page.waitForTimeout(500)
          const sample = await pageTextSample(page)
          entry.tabs[tab] = {
            opened: true,
            sample: sample.slice(0, 400),
            hasContent: sample.trim().length > 20,
          }
          const shot = await screenshot(page, `governance-${tab.toLowerCase()}-1440.png`)
          results.screenshots.push(shot)
        }
      } else {
        const shot = await screenshot(
          page,
          `${label.toLowerCase().replace(/\s+/g, '-')}-1440.png`,
        )
        entry.shot = shot
        results.screenshots.push(shot)
      }
    } catch (e) {
      entry.error = e.message
      results.failures.push(`${label}: ${e.message}`)
    }
    results.destinations[label] = entry
  }

  // Global banned scan on dashboard again
  await openSection(page, 'Dashboard')
  const globalBanned = await scanBannedStrings(page)
  results.checks.noJobSpy = { pass: !globalBanned.bodyHasJobSpy, ...globalBanned }
  if (!results.checks.noJobSpy.pass) results.failures.push('JobSpy visible on Dashboard body text')

  const dnd = await countDraggable(page)
  results.checks.noDnD = { pass: dnd.draggable === 0, ...dnd }
  if (!results.checks.noDnD.pass) results.failures.push('Drag-and-drop elements required/present')

  // Viewports
  for (const vp of [
    { w: 1440, h: 900 },
    { w: 1280, h: 800 },
    { w: 390, h: 844 },
  ]) {
    await page.setViewportSize({ width: vp.w, height: vp.h })
    await page.waitForTimeout(400)
    // Ensure a destination is open
    if (vp.w <= 390) {
      // mobile: try open dashboard via any visible Dashboard control
      const dash = page.getByRole('button', { name: 'Dashboard', exact: true })
      if (await dash.count()) {
        await dash.first().click().catch(() => {})
      }
    }
    const ov = await hasRootHorizontalOverflow(page)
    const shot = await screenshot(page, `viewport-${vp.w}.png`)
    results.screenshots.push(shot)
    results.viewports[String(vp.w)] = { ...ov, shot, pass: !ov.overflow }
    if (ov.overflow) results.failures.push(`Horizontal root overflow at ${vp.w}px`)
  }

  // Mobile reachability of 7 destinations (best-effort)
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileReach = {}
  for (const label of EXPECTED_NAV) {
    const btn = page.getByRole('button', { name: label, exact: true })
    const n = await btn.count()
    if (n > 0) {
      await btn.first().click().catch(() => {})
      await page.waitForTimeout(300)
      mobileReach[label] = 'clicked'
    } else {
      mobileReach[label] = 'button-not-found'
      results.untested.push(`Mobile nav reachability for ${label} (button not found — may need drawer)`)
    }
  }
  results.checks.mobileReach = mobileReach

  await browser.close()

  results.readyForLocalProductReview = results.failures.length === 0
  fs.writeFileSync(path.join(ART, 'smoke-raw.json'), JSON.stringify(results, null, 2))

  // Write RESULTS.md
  const md = renderResults(results)
  fs.writeFileSync(path.join(ART, 'RESULTS.md'), md)
  console.log(
    JSON.stringify({
      ready: results.readyForLocalProductReview,
      failures: results.failures.length,
      untested: results.untested.length,
      screenshots: results.screenshots.length,
      out: 'qa-artifacts/admin-product/RESULTS.md',
    }),
  )
  if (results.failures.length) process.exitCode = 2
}

function renderResults(r) {
  const pass = (v) => (v ? 'P' : 'F')
  const lines = []
  lines.push('# Faculty Admin — Live Product Smoke Results')
  lines.push('')
  lines.push(`**When:** ${r.meta.when}`)
  lines.push(`**Worktree:** \`learn-coding-through-phase-31-ui-a\``)
  lines.push(`**Branch:** \`phase-31-ui-a-admin-shell-dashboard-sync\``)
  lines.push(`**HEAD:** \`${r.meta.head}\``)
  lines.push(`**Local URL:** ${r.meta.baseUrl}`)
  lines.push(`**API:** \`http://127.0.0.1:8000/health\` → \`${JSON.stringify(r.meta.apiHealth)}\``)
  lines.push(`**Admin (masked):** ${r.meta.adminEmailMasked}`)
  lines.push(`**Ready for local product review:** **${r.readyForLocalProductReview ? 'YES' : 'NO'}**`)
  lines.push('')
  lines.push('## Summary')
  lines.push('')
  if (r.failures.length === 0) {
    lines.push('All critical smoke checks passed against the live preview + local API.')
  } else {
    lines.push('Failures:')
    for (const f of r.failures) lines.push(`- ${f}`)
  }
  if (r.untested.length) {
    lines.push('')
    lines.push('Untested / residual:')
    for (const u of r.untested) lines.push(`- ${u}`)
  }
  lines.push('')
  lines.push('## Nav & chrome (N1–N7)')
  lines.push('')
  lines.push(`- **N1** Sidebar expected 7: **${pass(r.checks.sidebarExpected?.pass)}** — present: ${r.checks.sidebarExpected?.present?.join(', ')}`)
  if (r.checks.sidebarExpected?.missing?.length) {
    lines.push(`  - Missing: ${r.checks.sidebarExpected.missing.join(', ')}`)
  }
  lines.push(`- **N2** Forbidden sidebar labels absent: **${pass(r.checks.sidebarForbidden?.pass)}**`)
  if (r.checks.sidebarForbidden?.present?.length) {
    lines.push(`  - Still present: ${r.checks.sidebarForbidden.present.join(', ')}`)
  }
  lines.push(`- **N3** Command palette Navigation: **${pass(r.checks.palette?.pass)}**`)
  lines.push(`  - Items: ${r.checks.palette?.items?.join(' | ') || '(none)'}`)
  if (r.checks.palette?.forbiddenTopLevel?.length) {
    lines.push(`  - Forbidden top-level: ${r.checks.palette.forbiddenTopLevel.join(', ')}`)
  }
  lines.push(`- **N5** No faculty-visible JobSpy: **${pass(r.checks.noJobSpy?.pass)}**`)
  lines.push(`- **N6** No DnD required: **${pass(r.checks.noDnD?.pass)}** (draggable=${r.checks.noDnD?.draggable})`)
  lines.push('')
  lines.push('## Destinations (R1–R7)')
  lines.push('')
  for (const label of EXPECTED_NAV) {
    const d = r.destinations[label]
    if (!d) {
      lines.push(`- **${label}**: not run`)
      continue
    }
    lines.push(`### ${label}`)
    lines.push(`- Opened: ${d.opened ? 'yes' : 'no'}`)
    lines.push(`- Real output / honest empty pattern: ${d.realOrHonestEmpty ? 'yes' : 'weak'}`)
    lines.push(`- JobSpy in body: ${d.banned?.bodyHasJobSpy ? 'YES (fail)' : 'no'}`)
    lines.push(`- Draggable nodes: ${d.dnd?.draggable ?? 'n/a'}`)
    if (d.tabs) {
      for (const [tab, info] of Object.entries(d.tabs)) {
        lines.push(`- Tab **${tab}**: opened=${info.opened}, hasContent=${info.hasContent}`)
        lines.push('```')
        lines.push(info.sample)
        lines.push('```')
      }
    } else {
      lines.push('Sample (emails masked):')
      lines.push('```')
      lines.push(d.sample || '')
      lines.push('```')
    }
    if (d.shot) lines.push(`- Screenshot: \`${d.shot}\``)
    if (d.error) lines.push(`- Error: ${d.error}`)
    lines.push('')
  }
  lines.push('## Viewports')
  lines.push('')
  for (const [w, v] of Object.entries(r.viewports)) {
    lines.push(`- **${w}px**: overflow=${v.overflow} (doc ${v.docScrollWidth}/${v.docClientWidth}) → **${pass(v.pass)}** — \`${v.shot}\``)
  }
  lines.push('')
  lines.push('## Mobile reachability')
  lines.push('')
  for (const [k, v] of Object.entries(r.checks.mobileReach || {})) {
    lines.push(`- ${k}: ${v}`)
  }
  lines.push('')
  lines.push('## Screenshots')
  lines.push('')
  for (const s of r.screenshots) lines.push(`- \`${s}\``)
  lines.push('')
  lines.push('## Notes')
  lines.push('')
  lines.push('- Credentials sourced from local `backend/.env` bootstrap admin (not printed). Primary `.e2e-credentials.json` is a student account and was not used for Admin shell.')
  lines.push('- Preview served from this worktree on port 5000; API from primary checkout uvicorn on 8000.')
  lines.push('- Probe helpers (`_*.mjs`, `.smoke-admin.json`, `smoke-raw.json`) are local-only and must not be committed.')
  lines.push('')
  return lines.join('\n')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
