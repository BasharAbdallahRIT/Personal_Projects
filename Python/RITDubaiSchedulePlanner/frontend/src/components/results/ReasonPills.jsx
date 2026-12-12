import { parseReason } from '../../lib/format'
import Icon from '../ui/Icon'
import s from './Results.module.css'

export default function ReasonPills({ reasons }) {
  return (
    <ul className={s.pills} aria-label="Why this score">
      {reasons.map((r, i) => {
        const { text, sign, points } = parseReason(r)
        const tone = sign > 0 ? s.pillPlus : sign < 0 ? s.pillMinus : s.pillNeutral
        return (
          <li key={i} className={`${s.pill} ${tone}`}>
            <Icon name={sign > 0 ? 'plus' : sign < 0 ? 'minus' : 'info'} size={12} strokeWidth={2.4} />
            <span>{text}</span>
            {points != null && <span className={s.pillPts}>{sign > 0 ? '+' : '−'}{points}</span>}
          </li>
        )
      })}
    </ul>
  )
}
