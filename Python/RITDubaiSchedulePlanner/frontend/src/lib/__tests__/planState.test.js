import { describe, expect, it } from 'vitest'
import { initialPlan, sanitizePlan, splitSaved } from '../planState'

const course = (k) => ({ course_key: k, title: k })

describe('localStorage migration', () => {
  it('drops a saved Fall 2026 plan and starts clean on Spring 2027', () => {
    const fall = { term: 'Fall 2026', selected: [course('MATH 181')], prefs: { daysOff: ['F'] } }
    expect(sanitizePlan(fall)).toBeNull()
    const plan = initialPlan(fall, null)
    expect(plan.term).toBe('Spring 2027')
    expect(plan.selected).toEqual([])
    expect(plan.prefs.daysOff).toEqual([])
  })

  it('keeps a valid Spring 2027 plan', () => {
    const spring = { term: 'Spring 2027', selected: [course('UWRT 150')], prefs: { daysOff: ['F'], maxGap: '60', blocked: [] } }
    const plan = initialPlan(spring, null)
    expect(plan.selected.map((c) => c.course_key)).toEqual(['UWRT 150'])
    expect(plan.prefs.daysOff).toEqual(['F'])
    expect(plan.prefs.maxGap).toBe('60')
    expect(plan.prefs.excludeCommonHour).toBe(true) // default added for older plans
  })

  it('migrates the legacy v1 plan shape when v2 is missing', () => {
    const v1 = { term: 'Spring 2027', selected: [course('PSYC 101')], prefs: { blocked: [{ day: 'M', start: '12:00', end: '13:00' }] } }
    const plan = initialPlan(null, v1)
    expect(plan.prefs.blocked[0]).toMatchObject({ days: ['M'], start: '12:00', end: '13:00', label: 'Blocked' })
  })

  it('never throws on malformed data', () => {
    const junk = [null, 42, 'x', [], { term: 'Spring 2027', selected: 'nope', prefs: { blocked: 'x', daysOff: 7, instructors: [] } }]
    for (const j of junk) expect(() => initialPlan(j, j)).not.toThrow()
    const plan = initialPlan({ term: 'Spring 2027', selected: [null, { nope: 1 }, course('A')], prefs: { blocked: [{ start: 1 }] } })
    expect(plan.selected.map((c) => c.course_key)).toEqual(['A'])
    expect(plan.prefs.blocked).toEqual([])
  })

  it('hides saved schedules from disabled terms but keeps them', () => {
    const sch = { courses: [], campus_days: [], score: 80 }
    const { visible, hidden } = splitSaved([
      { id: 1, term: 'Fall 2026', schedule: sch }, { id: 2, term: 'Spring 2027', schedule: sch }, { broken: true }, null,
    ])
    expect(visible.map((x) => x.id)).toEqual([2])
    expect(hidden.map((x) => x.id)).toEqual([1])
    expect(splitSaved('garbage')).toEqual({ visible: [], hidden: [] })
  })
})
