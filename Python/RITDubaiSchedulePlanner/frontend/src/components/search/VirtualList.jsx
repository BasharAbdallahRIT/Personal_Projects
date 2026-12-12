import { forwardRef, useImperativeHandle, useRef, useState } from 'react'

/**
 * Fixed-row-height windowed list: only rows in view (plus overscan) are in the
 * DOM, so long result sets stay fast. Exposes scrollToIndex().
 */
const VirtualList = forwardRef(function VirtualList(
  { count, rowHeight, maxHeight, renderRow, overscan = 4, className, ...rest },
  ref,
) {
  const box = useRef(null)
  const [scrollTop, setScrollTop] = useState(0)
  const height = Math.min(count * rowHeight, maxHeight)
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)
  const last = Math.min(count, Math.ceil((scrollTop + height) / rowHeight) + overscan)

  useImperativeHandle(ref, () => ({
    scrollToIndex(i) {
      const el = box.current
      if (!el) return
      const top = i * rowHeight
      if (top < el.scrollTop) el.scrollTop = top
      else if (top + rowHeight > el.scrollTop + height) el.scrollTop = top + rowHeight - height
    },
  }), [rowHeight, height])

  const rows = []
  for (let i = first; i < last; i++) rows.push(renderRow(i, { position: 'absolute', top: i * rowHeight, left: 0, right: 0, height: rowHeight }))

  return (
    <div ref={box} className={className} style={{ height, overflowY: 'auto', position: 'relative' }}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)} {...rest}>
      <div style={{ height: count * rowHeight, position: 'relative' }}>{rows}</div>
    </div>
  )
})

export default VirtualList
