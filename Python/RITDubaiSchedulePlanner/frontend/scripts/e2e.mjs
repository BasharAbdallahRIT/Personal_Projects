// Interaction check for the planner UI (needs `npm run dev` and the API running).
// Usage: node scripts/e2e.mjs [baseUrl]
import { chromium } from 'playwright'

const BASE = process.argv[2] || 'http://localhost:5173'
const results = []
const check = async (name, fn) => {
  try { await fn(); results.push(['PASS', name]) } catch (e) { results.push(['FAIL', name, e.message.split('\n')[0]]) }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg) }

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
await context.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); sessionStorage.setItem('seeded', '1') } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(BASE, { waitUntil: 'networkidle' })

const search = page.getByRole('combobox', { name: 'Search courses' })

await check('generate is disabled without courses', async () => {
  expect(await page.getByRole('button', { name: /Generate schedules/ }).last().getAttribute('aria-disabled') === 'true', 'not aria-disabled')
})

await check('combobox: type, arrow keys, Enter adds course', async () => {
  await search.fill('math 181')
  await page.waitForSelector('[role="listbox"] [role="option"]')
  expect(await search.getAttribute('aria-expanded') === 'true', 'aria-expanded not true')
  await search.press('Enter')
  await page.getByText('Calculus I', { exact: true }).first().waitFor()
  await search.fill('writing seminar')
  await page.waitForTimeout(200)
  await search.press('ArrowDown'); await search.press('ArrowUp'); await search.press('Enter')
  expect(await page.getByRole('button', { name: 'Remove UWRT 150' }).count() === 1, 'UWRT 150 not added')
  await search.press('Escape')
  expect(await search.inputValue() === '', 'Escape did not clear')
})

await check('instructor fuzzy search finds a course', async () => {
  await search.fill('gafoor')
  await page.locator('[role="option"]', { hasText: 'MATH 181' }).first().waitFor({ timeout: 3000 })
  await search.fill('')
  await page.waitForTimeout(200)
})

await check('attribute multi-select filters with chips', async () => {
  await page.getByRole('button', { name: /^Attributes/ }).click()
  await page.getByRole('dialog', { name: 'Filter by attribute' }).getByRole('checkbox', { name: /SciPrin/ }).first().check()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /Remove .* filter/ }).waitFor()
  await page.locator('[role="option"]').first().waitFor({ timeout: 3000 })
  await page.getByRole('button', { name: /Remove .* filter/ }).click()
})

await check('blocked-time dialog: preset, add, focus returns', async () => {
  const add = page.getByRole('button', { name: 'Add', exact: true })
  await add.click()
  const dlg = page.getByRole('dialog', { name: 'Block a time' })
  await dlg.waitFor()
  await dlg.getByRole('button', { name: 'Lunch' }).click()
  await dlg.getByRole('button', { name: 'Add blocked time' }).click()
  await page.getByRole('button', { name: 'Remove Lunch' }).waitFor()
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => document.activeElement?.textContent?.includes('Add')), 'focus not restored to Add')
  await page.getByRole('button', { name: 'Remove Lunch' }).click()
})

await check('days off and max gap controls update', async () => {
  const daysOff = page.getByRole('group', { name: 'Days off' })
  await daysOff.getByRole('button', { name: 'Fri', exact: true }).click()
  expect(await daysOff.getByRole('button', { name: 'Fri', exact: true }).getAttribute('aria-pressed') === 'true', 'day not pressed')
  await page.getByRole('radio', { name: '2h' }).click()
  expect(await page.getByRole('radio', { name: '2h' }).getAttribute('aria-checked') === 'true', 'gap not set')
  await page.getByRole('radio', { name: 'Any' }).click()
})

await check('generate shows calendar with labelled blocks', async () => {
  await page.getByRole('button', { name: /Generate schedules/ }).last().click()
  await page.waitForSelector('[aria-label="Weekly calendar"] button')
  const label = await page.locator('[aria-label="Weekly calendar"] button').first().getAttribute('aria-label')
  expect(/(Monday|Tuesday|Wednesday|Thursday|Friday) \d/.test(label), `bad block label: ${label}`)
})

await check('arrow keys page through schedules', async () => {
  await page.locator('body').click({ position: { x: 900, y: 5 } })
  const before = await page.getByRole('button', { name: /Schedule 1 of/ }).count()
  await page.keyboard.press('ArrowRight')
  expect(before === 1 && (await page.getByRole('button', { name: /Schedule 2 of/ }).count()) === 1, 'did not move to 2')
  await page.keyboard.press('ArrowLeft')
})

await check('sort by fewest days reorders', async () => {
  await page.getByRole('combobox', { name: 'Sort schedules by' }).selectOption('days')
  await page.getByRole('button', { name: /Schedule 1 of/ }).waitFor()
})

await check('jump list opens and selects', async () => {
  await page.getByRole('button', { name: /Jump to another schedule/ }).click()
  await page.getByRole('listbox', { name: 'Schedules' }).getByRole('button').nth(2).click()
  await page.getByRole('button', { name: /Schedule 3 of/ }).waitFor()
})

await check('block click pins a details popover; Escape closes', async () => {
  await page.locator('[aria-label="Weekly calendar"] button').first().click()
  await page.getByRole('dialog', { name: /details/ }).waitFor()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  expect(await page.getByRole('dialog', { name: /details/ }).count() === 0, 'popover still open')
})

await check('copy class numbers to clipboard with toast', async () => {
  await page.getByRole('button', { name: 'Copy class #s' }).click()
  await page.getByText('Class numbers copied').waitFor()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(/^\d{5} {2}[A-Z]{4} /m.test(text), `clipboard: ${text.slice(0, 40)}`)
})

await check('.ics export downloads a calendar', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '.ics' }).click()])
  expect(dl.suggestedFilename().endsWith('.ics'), dl.suggestedFilename())
})

await check('PNG export (lazy loaded) downloads an image', async () => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name: 'PNG' }).click()])
  expect(dl.suggestedFilename().endsWith('.png'), dl.suggestedFilename())
})

await check('save schedule, then open it from the drawer', async () => {
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByText('Schedule saved').waitFor()
  await page.getByRole('button', { name: /Saved schedules \(1\)/ }).click()
  const drawer = page.getByRole('dialog', { name: 'Saved schedules' })
  await drawer.waitFor()
  await drawer.getByRole('button', { name: /Spring 2027/ }).click()
  await page.getByText('Saved schedule opened').waitFor()
})

await check('print stylesheet hides the sidebar', async () => {
  await page.emulateMedia({ media: 'print' })
  expect(!(await page.locator('aside').isVisible()), 'aside visible in print')
  expect(await page.locator('[aria-label="Weekly calendar"]').isVisible(), 'calendar hidden in print')
  await page.emulateMedia({ media: 'screen' })
})

const scheduleCount = async () => {
  const name = await page.getByRole('button', { name: /Schedule \d+ of \d+/ }).first().getAttribute('aria-label')
    || await page.getByRole('button', { name: /Schedule \d+ of \d+/ }).first().textContent()
  return Number(/of (\d+)/.exec(name)[1])
}

await check('common hour: switch on by default, band, stale results, regenerate', async () => {
  const sw = page.getByRole('switch', { name: 'Exclude common hour' })
  expect(await sw.isChecked(), 'switch not on by default')
  await page.getByText(/Common hour \(Mon\/Wed .*\) isn't counted as a gap\./).waitFor()
  await page.getByRole('radio', { name: '30m' }).click()
  await page.getByRole('button', { name: /Generate schedules/ }).last().click()
  await page.getByRole('button', { name: /Schedule 1 of/ }).waitFor()
  const on = await scheduleCount()
  // the band only appears on days with classes before and after it: page until a schedule has one
  const band = page.locator('[aria-label="Weekly calendar"]').getByText('Common hour').first()
  for (let i = 0; i < 25 && !(await band.count()); i++) {
    if (await page.getByRole('button', { name: 'Next schedule' }).isDisabled()) break
    await page.getByRole('button', { name: 'Next schedule' }).click()
  }
  await band.waitFor({ timeout: 3000 })
  await sw.click()
  expect(!(await sw.isChecked()), 'switch did not turn off')
  await page.getByText('Common hour counts toward gaps.').waitFor()
  await page.getByText('Common hour setting changed').waitFor()
  await page.getByRole('button', { name: 'Regenerate' }).click()
  await page.getByText('Common hour setting changed').waitFor({ state: 'detached' })
  const off = (await page.getByText('No schedule fits these constraints').count()) ? 0 : await scheduleCount()
  expect(off <= on, `off ${off} > on ${on}`)
  await sw.click()
  await page.getByRole('radio', { name: 'Any' }).click()
})

await check('common hour info tooltip opens from the keyboard', async () => {
  await page.getByRole('button', { name: 'About the common hour' }).focus()
  await page.getByRole('tooltip').filter({ hasText: 'no classes in this window in the published schedule' }).waitFor()
  await page.keyboard.press('Escape')
})

await check('keep lunch free (Tue/Thu) presets add one blocked time', async () => {
  const group = page.getByRole('group', { name: 'Keep lunch free (Tue/Thu)' })
  await group.getByRole('button', { name: '12pm–1pm' }).click()
  await page.getByRole('button', { name: 'Remove Tue/Thu lunch' }).waitFor()
  await group.getByRole('button', { name: '12:30pm–1:30pm' }).click()
  expect(await page.getByRole('button', { name: 'Remove Tue/Thu lunch' }).count() === 1, 'lunch preset duplicated')
  await group.getByRole('button', { name: '12:30pm–1:30pm' }).click()
  expect(await page.getByRole('button', { name: 'Remove Tue/Thu lunch' }).count() === 0, 'lunch preset not removed')
})

await check('no-solution shows blocker and one-click relax works', async () => {
  const daysOff = page.getByRole('group', { name: 'Days off' })
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu']) await daysOff.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('button', { name: /Generate schedules/ }).last().click()
  await page.getByText('No schedule fits these constraints').waitFor()
  await page.getByRole('button', { name: /^Allow Mon, Tue, Wed/ }).click()
  await page.waitForSelector('[aria-label="Weekly calendar"]')
})

await check('theme toggle persists across reload', async () => {
  const before = await page.evaluate(() => document.documentElement.dataset.theme)
  await page.getByRole('button', { name: /Switch to (light|dark) theme/ }).click()
  await page.reload({ waitUntil: 'networkidle' })
  const after = await page.evaluate(() => document.documentElement.dataset.theme)
  expect(after !== before, `theme ${before} -> ${after}`)
})

await check('single term: no term selector, Spring 2027 shown', async () => {
  expect(await page.getByRole('radiogroup', { name: 'Term' }).count() === 0, 'term selector still shown')
  await page.getByText('Spring 2027', { exact: true }).first().waitFor()
  await page.getByText('Built from the published RIT Dubai Spring 2027 class schedule', { exact: false }).waitFor()
})

await check('demo runs isolated and Exit restores the plan', async () => {
  await page.getByRole('button', { name: 'Reset plan' }).click().catch(() => {})
  await search.fill('writing seminar')
  await page.locator('[role="option"]').first().waitFor()
  await search.press('Enter')
  await page.getByRole('radio', { name: '1h' }).click()
  await page.getByRole('button', { name: 'Try demo' }).click()
  await page.getByRole('region', { name: 'Demo mode' }).waitFor()
  await page.locator('[aria-label="Weekly calendar"]').waitFor({ timeout: 15000 })
  const daysOff = page.getByRole('group', { name: 'Days off' })
  expect(await daysOff.getByRole('button', { name: 'Fri', exact: true }).getAttribute('aria-pressed') === 'true', 'demo prefs not applied')
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('rit-dubai-planner-v2')))
  expect(!stored.prefs.daysOff.includes('F') && stored.prefs.maxGap === '60', 'demo leaked into storage')
  await page.getByRole('button', { name: 'Exit demo' }).click()
  expect(await page.getByRole('region', { name: 'Demo mode' }).count() === 0, 'banner still shown')
  expect(await daysOff.getByRole('button', { name: 'Fri', exact: true }).getAttribute('aria-pressed') === 'false', 'Friday off leaked from demo')
  expect(await page.getByRole('radio', { name: '1h' }).getAttribute('aria-checked') === 'true', 'max gap not restored')
  expect(await page.getByRole('button', { name: 'Remove UWRT 150' }).count() === 1, 'courses not restored')
})

await check('changing a preference marks results stale; Regenerate refreshes', async () => {
  await page.getByRole('button', { name: /Generate schedules/ }).last().click()
  await page.locator('[aria-label="Weekly calendar"]').waitFor({ timeout: 15000 })
  await page.getByRole('radio', { name: 'Any' }).click()
  await page.getByText('Your plan changed. These results are out of date.').waitFor()
  await page.getByRole('button', { name: 'Regenerate' }).click()
  await page.getByText('Your plan changed').waitFor({ state: 'detached' })
})

await check('TBD-only course shows a clear note', async () => {
  const tbd = await page.evaluate(async () => {
    const r = await fetch('http://localhost:8000/courses?term=Spring%202027')
    return (await r.json()).find((c) => c.timing === 'tbd').course_key
  })
  await search.fill(tbd)
  await page.locator('[role="option"]', { hasText: 'Time TBD' }).first().waitFor()
  await search.press('Enter')
  await page.getByText('No scheduled times yet, can’t be placed on the calendar.').first().waitFor()
  await page.getByRole('button', { name: `Remove ${tbd}` }).click()
})

await check('share link restores the setup in a fresh browser, with Undo', async () => {
  await page.getByRole('button', { name: 'Share setup link' }).click()
  await page.getByText('Link copied').waitFor()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(/#plan=[A-Za-z0-9_-]+$/.test(url), `bad url ${url}`)
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const p2 = await ctx2.newPage()
  await p2.goto(url.replace(/^https?:\/\/[^/]+/, BASE), { waitUntil: 'networkidle' })
  await p2.getByText(/Loaded a shared setup/).waitFor()
  expect(await p2.getByRole('button', { name: 'Remove UWRT 150' }).count() === 1, 'course not restored from link')
  expect(!(await p2.evaluate(() => location.hash)), 'hash not cleared')
  await p2.getByRole('button', { name: 'Undo' }).click()
  expect(await p2.getByRole('button', { name: 'Remove UWRT 150' }).count() === 0, 'undo did not restore')
  await ctx2.close()
})

await check('old Fall 2026 storage is dropped without errors', async () => {
  const ctx3 = await browser.newContext()
  await ctx3.addInitScript(() => {
    localStorage.setItem('rit-dubai-planner-v2', JSON.stringify({ term: 'Fall 2026', selected: [{ course_key: 'MATH 181' }], prefs: { daysOff: ['F'] } }))
    localStorage.setItem('rit-dubai-planner-saved-v1', '{"broken":')
  })
  const p3 = await ctx3.newPage()
  const errs = []
  p3.on('pageerror', (e) => errs.push(e.message))
  await p3.goto(BASE, { waitUntil: 'networkidle' })
  await p3.getByText('Plan your week').waitFor()
  expect(errs.length === 0, errs.join(' | '))
  await ctx3.close()
})

await check('no uncaught page errors', async () => { expect(errors.length === 0, errors.join(' | ')) })

await browser.close()
for (const r of results) console.log(r.join('  '))
const failed = results.filter((r) => r[0] === 'FAIL').length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
