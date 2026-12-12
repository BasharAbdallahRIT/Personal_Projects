// Visual check: screenshots of key states at several widths in both themes, plus
// automated checks for horizontal overflow, cut-off text, small tap targets
// (phones/tablets) and axe-core WCAG 2.2 AA violations.
// Usage: node scripts/screenshots.mjs [outDir] [baseUrl] [apiUrl]
// Needs the dev server (npm run dev) and the API running.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const OUT = process.argv[2] || 'screenshots'
const BASE = process.argv[3] || 'http://localhost:5173'
const API = process.argv[4] || 'http://localhost:8000'
const WIDTHS = [[360, 780], [390, 844], [768, 1024], [1280, 720], [1440, 900]]
const THEMES = ['light', 'dark']
const TERM = 'Spring 2027'
const DEMO = ['MATH 181', 'UWRT 150', 'PSYC 101', 'EEEE 281', 'BIOG 140']
const AXE_WIDTHS = [390, 1440]

mkdirSync(OUT, { recursive: true })
const catalog = await (await fetch(`${API}/courses?term=${encodeURIComponent(TERM)}`)).json()
const pick = (keys) => keys.map((k) => catalog.find((c) => c.course_key === k)).filter(Boolean)
const tbdCourse = catalog.find((c) => c.timing === 'tbd')
const prefs = (extra = {}) => ({ instructors: {}, daysOff: [], earliest: '', latest: '', maxGap: '', blocked: [], locked: [], ignoreFull: false, excludeCommonHour: true, ...extra })
const plan = (selected, extra) => ({ term: TERM, selected, prefs: prefs(extra) })

const browser = await chromium.launch()
const report = []
const AXE = readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8')

async function open(width, height, theme, storedPlan) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme })
  await context.addInitScript(([t, p]) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.clear()
    localStorage.setItem('rit-dubai-planner-theme', JSON.stringify(t))
    localStorage.setItem('rit-dubai-planner-keyhint-v1', 'true')
    if (p) localStorage.setItem('rit-dubai-planner-v2', JSON.stringify(p))
  }, [theme, storedPlan])
  const page = await context.newPage()
  await page.goto(BASE, { waitUntil: 'networkidle' })
  return { context, page }
}

async function audit(page) {
  await page.addScriptTag({ content: AXE })
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 4).map((n) => `${n.target.join(' ')} :: ${n.failureSummary.split('\n')[1] || ''}`.slice(0, 220)) }))
  })
}

const measure = (page) => page.evaluate(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
  const cut = (el) => visible(el) && el.scrollWidth > el.clientWidth + 1
  const smallTargets = []
  if (window.innerWidth < 1024) {
    for (const el of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, summary, [role="switch"]')) {
      if (!visible(el) || el.closest('.sr-only, [aria-hidden="true"], p, dialog:not([open])') || el.matches('[class*="skip"]')) continue
      const r = el.getBoundingClientRect()
      let w = r.width, h = r.height
      const b = getComputedStyle(el, '::before')
      if (b.content !== 'none' && b.position === 'absolute') { w = Math.max(w, parseFloat(b.width) || 0); h = Math.max(h, parseFloat(b.height) || 0) }
      const lab = el.parentElement?.closest('label')
      if (lab) { const lr = lab.getBoundingClientRect(); w = Math.max(w, lr.width); h = Math.max(h, lr.height) }
      if (el.closest('[aria-label="Weekly calendar"]')) continue // block size follows class length; details open on tap
      if (w < 43.5 || h < 43.5) smallTargets.push(`${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(w)}x${Math.round(h)}`)
    }
  }
  return {
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
    clipped: [...document.querySelectorAll('[aria-label="Weekly calendar"] button [class*="bCode"], [aria-label="Weekly calendar"] button [class*="tFull"], [aria-label="Weekly calendar"] button [class*="tShort"], [class*="bandLabel"]')]
      .filter(cut).map((el) => el.textContent.slice(0, 30)),
    smallTargets: [...new Set(smallTargets)],
  }
})

async function snap(page, name, fullPage = false) {
  const w = page.viewportSize().width
  const axe = AXE_WIDTHS.includes(w) ? await audit(page) : []
  const metrics = await measure(page)
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage })
  report.push({ name, ...metrics, axe })
}

const generate = async (page) => {
  await page.getByRole('button', { name: /Generate schedules/ }).last().click()
  await page.waitForSelector('[aria-label="Weekly calendar"], [role="alert"]', { timeout: 20000 })
  await page.waitForTimeout(400)
}

for (const theme of THEMES) {
  for (const [w, h] of WIDTHS) {
    const tag = `${w}-${theme}`
    const mobile = w < 1024
    const top = (page) => page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('main')?.scrollTo(0, 0) })

    let { context, page } = await open(w, h, theme, null)
    await snap(page, `empty-${tag}`, mobile)
    await page.getByRole('button', { name: 'Try demo' }).click()
    await page.waitForSelector('[aria-label="Weekly calendar"]', { timeout: 20000 })
    await page.waitForTimeout(400)
    await top(page)
    await snap(page, `demo-${tag}`)
    await context.close()

    ;({ context, page } = await open(w, h, theme, plan(pick(DEMO))))
    await snap(page, `courses-${tag}`, mobile)
    await generate(page)
    await top(page)
    await snap(page, `results-${tag}`, mobile)
    const block = page.locator('[aria-label="Weekly calendar"] button').first()
    await block.scrollIntoViewIfNeeded()
    await block.click()
    await page.waitForTimeout(350)
    await snap(page, `${w < 768 ? 'sheet' : 'popover'}-${tag}`)
    await context.close()

    ;({ context, page } = await open(w, h, theme, plan(pick(DEMO), { daysOff: ['M', 'T', 'W', 'R', 'F'] })))
    await generate(page)
    await snap(page, `nosolution-${tag}`, mobile)
    await context.close()

    if (tbdCourse) {
      ;({ context, page } = await open(w, h, theme, plan([...pick(['UWRT 150', 'PSYC 101']), tbdCourse])))
      await generate(page)
      await top(page)
      await snap(page, `tbd-${tag}`, mobile)
      await context.close()
    }
  }
}

await browser.close()
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 1))
const bad = report.filter((r) => r.overflowX || r.clipped.length || r.smallTargets.length || r.axe.length)
console.log(`${report.length} screenshots -> ${OUT}`)
console.log(bad.length ? `Issues: ${JSON.stringify(bad, null, 1)}` : 'No horizontal overflow, cut-off text, small tap targets or axe violations.')
