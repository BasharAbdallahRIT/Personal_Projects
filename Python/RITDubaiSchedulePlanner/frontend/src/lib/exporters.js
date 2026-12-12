// Assumed instructional periods (see README). Classes repeat weekly within these dates.
export const TERM_DATES = {
  'Fall 2026': { start: '2026-08-31', end: '2026-12-11' },
  'Spring 2027': { start: '2027-01-18', end: '2027-05-07' },
}

const ICS_DAY = { M: 'MO', T: 'TU', W: 'WE', R: 'TH', F: 'FR', S: 'SA', U: 'SU' }
const JS_DAY = { U: 0, M: 1, T: 2, W: 3, R: 4, F: 5, S: 6 }

const pad = (n) => String(n).padStart(2, '0')
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

function firstOccurrence(startIso, dayCodes) {
  const start = new Date(`${startIso}T00:00:00`)
  let best = null
  for (const d of dayCodes) {
    const diff = (JS_DAY[d] - start.getDay() + 7) % 7
    const date = new Date(start)
    date.setDate(start.getDate() + diff)
    if (!best || date < best) best = date
  }
  return best
}

const dateStamp = (date, hhmm) => `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${hhmm.replace(':', '')}00`

export function buildIcs(schedule, term) {
  const dates = TERM_DATES[term]
  const until = dates.end.replace(/-/g, '') + 'T235959Z'
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RIT Dubai Schedule Planner//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Dubai', 'BEGIN:STANDARD', 'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0400', 'TZOFFSETTO:+0400', 'TZNAME:+04', 'END:STANDARD', 'END:VTIMEZONE',
  ]
  for (const course of schedule.courses) {
    for (const s of course.sections) {
      s.meetings.forEach((m, i) => {
        const first = firstOccurrence(dates.start, m.days)
        const desc = [`Class #${s.class_no} · Section ${s.section}`, s.instructor && `Instructor: ${s.instructor}`,
          s.reservation_note && `Seat reservation: ${s.reservation_note}`].filter(Boolean).join('\n')
        lines.push(
          'BEGIN:VEVENT',
          `UID:${term.replace(/\s/g, '')}-${s.class_no}-${i}@rit-dubai-planner`,
          `DTSTAMP:${now}`,
          `DTSTART;TZID=Asia/Dubai:${dateStamp(first, m.start)}`,
          `DTEND;TZID=Asia/Dubai:${dateStamp(first, m.end)}`,
          `RRULE:FREQ=WEEKLY;BYDAY=${m.days.map((d) => ICS_DAY[d]).join(',')};UNTIL=${until}`,
          `SUMMARY:${esc(`${course.course_key} ${m.kind !== 'Class' ? m.kind : ''}`.trim())}`,
          `LOCATION:${esc(m.online ? 'Online' : m.room || 'TBD')}`,
          `DESCRIPTION:${esc(desc)}`,
          'END:VEVENT',
        )
      })
    }
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

function download(href, filename) {
  const a = document.createElement('a')
  a.href = href
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}

const baseName = (term, rank) => `${term.replace(/\s/g, '-')}-schedule-${rank}`

export function downloadIcs(schedule, term) {
  const blob = new Blob([buildIcs(schedule, term)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  download(url, `${baseName(term, schedule.rank)}.ics`)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** PNG export loads html-to-image only when used, keeping it out of the main bundle. */
export async function downloadPng(node, term, rank) {
  const { toPng } = await import('html-to-image')
  const bg = getComputedStyle(document.body).backgroundColor
  const dataUrl = await toPng(node, { pixelRatio: 2, backgroundColor: bg, cacheBust: true })
  download(dataUrl, `${baseName(term, rank)}.png`)
}

/** Class numbers one per line, ready to paste into SIS. */
export function classNumberList(schedule) {
  return schedule.courses
    .flatMap((c) => c.sections.map((s) => `${s.class_no}  ${c.course_key} ${s.section}`))
    .join('\n')
}
