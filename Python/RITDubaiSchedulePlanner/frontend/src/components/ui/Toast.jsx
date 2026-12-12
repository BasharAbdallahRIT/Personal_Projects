import { useCallback, useMemo, useRef, useState } from 'react'
import { ToastContext } from './toastContext'
import Icon from './Icon'
import s from './Toast.module.css'

/** Non-blocking confirmations announced politely to screen readers. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const seq = useRef(0)

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  /** toast(message, tone?, { action: { label, onClick }, duration }?) */
  const toast = useCallback((message, tone = 'success', opts = {}) => {
    const id = ++seq.current
    setToasts((t) => [...t.slice(-2), { id, message, tone, action: opts.action }])
    setTimeout(() => dismiss(id), opts.duration || (opts.action ? 9000 : 3200))
  }, [dismiss])

  const value = useMemo(() => toast, [toast])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={s.region} role="status" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`${s.toast} ${s[t.tone]}`}>
            <Icon name={t.tone === 'error' ? 'alert' : 'check'} size={16} />
            <span>{t.message}</span>
            {t.action && (
              <button type="button" className={s.action} onClick={() => { t.action.onClick(); dismiss(t.id) }}>{t.action.label}</button>
            )}
            <button className={s.close} onClick={() => dismiss(t.id)} aria-label="Dismiss notification">
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
