import { useLayoutEffect, useRef, useState } from 'react'
import s from './SegmentedControl.module.css'

/** Radio group styled as a segmented control with a sliding indicator. Arrow keys move the selection. */
export default function SegmentedControl({ options, value, onChange, label, size = 'md', className = '' }) {
  const refs = useRef([])
  const [indicator, setIndicator] = useState(null)
  const index = Math.max(0, options.findIndex((o) => o.value === value))

  useLayoutEffect(() => {
    const el = refs.current[index]
    if (!el) return
    const measure = () => setIndicator({ left: el.offsetLeft, width: el.offsetWidth })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [index, options.length])

  const onKeyDown = (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={`${s.group} ${s[size]} ${className}`} onKeyDown={onKeyDown}>
      {indicator && <span className={s.indicator} style={{ transform: `translateX(${indicator.left}px)`, width: indicator.width }} aria-hidden="true" />}
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => { refs.current[i] = el }}
          type="button"
          role="radio"
          aria-checked={i === index}
          aria-label={o.ariaLabel}
          tabIndex={i === index ? 0 : -1}
          className={`${s.option} ${i === index ? s.active : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
