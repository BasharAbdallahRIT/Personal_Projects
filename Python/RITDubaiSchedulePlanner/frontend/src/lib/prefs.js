export const EMPTY_PREFS = {
  instructors: {},   // course_key -> { name: 'prefer' | 'avoid' }
  daysOff: [],
  earliest: '',
  latest: '',
  maxGap: '',
  blocked: [],       // { id, label, days: [], start, end }
  locked: [],
  ignoreFull: false,
  excludeCommonHour: true, // don't count the detected common hour as gap time
}


export const BLOCK_PRESETS = [
  { label: 'Prayer', days: ['M', 'T', 'W', 'R'], start: '12:15', end: '12:45' },
  { label: 'Lunch', days: ['M', 'T', 'W', 'R', 'F'], start: '12:00', end: '13:00' },
  { label: 'Commute', days: ['M', 'T', 'W', 'R', 'F'], start: '07:30', end: '08:30' },
  { label: 'Work', days: ['M', 'W'], start: '17:00', end: '21:00' },
  { label: 'Friday prayer', days: ['F'], start: '12:00', end: '14:00' },
]

/** Tue/Thu have no common hour, so offer a one-tap way to keep lunch free there. */
export const LUNCH_TR_PRESETS = [
  { start: '12:00', end: '13:00' },
  { start: '12:30', end: '13:30' },
]
export const LUNCH_TR_LABEL = 'Tue/Thu lunch'
export const isLunchTR = (b) => b.label === LUNCH_TR_LABEL && b.days.length === 2 && b.days.includes('T') && b.days.includes('R')

export const MAX_GAP_OPTIONS = [
  { value: '', label: 'Any' },
  { value: '30', label: '30m' },
  { value: '60', label: '1h' },
  { value: '120', label: '2h' },
  { value: '180', label: '3h' },
]

export const TYPICAL_MAX_CREDITS = 18

let seq = 0
export const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`

/** Accept prefs saved by older versions (blocked used a single `day`). */
export function migratePrefs(p) {
  const prefs = { ...EMPTY_PREFS, ...(p || {}) }
  prefs.blocked = (prefs.blocked || []).map((b) => ({
    id: b.id || newId(),
    label: b.label || 'Blocked',
    days: b.days || (b.day ? [b.day] : []),
    start: b.start,
    end: b.end,
  }))
  return prefs
}

/** Translate UI preferences into the /generate request (API contract unchanged). */
export function toRequest(term, selected, prefs) {
  const preferred = {}
  const excluded = {}
  for (const [course, choices] of Object.entries(prefs.instructors)) {
    if (!selected.some((c) => c.course_key === course)) continue
    for (const [name, v] of Object.entries(choices)) {
      const target = v === 'prefer' ? preferred : excluded
      ;(target[course] ||= []).push(name)
    }
  }
  const blocked = []
  for (const b of prefs.blocked) {
    if (!b.start || !b.end || b.end <= b.start) continue
    if (b.days.length) for (const day of b.days) blocked.push({ day, start: b.start, end: b.end })
    else blocked.push({ day: null, start: b.start, end: b.end })
  }
  return {
    term,
    courses: selected.map((c) => c.course_key),
    top_n: 25,
    constraints: {
      preferred_instructors: preferred,
      excluded_instructors: excluded,
      days_off: prefs.daysOff,
      earliest_start: prefs.earliest || null,
      latest_end: prefs.latest || null,
      max_gap: prefs.maxGap === '' ? null : Number(prefs.maxGap),
      blocked,
      locked: prefs.locked,
      ignore_full: Boolean(prefs.ignoreFull),
      exclude_common_hour: prefs.excludeCommonHour !== false,
    },
  }
}

export const RELAX_LABEL = {
  excluded_instructor: 'Turn off avoided instructors',
  days_off: 'Allow classes on days off',
  time_window: 'Remove start / end limits',
  blocked_time: 'Remove blocked times',
  locked_section: 'Unlock sections',
  max_gap: 'Remove max gap',
  full_section: 'Show full sections',
}

const DAY_SHORT = { M: 'Mon', T: 'Tue', W: 'Wed', R: 'Thu', F: 'Fri' }
const PLURAL_DAY = { M: 'Mondays', T: 'Tuesdays', W: 'Wednesdays', R: 'Thursdays', F: 'Fridays' }

/** Button text for a one-tap relax action, specific where it helps ("Allow Fridays"). */
export function relaxLabel(name, daysOff = []) {
  if (name === 'days_off' && daysOff.length) {
    const sorted = [...daysOff].sort((a, b) => 'MTWRF'.indexOf(a) - 'MTWRF'.indexOf(b))
    // full names for one or two days ("Allow Fridays"), short ones beyond that so the button stays compact
    const days = sorted.map((d) => (sorted.length > 2 ? DAY_SHORT[d] : PLURAL_DAY[d]) || d)
    return `Allow ${days.length > 1 ? `${days.slice(0, -1).join(', ')} and ${days.at(-1)}` : days[0]}`
  }
  return RELAX_LABEL[name] || name
}

export function relax(prefs, name) {
  switch (name) {
    case 'excluded_instructor': {
      const instructors = Object.fromEntries(Object.entries(prefs.instructors).map(([c, ch]) =>
        [c, Object.fromEntries(Object.entries(ch).filter(([, v]) => v !== 'avoid'))]))
      return { ...prefs, instructors }
    }
    case 'days_off': return { ...prefs, daysOff: [] }
    case 'time_window': return { ...prefs, earliest: '', latest: '' }
    case 'blocked_time': return { ...prefs, blocked: [] }
    case 'locked_section': return { ...prefs, locked: [] }
    case 'max_gap': return { ...prefs, maxGap: '' }
    case 'full_section': return { ...prefs, ignoreFull: false }
    default: return prefs
  }
}
