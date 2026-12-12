import { useEffect, useMemo, useRef, useState } from 'react'
import { useMediaQuery } from '../../hooks'
import { KEYS, readJSON, writeJSON } from '../../lib/storage'
import { Kbd } from '../ui/Controls'
import { colorClass } from '../../lib/colors'
import { COMPONENT_LABEL, fmtTime, meetingText } from '../../lib/format'
import { classNumberList, downloadIcs, downloadPng } from '../../lib/exporters'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import { Badge } from '../ui/Controls'
import SeatBadge from '../ui/SeatBadge'
import { useToast } from '../ui/toastContext'
import { sortSchedules } from '../../lib/schedules'
import ResultsHeader from './ResultsHeader'
import ReasonPills from './ReasonPills'
import SeatStatus from './SeatStatus'
import { EmptyState, ErrorState, LoadingState, NoSolution } from './States'
import WeekCalendar from './WeekCalendar'
import s from './Results.module.css'

function Legend({ schedule, colors }) {
  return (
    <ul className={s.legend} aria-label="Courses in this schedule">
      {schedule.courses.map((c) => (
        <li key={c.course_key} className={`${s.legendItem} ${colorClass(colors[c.course_key])}`}>
          <span className={s.legendDot} aria-hidden="true" />{c.course_key}
        </li>
      ))}
    </ul>
  )
}

function SectionsTable({ schedule, colors, showSeats }) {
  return (
    <div className={s.tableWrap}>
      <table className={s.table}>
        <caption className={s.caption}>Sections to enroll in SIS</caption>
        <thead>
          <tr>
            <th scope="col">Course</th><th scope="col">Section</th><th scope="col">Class #</th>
            {showSeats && <th scope="col">Seats</th>}
            <th scope="col">Type</th><th scope="col">When</th><th scope="col">Instructor</th>
          </tr>
        </thead>
        <tbody>
          {schedule.courses.flatMap((c) => c.sections.map((x) => (
            <tr key={x.class_no}>
              <td data-label="Course"><span className={`${s.tCourse} ${colorClass(colors[c.course_key])}`}><span className={s.legendDot} aria-hidden="true" />{c.course_key}</span></td>
              <td data-label="Section" className="tabular">{x.section}</td>
              <td data-label="Class #" className={`tabular ${s.mono}`}>{x.class_no}</td>
              {showSeats && <td data-label="Seats">{x.seats ? <SeatBadge seats={x.seats} /> : <span className={s.muted}>n/a</span>}</td>}
              <td data-label="Type">{COMPONENT_LABEL[x.component]}</td>
              <td data-label="When" className="tabular">{meetingText(x)}</td>
              <td data-label="Instructor">{x.instructors.join(', ') || 'TBD'}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  )
}

function Callouts({ schedule }) {
  return (
    <>
      {schedule.seat_warnings?.length > 0 && (
        <div className={`${s.callout} ${s.calloutBad}`}>
          <h3><Icon name="alert" size={14} /> Seats running out</h3>
          <ul>
            {schedule.seat_warnings.map((w) => (
              <li key={w.class_no}><strong>{w.course_key} {w.section}</strong> <SeatBadge seats={w.seats} /> <span className="tabular">{w.seats.enrolled}/{w.seats.capacity} enrolled</span></li>
            ))}
          </ul>
        </div>
      )}
      {schedule.warnings.length > 0 && (
        <div className={`${s.callout} ${s.calloutWarn}`}>
          <h3><Icon name="alert" size={14} /> Seat reservations</h3>
          <ul>
            {schedule.warnings.map((w) => <li key={w.class_no}><strong>{w.course_key} {w.section}:</strong> {w.note}</li>)}
          </ul>
        </div>
      )}
    </>
  )
}

function Unplaced({ schedule }) {
  const courses = schedule.courses.filter((c) => c.sections.every((x) => !x.meets))
  if (!courses.length) return null
  return (
    <div className={`${s.callout} ${s.calloutInfo}`} role="note">
      <h3><Icon name="info" size={14} /> Not on the calendar</h3>
      <ul>
        {courses.map((c) => {
          const online = c.sections.every((x) => x.non_meeting_reason === 'online_async')
          return (
            <li key={c.course_key}><strong>{c.course_key}:</strong> {online
              ? 'online with no set meeting time, so it isn’t placed on the calendar.'
              : 'no scheduled times yet, can’t be placed on the calendar. It’s listed under the grid; check SIS for its time later.'}</li>
          )
        })}
      </ul>
    </div>
  )
}

function KeyHint() {
  // Shown once per browser on devices with a keyboard; dismissed by the first arrow key or the close button.
  const [show, setShow] = useState(() => !readJSON(KEYS.keyHint) && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches)
  useEffect(() => {
    if (!show) return
    const done = () => { writeJSON(KEYS.keyHint, true); setShow(false) }
    const onKey = (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') done() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [show])
  if (!show) return null
  return (
    <p className={s.keyHint} data-print-hide>
      <span>Tip: press <Kbd>←</Kbd> <Kbd>→</Kbd> to move between schedules.</span>
      <button type="button" className={s.keyHintClose} onClick={() => { writeJSON(KEYS.keyHint, true); setShow(false) }} aria-label="Dismiss tip">
        <Icon name="x" size={12} />
      </button>
    </p>
  )
}

function StaleBar({ stale, loading, onGenerate }) {
  if (!stale) return null
  return (
    <div className={s.staleBar} role="status" data-print-hide>
      <Icon name="alert" size={14} />
      <span className={s.staleText}>
        {stale === 'common_hour'
          ? 'Common hour setting changed. These results are out of date.'
          : 'Your plan changed. These results are out of date.'}
      </span>
      <Button size="sm" variant="primary" icon="sparkle" onClick={onGenerate} loading={loading}>Regenerate</Button>
    </div>
  )
}

export default function ResultsPanel({
  result, term, colors, daysOff, commonHours, stale, loading, error, seatMeta, hasCourses, saved,
  onRelax, onRetry, onDemo, onGenerate, onRefreshSeats, onSave,
}) {
  const toast = useToast()
  const desktop = useMediaQuery('(min-width: 1024px)')
  const [sort, setSort] = useState('score')
  const [index, setIndex] = useState(0)
  const exportRef = useRef(null)
  const rootRef = useRef(null)
  const list = useMemo(() => (result?.schedules?.length ? sortSchedules(result.schedules, sort) : []), [result, sort])
  const sch = list[Math.min(index, list.length - 1)]

  useEffect(() => {
    if (!list.length) return
    const onKey = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target.closest('input, select, textarea, [role="combobox"], [role="radiogroup"], dialog')) return
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, list.length - 1))
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [list.length])

  if (loading && !result) return <section className={s.panel} aria-label="Results"><LoadingState /></section>
  if (error && !result) return <section className={s.panel} aria-label="Results"><ErrorState message={error} onRetry={onRetry} /></section>
  if (!result) return <section className={s.panel} aria-label="Results"><EmptyState hasCourses={hasCourses} onDemo={onDemo} onGenerate={onGenerate} /></section>
  if (!list.length) {
    return (
      <section ref={rootRef} className={`${s.panel} ${loading ? s.stale : ''}`} aria-label="Results">
        <StaleBar stale={stale} loading={loading} onGenerate={onGenerate} />
        <NoSolution result={result} onRelax={onRelax} daysOff={daysOff} />
      </section>
    )
  }

  const isSaved = saved.some((x) => x.key === `${term}|${sch.class_nos.join(',')}`)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(classNumberList(sch))
      toast('Class numbers copied')
    } catch {
      toast('Could not access the clipboard', 'error')
    }
  }
  const png = async () => {
    try {
      await downloadPng(exportRef.current, term, sch.rank)
      toast('PNG downloaded')
    } catch (e) {
      toast(`PNG export failed: ${e.message}`, 'error')
    }
  }

  const toolbar = (
    <div className={s.actions} role="group" aria-label="Schedule actions" data-print-hide>
      <Button variant={isSaved ? 'secondary' : 'primary'} icon={isSaved ? 'check' : 'bookmark'}
        onClick={() => { if (!isSaved) { onSave(sch); toast('Schedule saved') } }} aria-disabled={isSaved}>
        {isSaved ? 'Saved' : 'Save'}
      </Button>
      <Button icon="copy" onClick={copy}>Copy class #s</Button>
      <Button icon="calendar" onClick={() => { downloadIcs(sch, term); toast('Calendar file downloaded') }}>.ics</Button>
      <Button icon="image" onClick={png}>PNG</Button>
      <Button icon="printer" onClick={() => window.print()}>Print</Button>
    </div>
  )

  return (
    <section ref={rootRef} className={`${s.panel} ${loading ? s.stale : ''}`} aria-label="Results" aria-busy={loading || undefined}>
      <SeatStatus meta={seatMeta} canRefresh={Boolean(result.seats?.pending) && seatMeta?.pending === 0} onRefresh={onRefreshSeats} />
      <StaleBar stale={stale} loading={loading} onGenerate={onGenerate} />
      <div className={s.sticky}>
        <ResultsHeader list={list} index={Math.min(index, list.length - 1)} onIndex={setIndex}
          sort={sort} onSort={(v) => { setSort(v); setIndex(0) }} truncated={result.stats?.truncated} />
        {desktop && toolbar}
      </div>
      <KeyHint />

      <ReasonPills reasons={sch.reasons} />

      <div ref={exportRef} className={s.exportArea}>
        <div className={s.exportHead}>
          <Legend schedule={sch} colors={colors} />
          <span className={s.exportMeta}>{term} · option {sch.rank} · score {Math.round(sch.score)}</span>
        </div>
        <WeekCalendar schedule={sch} colors={colors} daysOff={daysOff} commonHours={commonHours} transitionKey={`${sort}-${sch.rank}`} />
      </div>

      {!desktop && toolbar}
      <Unplaced schedule={sch} />


      <Callouts schedule={sch} />
      <SectionsTable schedule={sch} colors={colors} showSeats={Boolean(seatMeta?.connected)} />

      {sch.alternatives?.length > 0 && (
        <details className={s.alts} data-print-hide>
          <summary>{sch.alternatives.length} same-time alternative{sch.alternatives.length > 1 ? 's' : ''}</summary>
          <ul>
            {sch.alternatives.map((a) => (
              <li key={a.class_nos.join('-')}>
                <strong>{a.course_key}</strong> {a.sections.join(' + ')} <span className={`tabular ${s.muted}`}>#{a.class_nos.join(', #')}</span> · {a.instructors.join(', ') || 'TBD'}
                {a.reservation_notes.length > 0 && <Badge tone="warn">Reserved</Badge>}
                {a.seat_status?.includes('full') && <Badge tone="bad">Full</Badge>}
              </li>
            ))}
          </ul>
        </details>
      )}
      {result.stats?.elapsed_ms != null && (
        <p className={s.stats} data-print-hide>
          Checked {result.stats.explored.toLocaleString()} combinations in {result.stats.elapsed_ms} ms · earliest class {fmtTime(sch.earliest)}
        </p>
      )}
    </section>
  )
}
