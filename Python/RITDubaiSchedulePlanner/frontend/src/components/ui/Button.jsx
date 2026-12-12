import { forwardRef } from 'react'
import Icon from './Icon'
import s from './Button.module.css'

/**
 * variant: primary | secondary | ghost | danger
 * size: sm | md | lg
 * Pass `iconOnly` with an aria-label for icon buttons.
 */
const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', icon, iconRight, iconOnly, loading, className = '', children, ...rest },
  ref,
) {
  const cls = [s.btn, s[variant], s[size], iconOnly ? s.iconOnly : '', loading ? s.loading : '', className].join(' ')
  return (
    <button ref={ref} type="button" className={cls} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className={s.spinner} aria-hidden="true" /> : icon && <Icon name={icon} size={size === 'sm' ? 14 : 16} />}
      {children && <span className={s.label}>{children}</span>}
      {iconRight && <Icon name={iconRight} size={14} />}
    </button>
  )
})

export default Button
