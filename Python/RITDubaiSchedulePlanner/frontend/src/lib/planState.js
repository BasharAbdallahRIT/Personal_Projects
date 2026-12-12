import { DEFAULT_TERM, isEnabledTerm } from '../config'
import { EMPTY_PREFS, migratePrefs } from './prefs'

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x)
const isCourse = (c) => isObj(c) && typeof c.course_key === 'string'

/**
 * Turn whatever is in localStorage into a usable plan, or null.
 * Plans for a term that is not enabled (e.g. Fall 2026 after the switch to
 * Spring 2027) are dropped, so returning users start clean on the current
 * term instead of an empty or broken view. Malformed data never throws.
 */
export function sanitizePlan(raw) {
  try {
    if (!isObj(raw) || !isEnabledTerm(raw.term)) return null
    const selected = Array.isArray(raw.selected) ? raw.selected.filter(isCourse) : []
    const prefs = migratePrefs(isObj(raw.prefs) ? sanitizePrefs(raw.prefs) : {})
    return { term: raw.term, selected, prefs }
  } catch {
    return null
  }
}

function sanitizePrefs(p) {
  const out = { ...p }
  if (!isObj(out.instructors)) out.instructors = {}
  for (const k of ['daysOff', 'blocked', 'locked']) if (!Array.isArray(out[k])) out[k] = []
  out.blocked = out.blocked.filter((b) => isObj(b) && typeof b.start === 'string' && typeof b.end === 'string')
  for (const k of ['earliest', 'latest', 'maxGap']) if (typeof out[k] !== 'string') out[k] = EMPTY_PREFS[k]
  return out
}

/** Initial plan: the stored one if valid, else an empty plan on the default term. */
export function initialPlan(stored, legacy) {
  return sanitizePlan(stored) || sanitizePlan(legacy) || { term: DEFAULT_TERM, selected: [], prefs: EMPTY_PREFS }
}

/**
 * Saved schedules from disabled terms are kept in storage (so re-enabling a
 * term brings them back) but hidden from the UI.
 */
export function splitSaved(raw) {
  const list = Array.isArray(raw) ? raw.filter((x) => isObj(x) && isObj(x.schedule) && Array.isArray(x.schedule.courses)) : []
  return { visible: list.filter((x) => isEnabledTerm(x.term)), hidden: list.filter((x) => !isEnabledTerm(x.term)) }
}
