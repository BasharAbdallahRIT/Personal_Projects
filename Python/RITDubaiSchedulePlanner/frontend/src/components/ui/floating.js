import { useLayoutEffect, useState } from 'react'

const GAP = 8
const MARGIN = 8

/**
 * Position a fixed floating element next to an anchor element, flipping to the
 * other side and clamping to the viewport so it never overflows the screen.
 * placement: 'top' | 'bottom' | 'right' | 'left' (preferred side).
 */
export function useFloating(anchorEl, floatingEl, open, placement = 'bottom', align = 'center') {
  const [style, setStyle] = useState({ position: 'fixed', top: -9999, left: -9999 })

  useLayoutEffect(() => {
    if (!open || !anchorEl || !floatingEl) return
    const update = () => {
      const a = anchorEl.getBoundingClientRect()
      const fw = floatingEl.offsetWidth
      const fh = floatingEl.offsetHeight
      const vw = window.innerWidth
      const vh = window.innerHeight
      let side = placement
      if (side === 'bottom' && a.bottom + GAP + fh > vh - MARGIN && a.top - GAP - fh > MARGIN) side = 'top'
      else if (side === 'top' && a.top - GAP - fh < MARGIN && a.bottom + GAP + fh < vh - MARGIN) side = 'bottom'
      else if (side === 'right' && a.right + GAP + fw > vw - MARGIN) side = a.left - GAP - fw > MARGIN ? 'left' : 'bottom'
      else if (side === 'left' && a.left - GAP - fw < MARGIN) side = a.right + GAP + fw < vw - MARGIN ? 'right' : 'bottom'

      let top
      let left
      if (side === 'top' || side === 'bottom') {
        top = side === 'top' ? a.top - GAP - fh : a.bottom + GAP
        left = align === 'start' ? a.left : align === 'end' ? a.right - fw : a.left + a.width / 2 - fw / 2
      } else {
        left = side === 'right' ? a.right + GAP : a.left - GAP - fw
        top = a.top
      }
      left = Math.max(MARGIN, Math.min(left, vw - fw - MARGIN))
      top = Math.max(MARGIN, Math.min(top, vh - fh - MARGIN))
      setStyle({ position: 'fixed', top, left })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(floatingEl)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [open, anchorEl, floatingEl, placement, align])

  return style
}
