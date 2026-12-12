import { isEnabledTerm } from '../config'
import { EMPTY_PREFS, newId } from './prefs'

/**
 * Shareable setup links: #plan=<base64url(JSON)>. The JSON uses short keys:
 *   v  format version (1)      t  term            c  course keys
 *   d  days off ("MF")         e/l earliest/latest ("HHMM")
 *   g  max gap minutes         x  exclude common hour (0 = off)
 *   f  hide full sections (1)  k  locked class numbers
 *   b  blocked [label, days, "HHMM", "HHMM"]
 *   i  instructors {course: {name: 1 prefer | 0 avoid}}
 * Only defaults are omitted, so a typical link stays around 150-300 characters.
 */
export const SHARE_PARAM = 'plan'
const hm = (t) => (t || '').replace(':', '')
const unhm = (t) => (/^\d{4}$/.test(t || '') ? `${t.slice(0, 2)}:${t.slice(2)}` : '')

function toB64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64Url(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

export function encodePlan(term, courseKeys, prefs) {
  const o = { v: 1, t: term, c: courseKeys }
  if (prefs.daysOff.length) o.d = prefs.daysOff.join('')
  if (prefs.earliest) o.e = hm(prefs.earliest)
  if (prefs.latest) o.l = hm(prefs.latest)
  if (prefs.maxGap !== '') o.g = Number(prefs.maxGap)
  if (prefs.excludeCommonHour === false) o.x = 0
  if (prefs.ignoreFull) o.f = 1
  if (prefs.locked.length) o.k = prefs.locked
  if (prefs.blocked.length) o.b = prefs.blocked.map((b) => [b.label, b.days.join(''), hm(b.start), hm(b.end)])
  const inst = {}
  for (const [course, choices] of Object.entries(prefs.instructors)) {
    const entries = Object.entries(choices).filter(([, v]) => v === 'prefer' || v === 'avoid')
    if (entries.length) inst[course] = Object.fromEntries(entries.map(([n, v]) => [n, v === 'prefer' ? 1 : 0]))
  }
  if (Object.keys(inst).length) o.i = inst
  return toB64Url(JSON.stringify(o))
}

/** Returns { term, courses, prefs } or null for anything malformed or for a disabled term. */
export function decodePlan(token) {
  try {
    const o = JSON.parse(fromB64Url(token))
    if (o?.v !== 1 || !isEnabledTerm(o.t) || !Array.isArray(o.c)) return null
    const courses = o.c.filter((x) => typeof x === 'string').slice(0, 10)
    const days = typeof o.d === 'string' ? [...o.d].filter((d) => 'MTWRF'.includes(d)) : []
    const prefs = {
      ...EMPTY_PREFS,
      daysOff: [...new Set(days)],
      earliest: unhm(o.e),
      latest: unhm(o.l),
      maxGap: Number.isFinite(o.g) ? String(o.g) : '',
      excludeCommonHour: o.x !== 0,
      ignoreFull: o.f === 1,
      locked: Array.isArray(o.k) ? o.k.filter(Number.isInteger) : [],
      blocked: (Array.isArray(o.b) ? o.b : [])
        .filter((b) => Array.isArray(b) && unhm(b[2]) && unhm(b[3]))
        .map(([label, d, a, z]) => ({ id: newId(), label: String(label || 'Blocked').slice(0, 40), days: [...String(d || '')].filter((x) => 'MTWRF'.includes(x)), start: unhm(a), end: unhm(z) })),
      instructors: Object.fromEntries(Object.entries(o.i && typeof o.i === 'object' ? o.i : {})
        .map(([c, ch]) => [c, Object.fromEntries(Object.entries(ch || {}).map(([n, v]) => [n, v === 1 ? 'prefer' : 'avoid']))])),
    }
    return { term: o.t, courses, prefs }
  } catch {
    return null
  }
}

export const shareUrl = (origin, token) => `${origin}/#${SHARE_PARAM}=${token}`

export function tokenFromHash(hash) {
  const m = new RegExp(`[#&]${SHARE_PARAM}=([A-Za-z0-9_-]+)`).exec(hash || '')
  return m ? m[1] : null
}
