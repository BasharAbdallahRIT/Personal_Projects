// Renders the social preview (public/og.png, 1200x630) and the touch icons
// (public/apple-touch-icon.png 180x180, public/icon-512.png) with Playwright.
// Usage: node scripts/og-image.mjs
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const font = readFileSync(new URL('../public/fonts/inter-latin-wght.woff2', import.meta.url)).toString('base64')
const css = `
@font-face { font-family: Inter; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { font-family: Inter, sans-serif; background: #0b0b0d; color: #f4f4f5; }
`
const block = (x, y, h, c, code, time) => `
  <div style="position:absolute;left:${x}px;top:${y}px;width:104px;height:${h}px;border-radius:10px;
    background:color-mix(in srgb, ${c} 22%, #16161a);border:1px solid color-mix(in srgb, ${c} 35%, transparent);border-left:4px solid ${c};padding:8px 10px">
    <div style="font-size:14px;font-weight:700;white-space:nowrap;color:color-mix(in srgb, ${c} 75%, #fff)">${code}</div>
    <div style="font-size:12px;color:#c4c4cc;margin-top:2px">${time}</div>
  </div>`

const og = `<!doctype html><html><head><style>${css}</style></head><body>
<div style="width:1200px;height:630px;position:relative;overflow:hidden;padding:72px;
  background:radial-gradient(900px 500px at 85% 20%, rgba(247,105,2,0.18), transparent 60%), #0b0b0d">
  <div style="display:flex;align-items:center;gap:16px">
    <div style="width:56px;height:56px;border-radius:14px;background:#f76902;display:grid;place-items:center">
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="#0b0b0d" stroke-width="2.4" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>
    </div>
    <span style="font-size:26px;font-weight:600;color:#a1a1aa">Unofficial student planner</span>
  </div>
  <h1 style="margin-top:56px;font-size:64px;line-height:1.05;font-weight:700;letter-spacing:-0.03em;max-width:540px">RIT Dubai Schedule Planner</h1>
  <p style="margin-top:28px;font-size:30px;color:#c4c4cc;max-width:520px;line-height:1.3">Spring 2027. Ranked, clash-free weekly schedules in seconds.</p>
  <div style="position:absolute;right:64px;top:150px;width:470px;height:400px;border-radius:20px;border:1px solid #27272a;background:#121215">
    <div style="display:flex;justify-content:space-around;padding:14px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:15px;font-weight:600">
      <span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span>
    </div>
    ${block(12, 70, 80, '#7c83ff', 'MATH 181', '9:00–10:20')}
    ${block(126, 70, 80, '#3ecf8e', 'UWRT 150', '9:00–10:20')}
    ${block(240, 70, 80, '#7c83ff', 'MATH 181', '9:00–10:20')}
    ${block(354, 70, 80, '#3ecf8e', 'UWRT 150', '9:00–10:20')}
    ${block(126, 196, 80, '#f5b041', 'PSYC 101', '12:30–1:50')}
    ${block(354, 196, 80, '#f5b041', 'PSYC 101', '12:30–1:50')}
    ${block(12, 236, 110, '#e879f9', 'BIOG 140', '1:05–2:55')}
    ${block(240, 236, 110, '#e879f9', 'BIOG 140', '1:05–2:55')}
  </div>
</div></body></html>`

const icon = (size) => `<!doctype html><html><head><style>${css} body{background:#f76902}</style></head><body>
<div style="width:${size}px;height:${size}px;display:grid;place-items:center;background:#f76902">
  <svg viewBox="0 0 24 24" width="${size * 0.56}" height="${size * 0.56}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>
</div></body></html>`

const browser = await chromium.launch()
const shot = async (html, w, h, path) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } })
  await page.setContent(html)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: new URL(`../public/${path}`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') })
  await page.close()
}
await shot(og, 1200, 630, 'og.png')
await shot(icon(180), 180, 180, 'apple-touch-icon.png')
await shot(icon(512), 512, 512, 'icon-512.png')
await browser.close()
console.log('wrote public/og.png, public/apple-touch-icon.png, public/icon-512.png')
