import s from './Results.module.css'

function fmtAsOf(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** Where live seat counts come from, and their loading progress. Hidden when no seat source is connected. */
export default function SeatStatus({ meta, canRefresh, onRefresh }) {
  if (!meta?.connected) return null
  const pending = meta.pending || 0
  return (
    <div className={`${s.seatStatus} ${meta.error ? s.seatWarn : ''}`} role="status">
      <span className={`${s.seatDot} ${pending ? s.seatBusy : ''}`} aria-hidden="true" />
      <span>
        {pending > 0
          ? `Loading live seat counts for ${pending} section${pending > 1 ? 's' : ''}…`
          : `Live seats${meta.as_of ? ` as of ${fmtAsOf(meta.as_of)}` : ''}. Confirm in SIS before enrolling.`}
        {meta.error && ` ${meta.error}.`}
      </span>
      {canRefresh && <button type="button" className={s.linkBtn} onClick={onRefresh}>Update with new counts</button>}
    </div>
  )
}
