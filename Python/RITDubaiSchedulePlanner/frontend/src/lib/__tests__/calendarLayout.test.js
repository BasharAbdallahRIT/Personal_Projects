import { describe, expect, it } from 'vitest'
import { bandLayout, bandsToShow, visibleRange } from '../calendarLayout'

const t = (h, m = 0) => h * 60 + m
const ev = (day, s, e) => ({ day, start: s, end: e })
const MW = [{ day: 'M', start: '12:05', end: '13:05' }, { day: 'W', start: '12:05', end: '13:05' }]

describe('common-hour bands', () => {
  it('hides a band that sits entirely before the first class (the reported 1:05pm case)', () => {
    const events = [ev('M', t(13, 5), t(14, 25)), ev('W', t(13, 5), t(14, 25)), ev('T', t(13, 30), t(15, 20))]
    const bands = bandsToShow(MW, events)
    expect(bands).toEqual([])
    expect(visibleRange(events, bands).startH).toBe(13) // range is not stretched for a hidden band
  })

  it('shows a band between two classes and extends the range so it fits', () => {
    const events = [ev('M', t(10, 45), t(12, 5)), ev('M', t(13, 5), t(14, 25))]
    const bands = bandsToShow(MW, events)
    expect(bands.map((b) => b.day)).toEqual(['M'])
    const range = visibleRange(events, bands)
    expect(range.startH * 60).toBeLessThanOrEqual(bands[0].start)
    expect(range.endH * 60).toBeGreaterThanOrEqual(bands[0].end)
    expect(bandLayout(bands[0], range, 64)).toMatchObject({ showLabel: true })
  })

  it('extends the range when the band falls outside the classes span', () => {
    // a class ending at 12:00 and one from 13:30: the band 12:05-13:05 is between them
    const events = [ev('W', t(11, 0), t(12, 0)), ev('W', t(13, 30), t(19, 0))]
    const bands = bandsToShow(MW, events)
    const range = visibleRange(events, bands)
    const l = bandLayout(bands[0], range, 64)
    expect(l.topPct).toBeGreaterThan(0)
    expect(l.topPct + l.heightPct).toBeLessThanOrEqual(100)
  })

  it('keeps a band fully inside the range unchanged', () => {
    const band = { start: t(12, 5), end: t(13, 5) }
    const l = bandLayout(band, { startH: 9, endH: 17 }, 64)
    expect(l.topPct).toBeCloseTo((185 / 480) * 100)
    expect(l.heightPct).toBeCloseTo((60 / 480) * 100)
    expect(l.showLabel).toBe(true)
  })

  it('clips a band straddling the top edge and drops the label when the visible part is too short', () => {
    const band = { start: t(12, 5), end: t(13, 5) }
    const l = bandLayout(band, { startH: 13, endH: 19 }, 64) // only 13:00-13:05 visible: about 5px
    expect(l.topPct).toBe(0)
    expect(l.showLabel).toBe(false)
    expect(bandLayout(band, { startH: 14, endH: 20 }, 64)).toBeNull() // entirely outside
  })

  it('drops the label on a tiny band even when it is fully visible', () => {
    expect(bandLayout({ start: t(12, 0), end: t(12, 20) }, { startH: 9, endH: 17 }, 56).showLabel).toBe(false)
    expect(bandLayout({ start: t(12, 0), end: t(12, 30) }, { startH: 9, endH: 17 }, 56).showLabel).toBe(true)
  })

  it('shows nothing on days without a common hour or without classes', () => {
    const events = [ev('T', t(10, 0), t(11, 0)), ev('T', t(14, 0), t(15, 0))]
    expect(bandsToShow(MW, events)).toEqual([])
    expect(bandsToShow([], events)).toEqual([])
    expect(visibleRange([], [])).toEqual({ startH: 9, endH: 17 })
  })
})
