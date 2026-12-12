export const DAYS = ['M', 'T', 'W', 'R', 'F']
export const ALL_DAYS = ['M', 'T', 'W', 'R', 'F', 'S', 'U']
export const DAY_LABEL = { M: 'Mon', T: 'Tue', W: 'Wed', R: 'Thu', F: 'Fri', S: 'Sat', U: 'Sun' }
export const DAY_NAME = { M: 'Monday', T: 'Tuesday', W: 'Wednesday', R: 'Thursday', F: 'Friday', S: 'Saturday', U: 'Sunday' }
/** JS getDay() index for each day code. */
export const JS_DAY = { U: 0, M: 1, T: 2, W: 3, R: 4, F: 5, S: 6 }

export const toMin = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export function fmtTime(hhmm) {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 ? 'pm' : 'am'
  const hr = h % 12 || 12
  return m ? `${hr}:${String(m).padStart(2, '0')}${suffix}` : `${hr}${suffix}`
}

export const fmtRange = (s, e) => `${fmtTime(s)}–${fmtTime(e)}`

export function fmtDuration(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (!h) return `${m}m`
  return m ? `${h}h ${m}m` : `${h}h`
}

export const fmtDays = (days) => days.map((d) => DAY_LABEL[d]).join(', ')

export const NON_MEETING_LABEL = {
  online_async: 'Online, no fixed time',
  arranged: 'Arranged with instructor',
  by_approval: 'Registration by approval',
  tbd: 'Time to be announced',
  no_time: 'No time listed',
  no_days: 'No meeting days listed',
  bad_time: 'Invalid time in schedule',
  unknown: 'Unrecognised meeting pattern',
}

export const COMPONENT_LABEL = { LEC: 'Lecture', LAB: 'Lab', REC: 'Recitation', STU: 'Studio', OTH: 'Other' }
export const KIND_SHORT = { Class: 'Lec', Lab: 'Lab', Recitation: 'Rec', Studio: 'Studio' }

export function meetingText(section) {
  if (!section.meets) return NON_MEETING_LABEL[section.non_meeting_reason] || 'No fixed time'
  return section.meetings
    .map((m) => `${m.days.map((d) => DAY_LABEL[d]).join('/')} ${fmtRange(m.start, m.end)}${m.online ? ' (online)' : ''}`)
    .join(' · ')
}

/** Split a solver reason like "4 campus days (Mon Tue) (-32)" into text and impact. */
export function parseReason(reason) {
  const m = reason.match(/^(.*?)\s*\(([+-])([\d.]+)\)$/)
  if (!m) return { text: reason, sign: 0, points: null }
  return { text: m[1], sign: m[2] === '+' ? 1 : -1, points: Number(m[3]) }
}

export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`
