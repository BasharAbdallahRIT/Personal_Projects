import { useCallback, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFloating } from './floating'
import s from './Floating.module.css'

/**
 * Click-to-open, non-modal popover. `trigger` is a render function receiving
 * the props to spread on the trigger button. Escape and outside clicks close
 * it and return focus to the trigger.
 */
export default function Popover({ trigger, children, label, placement = 'bottom', align = 'end', className = '' }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const [anchor, setAnchor] = useState(null)
  const [panel, setPanel] = useState(null)
  const style = useFloating(anchor, panel, open, placement, align)
  const close = useCallback(() => {
    setOpen(false)
    anchor?.focus()
  }, [anchor])

  useEffect(() => {
    if (!open) return
    const onPointer = (e) => {
      if (!anchor?.contains(e.target) && !panel?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, anchor, panel, close])

  return (
    <>
      {trigger({
        ref: setAnchor,
        'aria-expanded': open,
        'aria-controls': open ? id : undefined,
        'aria-haspopup': 'dialog',
        onClick: () => setOpen((o) => !o),
      })}
      {open && createPortal(
        <div ref={setPanel} id={id} role="dialog" aria-label={label} className={`${s.panel} ${className}`} style={style}>
          {typeof children === 'function' ? children({ close }) : children}
        </div>,
        document.body,
      )}
    </>
  )
}
