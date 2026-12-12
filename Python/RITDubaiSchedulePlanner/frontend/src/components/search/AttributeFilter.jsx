import { useMemo, useState } from 'react'
import Popover from '../ui/Popover'
import Icon from '../ui/Icon'
import s from './CourseSearch.module.css'

export default function AttributeFilter({ options, value, onChange }) {
  const [q, setQ] = useState('')
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return options.filter((o) => !needle || o.code.toLowerCase().includes(needle) || o.label.toLowerCase().includes(needle))
  }, [options, q])
  const groups = useMemo(() => {
    const g = {}
    for (const o of filtered) (g[o.group] ||= []).push(o)
    return Object.entries(g)
  }, [filtered])
  const toggle = (v) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])

  return (
    <Popover label="Filter by attribute" align="end" trigger={(p) => (
      <button {...p} type="button" className={`${s.filterBtn} ${value.length ? s.filterOn : ''}`} title="Filter by attribute">
        <Icon name="filter" size={15} />
        <span className={s.filterLabel}>Attributes</span>
        {value.length > 0 && <span className={s.filterCount}>{value.length}<span className="sr-only"> selected</span></span>}
      </button>
    )}>
      <div className={s.attrPanel}>
        <div className={s.attrSearch}>
          <Icon name="search" size={14} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search attributes" aria-label="Search attributes" />
        </div>
        <div className={s.attrList}>
          {groups.length === 0 && <p className={s.attrEmpty}>No attributes match.</p>}
          {groups.map(([group, items]) => (
            <fieldset key={group} className={s.attrGroup}>
              <legend>{group}</legend>
              {items.map((o) => (
                <label key={o.value} className={s.attrItem}>
                  <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
                  <span className={s.attrCode}>{o.code}</span>
                  <span className={s.attrDesc}>{o.label}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        {value.length > 0 && (
          <div className={s.attrFoot}>
            <button type="button" className={s.linkBtn} onClick={() => onChange([])}>Clear all</button>
          </div>
        )}
      </div>
    </Popover>
  )
}
