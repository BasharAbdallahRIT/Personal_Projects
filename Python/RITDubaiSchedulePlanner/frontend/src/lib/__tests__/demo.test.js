import { describe, expect, it } from 'vitest'
import { DEMO, enterDemo, exitDemo } from '../demo'

describe('demo isolation', () => {
  it('runs on Spring 2027 with the demo courses', () => {
    expect(DEMO.term).toBe('Spring 2027')
    expect(DEMO.courses).toEqual(['MATH 181', 'UWRT 150', 'PSYC 101', 'EEEE 281', 'BIOG 140'])
  })

  it('snapshots the user plan and restores it exactly on exit', () => {
    const mine = { term: 'Spring 2027', selected: [{ course_key: 'UWRT 150' }], prefs: { daysOff: [], maxGap: '30' }, result: { id: 'r1' } }
    const { backup, next } = enterDemo(mine, [{ course_key: 'MATH 181' }])
    expect(next.prefs.daysOff).toEqual(['F']) // the demo's own preference...
    expect(exitDemo(backup)).toEqual(mine) // ...never leaks into the restored plan
    expect(backup.prefs).toBe(mine.prefs)
  })
})
