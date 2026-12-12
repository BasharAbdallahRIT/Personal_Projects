/**
 * Pure layout rules for the weekly calendar: which common-hour bands to show,
 * the visible hour range, and where each band sits. Times are minutes since
 * midnight; events are { day, start, end }.
 */

export const MIN_HOURS = 6        // the grid always spans at least this many hours
export const BAND_LABEL_MIN_PX = 24 // shorter bands get no visible label (accessible name only)

const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/**
 * A band is shown on a day only when it sits between that day's classes:
 * some class starts before it and some class ends after it. A band before
 * the day's first class (or after its last) carries no information, so it is
 * hidden. Days without classes, or without a window, get no band.
 */
export function bandsToShow(windows = [], events = []) {
  const out = []
  for (const w of windows) {
    const start = toMin(w.start)
    const end = toMin(w.end)
    const today = events.filter((e) => e.day === w.day)
    const before = today.some((e) => e.start < start)
    const after = today.some((e) => e.end > end)
    if (before && after) out.push({ day: w.day, start, end, label: 'Common hour', startText: w.start, endText: w.end })
  }
  return out
}

/** Whole hours [startH, endH] covering every event and every shown band, at least MIN_HOURS tall. */
export function visibleRange(events = [], bands = []) {
  const items = [...events, ...bands]
  if (!items.length) return { startH: 9, endH: 17 }
  const startH = Math.floor(Math.min(...items.map((x) => x.start)) / 60)
  const endH = Math.ceil(Math.max(...items.map((x) => x.end)) / 60)
  return { startH, endH: Math.max(endH, startH + MIN_HOURS) }
}

/**
 * Position of a band inside the range, clipped to it. Returns null when
 * nothing of it is visible. showLabel is false when the visible part is too
 * short for the label, so a label is never drawn cut in half.
 */
export function bandLayout(band, { startH, endH }, hourPx) {
  const lo = startH * 60
  const hi = endH * 60
  const a = Math.max(band.start, lo)
  const b = Math.min(band.end, hi)
  if (b <= a) return null
  const total = hi - lo
  return {
    topPct: ((a - lo) / total) * 100,
    heightPct: ((b - a) / total) * 100,
    showLabel: ((b - a) / 60) * hourPx >= BAND_LABEL_MIN_PX,
  }
}
