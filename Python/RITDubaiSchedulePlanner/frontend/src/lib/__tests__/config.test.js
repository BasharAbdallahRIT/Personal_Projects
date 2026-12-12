import { describe, expect, it } from 'vitest'
import { DEFAULT_TERM, ENABLED_TERMS, enabledTermsFrom, isEnabledTerm } from '../../config'

describe('term config', () => {
  it('locks the app to Spring 2027 by default', () => {
    expect(ENABLED_TERMS).toEqual(['Spring 2027'])
    expect(DEFAULT_TERM).toBe('Spring 2027')
    expect(isEnabledTerm('Fall 2026')).toBe(false)
  })

  it('keeps only enabled terms from the API, in config order', () => {
    const api = [{ term: 'Fall 2026', sections: 1 }, { term: 'Spring 2027', sections: 2 }]
    expect(enabledTermsFrom(api)).toEqual([{ term: 'Spring 2027', sections: 2 }])
    expect(enabledTermsFrom(undefined)).toEqual([])
  })
})
