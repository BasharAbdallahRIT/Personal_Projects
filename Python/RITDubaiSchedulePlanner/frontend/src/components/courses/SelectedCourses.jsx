import { memo, useCallback, useId, useMemo, useState } from 'react'
import { colorClass } from '../../lib/colors'
import { COMPONENT_LABEL, meetingText, plural } from '../../lib/format'
import { TYPICAL_MAX_CREDITS } from '../../lib/prefs'
import Icon from '../ui/Icon'
import { Badge, Chip } from '../ui/Controls'
import SeatBadge from '../ui/SeatBadge'
import { courseTiming, placementNote, timingBadge } from '../../lib/timing'
import s from './SelectedCourses.module.css'

const NEXT = { undefined: 'prefer', prefer: 'avoid', avoid: undefined }

const CourseCard = memo(function CourseCard({ course, slot, sections, choices, locked, onChoices, onToggleLock, onRemove }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const instructors = [...new Set((sections || []).flatMap((x) => x.instructors))].sort()
  const nPref = Object.values(choices).filter((v) => v === 'prefer').length
  const nAvoid = Object.values(choices).filter((v) => v === 'avoid').length
  const nLocked = (sections || []).filter((x) => locked.has(x.class_no)).length

  const cycle = (name) => {
    const next = NEXT[choices[name]]
    const updated = { ...choices }
    if (next) updated[name] = next
    else delete updated[name]
    onChoices(course.course_key, updated)
  }

  return (
    <li className={`${s.card} ${colorClass(slot)} ${open ? s.open : ''}`}>
      <div className={s.head}>
        <span className={s.dot} aria-hidden="true" />
        <button type="button" className={s.toggle} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
          <span className={s.titleRow}>
            <span className={s.code}>{course.course_key}</span>
            {course.credits != null && <span className={s.credits}>{course.credits} cr</span>}
          </span>
          <span className={s.name}>{course.title}</span>
          {(nPref > 0 || nAvoid > 0 || nLocked > 0 || course.has_reservations || timingBadge(course)) && (
            <span className={s.badges}>
              {timingBadge(course) && <Badge tone={courseTiming(course) === 'tbd' ? 'warn' : 'neutral'} icon={courseTiming(course) === 'tbd' ? 'clock' : undefined}>{timingBadge(course)}</Badge>}
              {nPref > 0 && <Badge tone="good" icon="star">{nPref} preferred</Badge>}
              {nAvoid > 0 && <Badge tone="bad" icon="ban">{nAvoid} avoided</Badge>}
              {nLocked > 0 && <Badge icon="lock">{nLocked} locked</Badge>}
              {course.has_reservations && <Badge tone="warn" icon="alert" title="Some sections reserve seats for specific programs">Reserved seats</Badge>}
            </span>
          )}
        </button>
        <span className={s.chev} aria-hidden="true"><Icon name="chevronDown" size={16} /></span>
        <button type="button" className={s.remove} onClick={() => onRemove(course.course_key)} aria-label={`Remove ${course.course_key}`}>
          <Icon name="x" size={15} />
        </button>
      </div>
      {placementNote(course) && (
        <p className={s.note}><Icon name="info" size={13} /><span>{placementNote(course)}</span></p>
      )}

      {open && (
        <div id={panelId} className={s.panel}>
          {!sections && <p className={s.muted}>Loading sections…</p>}
          {instructors.length > 0 && (
            <div className={s.block}>
              <p className={s.label}>Instructors <span className={s.muted}>Tap to prefer, again to avoid</span></p>
              <div className={s.chips}>
                {instructors.map((name) => {
                  const v = choices[name]
                  return (
                    <Chip key={name} onClick={() => cycle(name)} pressed={Boolean(v)}
                      tone={v === 'prefer' ? 'good' : v === 'avoid' ? 'bad' : undefined}
                      icon={v === 'prefer' ? 'star' : v === 'avoid' ? 'ban' : undefined}
                      aria-label={`${name}: ${v === 'prefer' ? 'preferred' : v === 'avoid' ? 'avoided' : 'no preference'}`}>
                      {name}
                    </Chip>
                  )
                })}
              </div>
            </div>
          )}
          {sections && sections.length > 0 && (
            <div className={s.block}>
              <p className={s.label}>Sections <span className={s.muted}>Lock one to force it</span></p>
              <ul className={s.sections}>
                {sections.map((x) => {
                  const isLocked = locked.has(x.class_no)
                  return (
                    <li key={x.class_no} className={`${s.section} ${isLocked ? s.locked : ''} ${x.seats?.status === 'full' ? s.full : ''}`}>
                      <label className={s.sectionLabel}>
                        <input type="checkbox" checked={isLocked} onChange={() => onToggleLock(x.class_no)}
                          aria-label={`Lock section ${x.section}`} />
                        <span className={s.secTop}>
                          <span className={s.secCode}>{x.section}</span>
                          <span className={s.secComp}>{COMPONENT_LABEL[x.component]}</span>
                          <SeatBadge seats={x.seats} />
                          {x.reservation_note && <Badge tone="warn" icon="alert">Reserved</Badge>}
                        </span>
                        <span className={s.secWhen}>{meetingText(x)}</span>
                        <span className={s.secWho}>{x.instructors.join(', ') || 'Instructor TBD'}</span>
                      </label>
                      {x.reservation_note && <p className={s.note}>{x.reservation_note}</p>}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  )
})

export default function SelectedCourses({ selected, colors, sections, prefs, setPrefs, onRemove }) {
  const locked = useMemo(() => new Set(prefs.locked), [prefs.locked])
  const credits = selected.reduce((sum, c) => sum + (c.credits || 0), 0)
  const heavy = credits > TYPICAL_MAX_CREDITS

  const onChoices = useCallback((key, choices) =>
    setPrefs((p) => ({ ...p, instructors: { ...p.instructors, [key]: choices } })), [setPrefs])
  const onToggleLock = useCallback((classNo) => setPrefs((p) => {
    const l = new Set(p.locked)
    if (l.has(classNo)) l.delete(classNo)
    else l.add(classNo)
    return { ...p, locked: [...l] }
  }), [setPrefs])

  return (
    <section className={s.wrap} aria-labelledby="selected-h">
      <div className={s.summary}>
        <h2 id="selected-h" className={s.heading}>Your courses</h2>
        {selected.length > 0 && (
          <span className={`${s.total} ${heavy ? s.heavy : ''}`}>
            {plural(selected.length, 'course')} · <span className="tabular">{credits}</span> credits
          </span>
        )}
      </div>
      {heavy && (
        <p className={s.warning} role="note">
          <Icon name="alert" size={14} /> Over {TYPICAL_MAX_CREDITS} credits is above a typical load and usually needs approval.
        </p>
      )}
      {selected.length === 0 ? (
        <div className={s.empty}>
          <Icon name="layers" size={18} />
          <p>No courses yet. Search above, or press <strong>Try demo</strong> to see an example.</p>
        </div>
      ) : (
        <ul className={s.list}>
          {selected.map((c) => (
            <CourseCard key={c.course_key} course={c} slot={colors[c.course_key]} sections={sections[c.course_key]}
              choices={prefs.instructors[c.course_key] || {}} locked={locked}
              onChoices={onChoices} onToggleLock={onToggleLock} onRemove={onRemove} />
          ))}
        </ul>
      )}
    </section>
  )
}
