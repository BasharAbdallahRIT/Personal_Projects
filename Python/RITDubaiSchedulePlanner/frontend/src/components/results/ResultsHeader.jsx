import { DAY_LABEL, fmtDuration, fmtTime } from '../../lib/format'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import Popover from '../ui/Popover'
import { parseReason } from '../../lib/format'
import { ScoreRing } from '../ui/Controls'
import { SORTS } from '../../lib/schedules'
import s from './Results.module.css'

function ScoreExplainer({ sch }) {
  return (
    <div className={s.explain}>
      <p className={s.explainTitle}>Score {Math.round(sch.score)} / 100</p>
      <p className={s.explainText}>
        Every schedule starts at 100. It loses points for each campus day (8), each hour of gaps (4),
        classes before 9am or after 6pm (1 each), sections with seat reservations (3) or that are full (15), and gains 10 per
        preferred instructor. Higher is better; it can go above 100 with preferred instructors.
      </p>
      <ul className={s.explainList} aria-label="This schedule">
        {sch.reasons.map((r, i) => {
          const { text, sign, points } = parseReason(r)
          return (
            <li key={i}><span>{text}</span>{points != null && <strong className="tabular">{sign > 0 ? '+' : '−'}{points}</strong>}</li>
          )
        })}
      </ul>
    </div>
  )
}

const daysText = (sch) => sch.campus_days.map((d) => DAY_LABEL[d]).join(' ') || 'Online only'

export default function ResultsHeader({ list, index, onIndex, sort, onSort, truncated }) {
  const sch = list[index]
  const total = list.length
  return (
    <div className={s.header}>
      <div className={s.navBlock}>
      <div className={s.nav}>
        <Button variant="secondary" iconOnly icon="chevronLeft" aria-label="Previous schedule" disabled={index === 0} onClick={() => onIndex(index - 1)} />
        <Popover label="Jump to schedule" align="start" trigger={(p) => (
          <button {...p} type="button" className={s.jump} aria-label={`Schedule ${index + 1} of ${total}. Jump to another schedule`}>
            <span>Schedule <strong className="tabular">{index + 1}</strong> <span className={s.of}>of {total}{truncated ? '+' : ''}</span></span>
            <Icon name="chevronDown" size={14} />
          </button>
        )}>
          {({ close }) => (
            <ul className={s.jumpList} role="listbox" aria-label="Schedules">
              {list.map((x, i) => (
                <li key={x.rank} role="option" aria-selected={i === index}>
                  <button type="button" className={`${s.jumpItem} ${i === index ? s.jumpActive : ''}`} onClick={() => { onIndex(i); close() }}>
                    <span className={s.jumpNum}>{i + 1}</span>
                    <span className={s.jumpMain}>
                      <span>{daysText(x)}</span>
                      <span className={s.jumpMeta}>{x.total_gap_minutes ? `${fmtDuration(x.total_gap_minutes)} gaps` : 'No gaps'} · from {fmtTime(x.earliest)}</span>
                    </span>
                    <span className={s.jumpScore}>{Math.round(x.score)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Popover>
        <Button variant="secondary" iconOnly icon="chevronRight" aria-label="Next schedule" disabled={index >= total - 1} onClick={() => onIndex(index + 1)} />
      </div>
        <p className={s.subtitle}>
          <span>{daysText(sch)}</span>
          <span aria-hidden="true"> · </span>
          <span>{sch.total_gap_minutes ? `${fmtDuration(sch.total_gap_minutes)} of gaps` : 'No gaps'}</span>
          <span aria-hidden="true"> · </span>
          <span>{fmtTime(sch.earliest)}–{fmtTime(sch.latest)}</span>
        </p>
      </div>

      <label className={s.sort}>
        <span className="sr-only">Sort schedules by</span>
        <Icon name="filter" size={14} />
        <select value={sort} onChange={(e) => onSort(e.target.value)}>
          {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="chevronDown" size={14} />
      </label>

      <Popover label="How the score works" trigger={(p) => (
        <button {...p} type="button" className={s.score} aria-label={`Score ${Math.round(sch.score)} out of 100. How the score works`}>
          <ScoreRing score={sch.score} />
          <span className={s.scoreText} aria-hidden="true">
            <span className={s.scoreLabel}>Score</span>
            <span className={s.scoreOutOf}>out of 100 <Icon name="info" size={12} /></span>
          </span>
        </button>
      )}>
        <ScoreExplainer sch={sch} />
      </Popover>
    </div>
  )
}
