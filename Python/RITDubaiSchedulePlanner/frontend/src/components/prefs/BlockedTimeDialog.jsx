import { useState } from 'react'
import { BLOCK_PRESETS } from '../../lib/prefs'
import { DAYS, DAY_LABEL } from '../../lib/format'
import Button from '../ui/Button'
import Dialog from '../ui/Dialog'
import { Chip } from '../ui/Controls'
import s from './Preferences.module.css'

const EMPTY = { label: '', days: ['M', 'T', 'W', 'R'], start: '12:00', end: '13:00' }

export default function BlockedTimeDialog({ open, onClose, onAdd, initial }) {
  const [form, setForm] = useState(() => ({ ...EMPTY, ...(initial || {}) }))
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const valid = form.start && form.end && form.end > form.start && form.days.length > 0
  const toggleDay = (d) => set({ days: form.days.includes(d) ? form.days.filter((x) => x !== d) : DAYS.filter((x) => x === d || form.days.includes(x)) })

  const submit = (e) => {
    e.preventDefault()
    if (!valid) return
    onAdd({ ...form, label: form.label.trim() || 'Blocked' })
    setForm(EMPTY)
    onClose()
  }

  return (
    <Dialog open={open} onClose={onClose} title="Block a time" description="Classes will never be scheduled during this time."
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" type="submit" form="block-form" aria-disabled={!valid}>Add blocked time</Button>
      </>}>
      <form id="block-form" className={s.form} onSubmit={submit}>
        <div className={s.field}>
          <span className={s.fieldLabel} id="preset-label">Quick presets</span>
          <div className={s.chipRow} role="group" aria-labelledby="preset-label">
            {BLOCK_PRESETS.map((p) => (
              <Chip key={p.label} pressed={form.label === p.label} onClick={() => setForm({ ...p, replaceLunch: form.replaceLunch })}>{p.label}</Chip>
            ))}
          </div>
        </div>
        <label className={s.field}>
          <span className={s.fieldLabel}>Label</span>
          <input className={s.textInput} value={form.label} onChange={(e) => set({ label: e.target.value })} placeholder="e.g. Part-time job" maxLength={40} />
        </label>
        <div className={s.field}>
          <span className={s.fieldLabel} id="block-days">Days</span>
          <div className={s.dayRow} role="group" aria-labelledby="block-days">
            {DAYS.map((d) => (
              <button key={d} type="button" className={`${s.day} ${form.days.includes(d) ? s.dayOn : ''}`}
                aria-pressed={form.days.includes(d)} onClick={() => toggleDay(d)}>{DAY_LABEL[d]}</button>
            ))}
          </div>
        </div>
        <div className={s.timeRow}>
          <label className={s.field}>
            <span className={s.fieldLabel}>From</span>
            <input type="time" step="300" className={s.timeInput} value={form.start} onChange={(e) => set({ start: e.target.value })} required />
          </label>
          <label className={s.field}>
            <span className={s.fieldLabel}>To</span>
            <input type="time" step="300" className={s.timeInput} value={form.end} onChange={(e) => set({ end: e.target.value })} required />
          </label>
        </div>
        {!valid && (
          <p className={s.formError} role="alert">
            {form.days.length === 0 ? 'Pick at least one day.' : 'The end time must be after the start time.'}
          </p>
        )}
      </form>
    </Dialog>
  )
}
