import { useId } from 'react'
import Icon from './Icon'
import s from './Controls.module.css'

/** Toggleable chip (aria-pressed) or static badge-like chip with an optional remove button. */
export function Chip({ children, pressed, onClick, onRemove, removeLabel, icon, tone, className = '', ...rest }) {
  const cls = `${s.chip} ${tone ? s[tone] : ''} ${pressed ? s.pressed : ''} ${className}`
  if (onClick) {
    return (
      <button type="button" className={cls} aria-pressed={pressed} onClick={onClick} {...rest}>
        {icon && <Icon name={icon} size={13} />}
        {children}
      </button>
    )
  }
  return (
    <span className={cls} {...rest}>
      {icon && <Icon name={icon} size={13} />}
      <span className={s.chipText}>{children}</span>
      {onRemove && (
        <button type="button" className={s.chipRemove} onClick={onRemove} aria-label={removeLabel}>
          <Icon name="x" size={12} />
        </button>
      )}
    </span>
  )
}

export function Badge({ children, tone = 'neutral', icon, title }) {
  return (
    <span className={`${s.badge} ${s[tone]}`} title={title}>
      {icon && <Icon name={icon} size={11} strokeWidth={2.2} />}
      {children}
    </span>
  )
}

/**
 * Accessible on/off switch: a native checkbox with role="switch", so Space
 * toggles it and screen readers announce the label, the on/off state and the
 * hint (via aria-describedby). `info` renders next to the label, outside it,
 * so an info button there never toggles the switch.
 */
export function Switch({ checked, onChange, label, hint, info }) {
  const id = useId()
  return (
    <div className={s.switchRow}>
      <span className={s.switchText}>
        <span className={s.switchLabelLine}>
          <label htmlFor={id} className={s.switchLabel}>{label}</label>
          {info}
        </span>
        {hint && <span id={`${id}-hint`} className={s.hint}>{hint}</span>}
      </span>
      {/* the wrapping label gives the small switch a 44px tap area */}
      <label className={s.switchHit} htmlFor={id}>
        <input id={id} type="checkbox" role="switch" className={s.switch} checked={checked}
          aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.checked)} />
      </label>
    </div>
  )
}

/** Small circular meter for the 0–100 schedule score. */
export function ScoreRing({ score, size = 44 }) {
  const value = Math.max(0, Math.min(100, Math.round(score)))
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const tone = value >= 70 ? 'good' : value >= 45 ? 'mid' : 'low'
  return (
    <span className={`${s.ring} ${s[tone]}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} className={s.ringTrack} />
        <circle cx={size / 2} cy={size / 2} r={r} className={s.ringValue}
          strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <span className={s.ringNum}>{value}</span>
    </span>
  )
}

export function Kbd({ children }) {
  return <kbd className={s.kbd}>{children}</kbd>
}
