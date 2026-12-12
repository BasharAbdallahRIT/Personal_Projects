/** localStorage helpers that never throw (private windows, blocked storage). */

export function readJSON(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const KEYS = {
  plan: 'rit-dubai-planner-v2',
  legacyPlan: 'rit-dubai-planner-v1',
  saved: 'rit-dubai-planner-saved-v1',
  theme: 'rit-dubai-planner-theme',
  keyHint: 'rit-dubai-planner-keyhint-v1',
}
