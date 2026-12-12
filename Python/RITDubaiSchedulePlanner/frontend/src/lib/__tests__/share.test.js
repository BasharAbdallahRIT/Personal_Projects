import { describe, expect, it } from 'vitest'
import { EMPTY_PREFS } from '../prefs'
import { decodePlan, encodePlan, shareUrl, tokenFromHash } from '../share'

const full = {
  ...EMPTY_PREFS,
  daysOff: ['F'],
  earliest: '09:00',
  latest: '18:30',
  maxGap: '30',
  excludeCommonHour: false,
  ignoreFull: true,
  locked: [17839],
  blocked: [{ id: 'a', label: 'Work', days: ['M', 'W'], start: '17:00', end: '21:00' }],
  instructors: { 'MATH 181': { 'Ann Lee': 'prefer', 'Bo Kim': 'avoid' } },
}
const withoutIds = (list) => list.map(({ id: _id, ...x }) => x)

describe('shareable links', () => {
  it('round-trips courses and every preference', () => {
    const back = decodePlan(encodePlan('Spring 2027', ['MATH 181', 'UWRT 150'], full))
    expect(back.term).toBe('Spring 2027')
    expect(back.courses).toEqual(['MATH 181', 'UWRT 150'])
    expect({ ...back.prefs, blocked: withoutIds(back.prefs.blocked) }).toEqual({ ...full, blocked: withoutIds(full.blocked) })
  })

  it('omits defaults so links stay short and URL-safe', () => {
    const token = encodePlan('Spring 2027', ['MATH 181', 'UWRT 150', 'PSYC 101', 'EEEE 281', 'BIOG 140'], EMPTY_PREFS)
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(token.length).toBeLessThan(140)
    expect(decodePlan(token).prefs).toMatchObject({ daysOff: [], maxGap: '', excludeCommonHour: true })
  })

  it('handles non-ASCII names', () => {
    const p = { ...EMPTY_PREFS, instructors: { 'ARAB 101': { 'Noura Al-Šaḥ': 'prefer' } } }
    expect(decodePlan(encodePlan('Spring 2027', ['ARAB 101'], p)).prefs.instructors).toEqual(p.instructors)
  })

  it('rejects junk and disabled terms', () => {
    expect(decodePlan('%%%')).toBeNull()
    expect(decodePlan('')).toBeNull()
    expect(decodePlan(encodePlan('Fall 2026', ['MATH 181'], EMPTY_PREFS))).toBeNull()
    expect(decodePlan(btoa(JSON.stringify({ v: 1, t: 'Spring 2027', c: 'nope' })))).toBeNull()
  })

  it('builds and parses the hash', () => {
    const url = shareUrl('https://x.app', 'abc_-1')
    expect(url).toBe('https://x.app/#plan=abc_-1')
    expect(tokenFromHash(new URL(url).hash)).toBe('abc_-1')
    expect(tokenFromHash('#other=1')).toBeNull()
  })
})
