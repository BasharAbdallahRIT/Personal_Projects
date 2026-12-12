import { useEffect, useId, useRef } from 'react'
import Button from './Button'
import s from './Dialog.module.css'

/**
 * Modal dialog built on <dialog>.showModal(): the browser traps focus and
 * makes the page inert; we restore focus to the opener on close.
 * variant: 'center' | 'sheet' (slides in from the right) | 'bottom' (bottom sheet on phones)
 */
export default function Dialog({ open, onClose, title, description, children, footer, variant = 'center' }) {
  const ref = useRef(null)
  const titleId = useId()
  const opener = useRef(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      opener.current = document.activeElement
      d.showModal()
    } else if (!open && d.open) {
      d.close()
    }
  }, [open])

  useEffect(() => {
    const d = ref.current
    const onNativeClose = () => {
      opener.current?.focus?.()
      if (open) onClose()
    }
    d.addEventListener('close', onNativeClose)
    return () => d.removeEventListener('close', onNativeClose)
  }, [open, onClose])

  const onBackdrop = (e) => { if (e.target === ref.current) onClose() }

  return (
    <dialog ref={ref} className={`${s.dialog} ${s[variant]}`} aria-labelledby={titleId} onMouseDown={onBackdrop}>
      {open && (
        <div className={s.inner}>
          <header className={s.header}>
            <div>
              <h2 id={titleId} className={s.title}>{title}</h2>
              {description && <p className={s.description}>{description}</p>}
            </div>
            <Button variant="ghost" size="sm" iconOnly icon="x" aria-label="Close" onClick={onClose} />
          </header>
          <div className={s.body}>{children}</div>
          {footer && <footer className={s.footer}>{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}
