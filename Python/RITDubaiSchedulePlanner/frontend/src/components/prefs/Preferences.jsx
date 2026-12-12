import { useState } from 'react'
import { DAYS, DAY_LABEL, DAY_NAME, fmtRange } from '../../lib/format'
import { LUNCH_TR_LABEL, LUNCH_TR_PRESETS, MAX_GAP_OPTIONS, isLunchTR, newId } from '../../lib/prefs'
import { windowDays, windowText } from '../../lib/commonHours'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import { Chip, Switch } from '../ui/Controls'
import SegmentedControl from '../ui/SegmentedControl'
import Tooltip from '../ui/Tooltip'
import BlockedTimeDialog from './BlockedTimeDialog'
import s from './Preferences.module.css'

const dayList = (days) => (days.length === 5 ? 'Weekdays' : days.length ? days.map((d) => DAY_LABEL[d]).join(' ') : 'Every day')

function TimeField({ label, value, onChange }) {
  return (
    <label className={s.field}>
      <span className={s.fieldLabel}>{label}</span>
      <span className={s.timeWrap}>
        <input type="time" step="300" className={s.timeInput} value={value} onChange={(e) => onChange(e.target.value)} />
        {value && (
          <button type="button" className={s.timeClear} onClick={() => onChange('')} aria-label={`Clear ${label.toLowerCase()}`}>
            <Icon name="x" size={12} />
          </button>
        )}
      </span>
    </label>
  )
}

function CommonHourSwitch({ windows, checked, onChange }) {
  const when = windowText(windows)
  return (
    <Switch
      label="Exclude common hour"
      checked={checked}
      onChange={onChange}
      hint={checked ? `Common hour (${when}) isn't counted as a gap.` : 'Common hour counts toward gaps.'}
      info={
        <Tooltip toggle content={`${windowDays(windows)} have no classes in this window in the published schedule.`}>
          <button type="button" className={s.infoBtn} aria-label="About the common hour">
            <Icon name="info" size={14} />
          </button>
        </Tooltip>
      }
    />
  )
}

export default function Preferences({ prefs, setPrefs, seatsConnected, commonHours = [] }) {
  // The dialog remounts (fresh form) each time it opens, with optional initial values.
  const [dialog, setDialog] = useState({ open: false, initial: null, n: 0 })
  const setAdding = (initial) => setDialog((d) => (initial ? { open: true, initial, n: d.n + 1 } : { ...d, open: false }))
  const set = (patch) => setPrefs((p) => ({ ...p, ...patch }))
  const toggleDay = (d) => setPrefs((p) => ({ ...p, daysOff: p.daysOff.includes(d) ? p.daysOff.filter((x) => x !== d) : [...p.daysOff, d] }))
  // One Tue/Thu lunch block at a time: picking a preset replaces the previous one.
  const setLunch = (p) => setPrefs((x) => ({
    ...x,
    blocked: [...x.blocked.filter((b) => !isLunchTR(b)), ...(p ? [{ id: newId(), label: LUNCH_TR_LABEL, days: ['T', 'R'], ...p }] : [])],
  }))
  const windowInvalid = prefs.earliest && prefs.latest && prefs.latest <= prefs.earliest

  return (
    <section className={s.wrap} aria-labelledby="prefs-h">
      <h2 id="prefs-h" className={s.heading}>Preferences</h2>

      <div className={s.field}>
        <span className={s.fieldLabel} id="days-off-label">Days off</span>
        <div className={s.dayRow} role="group" aria-labelledby="days-off-label">
          {DAYS.map((d) => {
            const off = prefs.daysOff.includes(d)
            return (
              <button key={d} type="button" className={`${s.day} ${off ? s.dayOff : ''}`} aria-pressed={off}
                title={`${DAY_NAME[d]} off`} onClick={() => toggleDay(d)}>
                {DAY_LABEL[d]}
              </button>
            )
          })}
        </div>
      </div>

      <div className={s.timeRow}>
        <TimeField label="Earliest start" value={prefs.earliest} onChange={(v) => set({ earliest: v })} />
        <TimeField label="Latest end" value={prefs.latest} onChange={(v) => set({ latest: v })} />
      </div>
      {windowInvalid && <p className={s.formError} role="alert">Latest end must be after earliest start.</p>}

      <div className={s.field}>
        <span className={s.fieldLabel}>Max gap between classes</span>
        <SegmentedControl className={s.stretch} label="Max gap between classes" options={MAX_GAP_OPTIONS}
          value={prefs.maxGap} onChange={(v) => set({ maxGap: v })} />
        {commonHours.length > 0 && (
          <CommonHourSwitch windows={commonHours} checked={prefs.excludeCommonHour !== false}
            onChange={(v) => set({ excludeCommonHour: v })} />
        )}
      </div>

      {seatsConnected && (
        <Switch label="Hide full sections" hint="Otherwise full sections rank last"
          checked={Boolean(prefs.ignoreFull)} onChange={(v) => set({ ignoreFull: v })} />
      )}

      <div className={s.field}>
        <div className={s.fieldHead}>
          <span className={s.fieldLabel}>Blocked times</span>
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdding({})}>Add</Button>
        </div>
        {prefs.blocked.length === 0 ? (
          <p className={s.hint}>Work, commute or prayer? Block it and no class will land there.</p>
        ) : (
          <div className={s.chipRow}>
            {prefs.blocked.map((b) => (
              <Chip key={b.id} icon="clock" removeLabel={`Remove ${b.label}`}
                onRemove={() => set({ blocked: prefs.blocked.filter((x) => x.id !== b.id) })}>
                <strong className={s.chipStrong}>{b.label}</strong> {dayList(b.days)} · {fmtRange(b.start, b.end)}
              </Chip>
            ))}
          </div>
        )}
        <div className={s.quickRow}>
          <span className={s.quickLabel} id="lunch-tr-label">Keep lunch free (Tue/Thu)</span>
          <div className={s.chipRow} role="group" aria-labelledby="lunch-tr-label">
            {LUNCH_TR_PRESETS.map((p) => {
              const on = prefs.blocked.some((b) => isLunchTR(b) && b.start === p.start && b.end === p.end)
              return (
                <Chip key={p.start} pressed={on} onClick={() => setLunch(on ? null : p)}>{fmtRange(p.start, p.end)}</Chip>
              )
            })}
            <Chip pressed={false} onClick={() => setAdding({ label: LUNCH_TR_LABEL, days: ['T', 'R'], start: '12:00', end: '13:00', replaceLunch: true })}>
              Custom…
            </Chip>
          </div>
        </div>
      </div>

      <BlockedTimeDialog key={dialog.n} open={dialog.open} initial={dialog.initial} onClose={() => setAdding(null)}
        onAdd={({ replaceLunch, ...b }) => setPrefs((p) => ({
          ...p,
          blocked: [...(replaceLunch && isLunchTR(b) ? p.blocked.filter((x) => !isLunchTR(x)) : p.blocked), { ...b, id: newId() }],
        }))} />
    </section>
  )
}
