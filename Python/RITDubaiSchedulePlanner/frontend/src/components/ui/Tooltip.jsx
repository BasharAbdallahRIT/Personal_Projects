import { cloneElement, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFloating } from './floating'
import s from './Floating.module.css'

/** Hover/focus tooltip. The child must accept ref, aria-describedby and event props. */
/** `toggle`: clicking (or tapping) the trigger also opens it, for touch screens. */
export default function Tooltip({ content, children, placement = 'top', toggle = false }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState(null)
  const [tip, setTip] = useState(null)
  const style = useFloating(anchor, tip, open, placement)
  if (!content) return children

  const show = () => setOpen(true)
  const hide = () => setOpen(false)
  const child = cloneElement(children, {
    ref: setAnchor,
    'aria-describedby': id,
    onMouseEnter: (e) => { children.props.onMouseEnter?.(e); show() },
    onMouseLeave: (e) => { children.props.onMouseLeave?.(e); hide() },
    onFocus: (e) => { children.props.onFocus?.(e); show() },
    onBlur: (e) => { children.props.onBlur?.(e); hide() },
    onKeyDown: (e) => { children.props.onKeyDown?.(e); if (e.key === 'Escape') hide() },
    ...(toggle ? { onClick: (e) => { children.props.onClick?.(e); setOpen((o) => !o) } } : {}),
  })
  return (
    <>
      {child}
      {createPortal(
        <div ref={setTip} id={id} role="tooltip" className={`${s.tooltip} ${open ? s.open : ''}`} style={style}>
          {content}
        </div>,
        document.body,
      )}
    </>
  )
}
