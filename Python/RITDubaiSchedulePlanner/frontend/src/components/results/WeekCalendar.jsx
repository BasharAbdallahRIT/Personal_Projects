import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMediaQuery, useNow } from '../../hooks'
import Dialog from '../ui/Dialog'
import { bandLayout, bandsToShow, visibleRange } from '../../lib/calendarLayout'
import { colorClass } from '../../lib/colors'
import { ALL_DAYS, COMPONENT_LABEL, DAY_LABEL, DAY_NAME, JS_DAY, KIND_SHORT, NON_MEETING_LABEL, fmtRange, fmtTime, toMin } from '../../lib/format'
import { useFloating } from '../ui/floating'
import Icon from '../ui/Icon'
import { Badge } from '../ui/Controls'
import SeatBadge from '../ui/SeatBadge'
import s from './WeekCalendar.module.css'

function buildEvents(schedule, colors) {
  const events = []
  for (const course of schedule.courses) {
    const slot = colors[course.course_key]
    for (const sec of course.sections) {
      sec.meetings.forEach((m, mi) => {
        for (const d of m.days) {
          events.push({
            id: `${sec.class_no}-${mi}-${d}`,
            day: d, start: toMin(m.start), end: toMin(m.end),
            meeting: m, section: sec, course, slot,
          })
        }
      })
    }
  }
  return events
}

/** "13:05" -> "1:05" (no am/pm) for narrow blocks; the grid's hour labels give the half of the day. */
const fmtClock = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}`
}

const kindOf = (ev) => (ev.meeting.kind && ev.meeting.kind !== 'Class' ? ev.meeting.kind : COMPONENT_LABEL[ev.section.component] || 'Class')
const shortKind = (ev) => KIND_SHORT[ev.meeting.kind] || (ev.section.component === 'LAB' ? 'Lab' : ev.section.component === 'REC' ? 'Rec' : 'Lec')

function ariaLabel(ev) {
  const where = ev.meeting.online ? 'online' : `room ${ev.meeting.room || 'TBD'}`
  const who = ev.meeting.instructor || ev.section.instructor || 'instructor TBD'
  const warn = ev.section.reservation_note ? '. Seat reservation applies' : ''
  return `${ev.course.course_key} ${kindOf(ev)}, ${DAY_NAME[ev.day]} ${fmtRange(ev.meeting.start, ev.meeting.end)}, ${where}, ${who}${warn}`
}

const Block = memo(function Block({ ev, topPct, heightPct, open, pinned, popId, onEnter, onLeave, onToggle }) {
  return (
    <button
      type="button"
      className={`${s.block} ${colorClass(ev.slot)} ${ev.meeting.online ? s.online : ''} ${open ? s.raised : ''}`}
      style={{ top: `${topPct}%`, height: `calc(${heightPct}% - 3px)` }}
      aria-label={ariaLabel(ev)}
      aria-expanded={pinned}
      aria-describedby={open ? popId : undefined}
      onMouseEnter={(e) => onEnter(ev.id, e.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(e) => onEnter(ev.id, e.currentTarget)}
      onBlur={onLeave}
      onClick={(e) => onToggle(ev.id, e.currentTarget)}
    >
      <span className={s.bInner} aria-hidden="true">
        <span className={s.bTop}>
          <span className={s.bCode}>{ev.course.course_key}</span>
          <span className={s.bKind}>{shortKind(ev)}</span>
          {ev.section.reservation_note && <Icon name="alert" size={12} className={s.bWarn} />}
          {ev.section.seats?.status === 'full' && <span className={s.bFull}>Full</span>}
        </span>
        {/* three renderings of the time; container queries pick the one that fits, so it is never cut off */}
        <span className={`${s.bLine} ${s.bTime} ${s.tFull}`}>{fmtRange(ev.meeting.start, ev.meeting.end)}</span>
        <span className={`${s.bLine} ${s.bTime} ${s.tShort}`}>{fmtClock(ev.meeting.start)}–{fmtClock(ev.meeting.end)}</span>
        <span className={`${s.bTime} ${s.tStack}`}><span>{fmtClock(ev.meeting.start)}</span><span>{fmtClock(ev.meeting.end)}</span></span>
        <span className={`${s.bLine} ${s.bRoom}`}>{ev.meeting.online ? 'Online' : ev.meeting.room || 'Room TBD'}</span>
        <span className={`${s.bLine} ${s.bWho}`}>{ev.meeting.instructor || ev.section.instructor || 'Instructor TBD'}</span>
      </span>
    </button>
  )
})

function Details({ ev, inSheet = false }) {
  const sec = ev.section
  const allTimes = sec.meetings.map((m) => `${m.days.map((d) => DAY_LABEL[d]).join(' ')} ${fmtRange(m.start, m.end)}${m.online ? ' (online)' : ''}`)
  return (
    <div className={`${s.details} ${colorClass(ev.slot)}`}>
      {inSheet ? <p className={s.dTitle}>{sec.course_name || ev.course.course_key}</p> : (
      <div className={s.dHead}>
        <span className={s.dDot} aria-hidden="true" />
        <div>
          <p className={s.dCode}>{ev.course.course_key} <span className={s.dSec}>· Section {sec.section}</span></p>
          <p className={s.dTitle}>{sec.course_name || ev.course.course_key}</p>
        </div>
      </div>
      )}
      <dl className={s.dList}>
        <dt>Type</dt><dd>{kindOf(ev)}</dd>
        <dt>When</dt><dd className="tabular">{allTimes.join(' · ')}</dd>
        <dt>Where</dt><dd>{ev.meeting.online ? 'Online' : ev.meeting.room || 'Room TBD'}</dd>
        <dt>Instructor</dt><dd>{sec.instructors?.join(', ') || 'TBD'}</dd>
        <dt>Class #</dt><dd className="tabular">{sec.class_no}</dd>
        {sec.credits != null && <><dt>Credits</dt><dd className="tabular">{sec.credits}</dd></>}
        {sec.seats && <><dt>Seats</dt><dd><SeatBadge seats={sec.seats} /> <span className="tabular">{sec.seats.enrolled}/{sec.seats.capacity}</span></dd></>}
        {sec.zoom && <><dt>Zoom</dt><dd><a href={sec.zoom} target="_blank" rel="noreferrer">Join link <Icon name="link" size={12} /></a></dd></>}
      </dl>
      {sec.reservation_note && (
        <p className={s.dNote}><Icon name="alert" size={13} /> <span><strong>Seat reservation:</strong> {sec.reservation_note}</span></p>
      )}
    </div>
  )
}

function FloatingDetails({ anchor, ev, id, pinned, onClose, onEnter, onLeave }) {
  const [panel, setPanel] = useState(null)
  const style = useFloating(anchor, panel, true, 'right')
  return createPortal(
    <div ref={setPanel} id={id} role={pinned ? 'dialog' : 'tooltip'} aria-label={pinned ? `${ev.course.course_key} details` : undefined}
      className={`${s.popover} ${pinned ? s.pinned : ''}`} style={style} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      {pinned && (
        <button type="button" className={s.popClose} onClick={onClose} aria-label="Close details"><Icon name="x" size={14} /></button>
      )}
      <Details ev={ev} />
    </div>,
    document.body,
  )
}

/** Current --hour-h in px (56px on phones, 64px otherwise); re-rendered when that breakpoint flips. */
function useHourPx() {
  const narrow = useMediaQuery('(max-width: 640px)')
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hour-h'))
  return Number.isFinite(v) && v > 0 ? v : narrow ? 56 : 64
}

export default function WeekCalendar({ schedule, colors, daysOff, commonHours = [], transitionKey }) {
  const popId = useId()
  const now = useNow()
  const sheet = useMediaQuery('(max-width: 767px)') // phones: details open in a bottom sheet, no hover popovers
  const events = useMemo(() => buildEvents(schedule, colors), [schedule, colors])
  const [hover, setHover] = useState(null)   // { id, el }
  const [pinned, setPinned] = useState(null) // { id, el }
  const leaveTimer = useRef(null)

  const days = useMemo(() => {
    const weekend = ['S', 'U'].filter((d) => events.some((e) => e.day === d))
    return ALL_DAYS.filter((d) => !['S', 'U'].includes(d) || weekend.includes(d))
  }, [events])
  // Bands only between classes; the visible range grows to fit every shown band.
  const bands = useMemo(() => bandsToShow(commonHours, events), [commonHours, events])
  const { startH, endH } = useMemo(() => visibleRange(events, bands), [events, bands])
  const hourPx = useHourPx()
  const total = (endH - startH) * 60
  const pct = (m) => ((m - startH * 60) / total) * 100
  const hours = Array.from({ length: endH - startH + 1 }, (_, i) => startH + i)

  const todayCode = Object.keys(JS_DAY).find((k) => JS_DAY[k] === now.getDay())
  const nowMin = now.getHours() * 60 + now.getMinutes()
  const showNow = days.includes(todayCode) && nowMin >= startH * 60 && nowMin <= endH * 60

  const onEnter = useCallback((id, el) => { clearTimeout(leaveTimer.current); if (!sheet) setHover({ id, el }) }, [sheet])
  const onLeave = useCallback(() => { leaveTimer.current = setTimeout(() => setHover(null), 120) }, [])
  const onToggle = useCallback((id, el) => setPinned((p) => (p?.id === id ? null : { id, el })), [])
  const unpin = useCallback(() => { pinned?.el?.focus(); setPinned(null) }, [pinned])

  useEffect(() => {
    if (!pinned || sheet) return
    const onKey = (e) => { if (e.key === 'Escape') unpin() }
    const onDown = (e) => {
      if (!e.target.closest(`.${s.popover}`) && !e.target.closest(`.${s.block}`)) setPinned(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [pinned, unpin, sheet])

  const active = pinned || hover
  const activeId = active?.id
  const activeEv = activeId && events.find((e) => e.id === activeId)
  const unscheduled = schedule.unscheduled || []

  return (
    <div className={s.wrap}>
      <div className={s.calendar} role="group" aria-label="Weekly calendar"
        style={{ '--days': days.length, '--hours': endH - startH }}>
        <div className={s.headRow} aria-hidden="true">
          <div className={s.corner} />
          {days.map((d) => (
            <div key={d} className={`${s.dayHead} ${daysOff.includes(d) ? s.dayHeadOff : ''} ${d === todayCode ? s.today : ''}`}>
              <span>{DAY_LABEL[d]}</span>
              {daysOff.includes(d) && <span className={s.offTag}>Day off</span>}
            </div>
          ))}
        </div>
        <div className={s.body} key={transitionKey}>
          <div className={s.gutter} aria-hidden="true">
            {hours.map((h) => (
              <span key={h} className={s.hour} style={{ top: `${pct(h * 60)}%` }}>{fmtTime(`${String(h).padStart(2, '0')}:00`)}</span>
            ))}
          </div>
          {days.map((d) => (
            <div key={d} className={`${s.col} ${daysOff.includes(d) ? s.colOff : ''}`} role="list" aria-label={DAY_NAME[d]}>
              {bands.filter((b) => b.day === d).map((b) => {
                const l = bandLayout(b, { startH, endH }, hourPx)
                if (!l) return null
                const name = `Common hour, ${fmtRange(b.startText, b.endText)}, no classes in the published schedule`
                return (
                  <div role="listitem" key={`ch-${b.start}`} className={s.band} aria-label={l.showLabel ? undefined : name}
                    style={{ top: `${l.topPct}%`, height: `${l.heightPct}%` }}>
                    {l.showLabel && (
                      <>
                        <span className={s.bandLabel}>Common hour</span>
                        <span className="sr-only">, {fmtRange(b.startText, b.endText)}, no classes in the published schedule</span>
                      </>
                    )}
                  </div>
                )
              })}
              {events.filter((e) => e.day === d).map((e) => (
                <div role="listitem" key={e.id}>
                  <Block
                    ev={e}
                    topPct={pct(e.start)}
                    heightPct={((e.end - e.start) / total) * 100}
                    open={activeId === e.id}
                    pinned={pinned?.id === e.id}
                    popId={popId}
                    onEnter={onEnter}
                    onLeave={onLeave}
                    onToggle={onToggle}
                  />
                </div>
              ))}
              {showNow && d === todayCode && (
                <div className={s.now} style={{ top: `${pct(nowMin)}%` }} aria-hidden="true"><span className={s.nowDot} /></div>
              )}
            </div>
          ))}
        </div>
      </div>

      {unscheduled.length > 0 && (
        <div className={s.unscheduled}>
          <span className={s.unLabel}><Icon name="clock" size={14} /> Unscheduled / online</span>
          <ul className={s.unList}>
            {unscheduled.map((u) => (
              <li key={u.class_no} className={`${s.unItem} ${colorClass(colors[u.course_key])}`}>
                <span className={s.unDot} aria-hidden="true" />
                <strong>{u.course_key}</strong> {u.section}
                <Badge>{NON_MEETING_LABEL[u.reason] || 'No fixed time'}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {sheet && (
        <Dialog open={Boolean(pinned && activeEv)} onClose={() => setPinned(null)} variant="bottom"
          title={activeEv ? `${activeEv.course.course_key} · Section ${activeEv.section.section}` : ''}>
          {activeEv && <Details ev={activeEv} inSheet />}
        </Dialog>
      )}
      {!sheet && activeEv && active.el?.isConnected && (
        <FloatingDetails anchor={active.el} ev={activeEv} id={popId} pinned={pinned?.id === activeEv.id}
          onClose={unpin}
          onEnter={() => clearTimeout(leaveTimer.current)} onLeave={onLeave} />
      )}
    </div>
  )
}
