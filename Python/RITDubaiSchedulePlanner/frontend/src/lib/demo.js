import { DEFAULT_TERM } from '../config'
import { EMPTY_PREFS } from './prefs'

/** Demo plan on the current term; every course has scheduled Spring 2027 sections. */
export const DEMO = {
  term: DEFAULT_TERM,
  courses: ['MATH 181', 'UWRT 150', 'PSYC 101', 'EEEE 281', 'BIOG 140'],
  prefs: { ...EMPTY_PREFS, daysOff: ['F'] },
}

/**
 * Demo mode runs on a copy: the user's own plan is snapshotted on entry and
 * restored on exit, and nothing from the demo is written to storage.
 */
export function enterDemo(current, demoSelected) {
  return {
    backup: { term: current.term, selected: current.selected, prefs: current.prefs, result: current.result ?? null },
    next: { term: DEMO.term, selected: demoSelected, prefs: DEMO.prefs },
  }
}

export function exitDemo(backup) {
  return { term: backup.term, selected: backup.selected, prefs: backup.prefs, result: backup.result ?? null }
}
