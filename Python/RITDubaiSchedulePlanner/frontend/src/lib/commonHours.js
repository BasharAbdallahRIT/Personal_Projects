import { DAY_LABEL, fmtRange } from './format'

/**
 * Group detected windows that share the same times:
 * [{day:'M',start,end},{day:'W',...}] -> [{days:['M','W'], start, end}]
 */
export function groupWindows(windows = []) {
  const groups = []
  for (const w of windows) {
    const g = groups.find((x) => x.start === w.start && x.end === w.end)
    if (g) g.days.push(w.day)
    else groups.push({ days: [w.day], start: w.start, end: w.end })
  }
  return groups
}

/** "Mon/Wed 12:05–1:05pm" (several groups joined with "; "). */
export const windowText = (windows) =>
  groupWindows(windows).map((g) => `${g.days.map((d) => DAY_LABEL[d]).join('/')} ${fmtRange(g.start, g.end)}`).join('; ')

/** "Mon/Wed" for the tooltip sentence. */
export const windowDays = (windows) => [...new Set(windows.map((w) => DAY_LABEL[w.day]))].join('/')
