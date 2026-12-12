import { describe, expect, it } from 'vitest'
import { courseTiming, placementNote, timingBadge, unplaceable } from '../timing'

describe('TBD and online handling', () => {
  it('maps API timing to badges', () => {
    expect(timingBadge({ timing: 'tbd' })).toBe('Time TBD')
    expect(timingBadge({ timing: 'online' })).toBe('Online')
    expect(timingBadge({ timing: 'scheduled' })).toBeNull()
  })

  it('falls back to all_non_meeting for courses saved before timing existed', () => {
    expect(courseTiming({ all_non_meeting: true })).toBe('tbd')
    expect(courseTiming({ all_non_meeting: false })).toBe('scheduled')
  })

  it('explains courses that cannot be placed on the calendar', () => {
    const tbd = { course_key: 'PSYC 550', timing: 'tbd', all_non_meeting: true }
    const async = { course_key: 'X 1', timing: 'online', all_non_meeting: true }
    const live = { course_key: 'Y 1', timing: 'online', all_non_meeting: false }
    expect(placementNote(tbd)).toMatch(/No scheduled times yet/)
    expect(placementNote(async)).toMatch(/Online only/)
    expect(placementNote(live)).toBeNull()
    expect(unplaceable([tbd, async, live]).map((c) => c.course_key)).toEqual(['PSYC 550', 'X 1'])
  })
})
