import { useId, useMemo, useRef, useState } from 'react'
import { useDebouncedValue } from '../../hooks'
import { searchCourses } from '../../lib/fuzzy'
import Icon from '../ui/Icon'
import { Badge, Chip } from '../ui/Controls'
import { courseTiming, timingBadge } from '../../lib/timing'
import { attributeOptions } from '../../lib/attributes'
import AttributeFilter from './AttributeFilter'
import VirtualList from './VirtualList'
import s from './CourseSearch.module.css'

const ROW_H = 64
const MAX_H = 6 * ROW_H

function Highlight({ text, ranges }) {
  if (!ranges?.length) return text
  const out = []
  let at = 0
  ranges.forEach(([a, b], i) => {
    if (a > at) out.push(text.slice(at, a))
    out.push(<mark key={i}>{text.slice(a, b)}</mark>)
    at = b
  })
  out.push(text.slice(at))
  return out
}

export default function CourseSearch({ catalog, catalogLoading, attributes, selected, onAdd }) {
  const listId = useId()
  const [query, setQuery] = useState('')
  const [attrs, setAttrs] = useState([])
  const [active, setActive] = useState(0)
  const list = useRef(null)
  const debounced = useDebouncedValue(query, 90)
  const options = useMemo(() => attributeOptions(attributes), [attributes])
  const results = useMemo(() => {
    if (!debounced.trim() && !attrs.length) return []
    return searchCourses(catalog, debounced, attrs)
  }, [catalog, debounced, attrs])
  const open = Boolean(query.trim() || attrs.length)
  const selectedKeys = useMemo(() => new Set(selected.map((c) => c.course_key)), [selected])
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0))

  const move = (i) => {
    const next = Math.max(0, Math.min(results.length - 1, i))
    setActive(next)
    list.current?.scrollToIndex(next)
  }

  const pick = (r) => {
    if (!r || selectedKeys.has(r.course.course_key)) return
    onAdd(r.course)
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(activeIndex + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(activeIndex - 1) }
    else if (e.key === 'Home' && open) { e.preventDefault(); move(0) }
    else if (e.key === 'End' && open) { e.preventDefault(); move(results.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(results[activeIndex]) }
    else if (e.key === 'Escape') { setQuery(''); setActive(0) }
  }

  const optionId = (i) => `${listId}-opt-${i}`

  return (
    <section className={s.section} aria-labelledby={`${listId}-h`}>
      <h2 id={`${listId}-h`} className={s.heading}>Add courses</h2>
      <div className={s.searchRow}>
        <div className={s.inputWrap}>
          <Icon name="search" size={16} className={s.searchIcon} />
          <input
            className={s.input}
            role="combobox"
            aria-expanded={open && results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results.length ? optionId(activeIndex) : undefined}
            placeholder="Search MATH 181, Calculus, instructor…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0) }}
            onKeyDown={onKeyDown}
            aria-label="Search courses"
            autoComplete="off"
            spellCheck="false"
          />
          {query && (
            <button type="button" className={s.clear} onClick={() => setQuery('')} aria-label="Clear search">
              <Icon name="x" size={14} />
            </button>
          )}
        </div>
        <AttributeFilter options={options} value={attrs} onChange={(v) => { setAttrs(v); setActive(0) }} />
      </div>

      {attrs.length > 0 && (
        <div className={s.activeAttrs} aria-label="Active attribute filters">
          {attrs.map((a) => (
            <Chip key={a} onRemove={() => setAttrs(attrs.filter((x) => x !== a))} removeLabel={`Remove ${a} filter`}>
              {a}
            </Chip>
          ))}
        </div>
      )}

      {open && (
        <div className={s.results}>
          <div className={s.resultsMeta} aria-live="polite">
            {catalogLoading ? 'Loading courses…' : `${results.length} course${results.length === 1 ? '' : 's'}`}
            {results.length > 0 && <span className={s.hintKeys}>↑↓ to move · Enter to add</span>}
          </div>
          {results.length === 0 && !catalogLoading && (
            <p className={s.noResults}>No courses match. Try a subject code like <strong>PSYC</strong> or fewer filters.</p>
          )}
          {results.length > 0 && (
            <VirtualList
              ref={list}
              id={listId}
              role="listbox"
              aria-label="Matching courses"
              className={s.listbox}
              count={results.length}
              rowHeight={ROW_H}
              maxHeight={MAX_H}
              renderRow={(i, style) => {
                const r = results[i]
                const c = r.course
                const added = selectedKeys.has(c.course_key)
                return (
                  <div
                    key={c.course_key}
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === activeIndex}
                    aria-disabled={added || undefined}
                    aria-setsize={results.length}
                    aria-posinset={i + 1}
                    className={`${s.option} ${i === activeIndex ? s.optionActive : ''} ${added ? s.optionAdded : ''}`}
                    style={style}
                    onMouseMove={() => i !== activeIndex && setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(r)}
                  >
                    <div className={s.optMain}>
                      <span className={s.optCode}><Highlight text={c.course_key} ranges={r.keyRanges} /></span>
                      <span className={s.optTitle}><Highlight text={c.title} ranges={r.titleRanges} /></span>
                    </div>
                    <div className={s.optMeta}>
                      {c.credits != null && <span className="tabular">{c.credits} cr</span>}
                      {c.department && <span className={s.optDept}>{c.department.toLowerCase()}</span>}
                      {c.components.filter((x) => x !== 'LEC').map((x) => <Badge key={x}>+{x === 'LAB' ? 'Lab' : x === 'REC' ? 'Rec' : 'Studio'}</Badge>)}
                      {c.attribute_codes.slice(0, 3).map((a) => <Badge key={a} tone="accent">{a}</Badge>)}
                      {timingBadge(c) && <Badge tone={courseTiming(c) === 'tbd' ? 'warn' : 'neutral'} icon={courseTiming(c) === 'tbd' ? 'clock' : undefined}>{timingBadge(c)}</Badge>}
                    </div>
                    <span className={s.optAction} aria-hidden="true">
                      {added ? <><Icon name="check" size={14} /> Added</> : <><Icon name="plus" size={14} /> Add</>}
                    </span>
                  </div>
                )
              }}
            />
          )}
        </div>
      )}
    </section>
  )
}
