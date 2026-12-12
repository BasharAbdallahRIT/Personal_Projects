import { Badge } from './Controls'

const TEXT = {
  open: (x) => `${x.available} open`,
  almost_full: (x) => `${x.available} left`,
  full: (x) => (x.waitlist ? `Full · ${x.waitlist} waitlist` : 'Full'),
}
const TONE = { open: 'good', almost_full: 'warn', full: 'bad' }

/** Live seat count badge; renders nothing when there is no seat data. */
export default function SeatBadge({ seats }) {
  if (!seats || seats.status === 'unknown') return null
  return (
    <Badge tone={TONE[seats.status]} title={`${seats.enrolled} enrolled of ${seats.capacity}`}>
      {TEXT[seats.status](seats)}
    </Badge>
  )
}
