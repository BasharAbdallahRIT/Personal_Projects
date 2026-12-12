import { describe, expect, it } from 'vitest'
import { relaxLabel } from '../prefs'

describe('relax actions name the blocker', () => {
  it('names the days to allow, in week order', () => {
    expect(relaxLabel('days_off', ['F'])).toBe('Allow Fridays')
    expect(relaxLabel('days_off', ['F', 'M'])).toBe('Allow Mondays and Fridays')
    expect(relaxLabel('days_off', ['W', 'M', 'F'])).toBe('Allow Mon, Wed and Fri')
  })

  it('uses plain labels for other constraints', () => {
    expect(relaxLabel('max_gap')).toBe('Remove max gap')
    expect(relaxLabel('excluded_instructor')).toBe('Turn off avoided instructors')
  })
})
