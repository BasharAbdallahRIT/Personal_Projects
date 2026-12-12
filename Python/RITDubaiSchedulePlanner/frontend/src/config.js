/**
 * Which terms the UI offers. The API still serves every term in the data, so
 * re-enabling one is a config change only:
 *   ENABLED_TERMS = ['Fall 2026', 'Spring 2027'] (or set VITE_ENABLED_TERMS="Fall 2026,Spring 2027")
 * With a single enabled term the term selector is hidden.
 */
const fromEnv = (import.meta.env?.VITE_ENABLED_TERMS || '').split(',').map((t) => t.trim()).filter(Boolean)

export const ENABLED_TERMS = fromEnv.length ? fromEnv : ['Spring 2027']
export const DEFAULT_TERM = ENABLED_TERMS[0]

export const isEnabledTerm = (term) => ENABLED_TERMS.includes(term)

/** Keep only enabled terms from /terms, in config order. */
export const enabledTermsFrom = (apiTerms = []) =>
  ENABLED_TERMS.map((t) => apiTerms.find((x) => x.term === t)).filter(Boolean)

/** Where the footer's "Report an issue" link points (mailto: or a form also work). */
export const FEEDBACK_URL = import.meta.env?.VITE_FEEDBACK_URL
  || 'https://github.com/BasharAbda11ah/rit-dubai-schedule-planner/issues/new'
