import { relaxLabel } from '../../lib/prefs'
import Button from '../ui/Button'
import Icon from '../ui/Icon'
import s from './Results.module.css'

function Illustration({ kind }) {
  // Simple line illustrations drawn with theme tokens (no external assets).
  if (kind === 'blocked') {
    return (
      <svg className={s.illus} viewBox="0 0 120 88" aria-hidden="true">
        <rect x="10" y="10" width="100" height="68" rx="10" className={s.ilFrame} />
        <path d="M10 26h100" className={s.ilLine} />
        <rect x="22" y="36" width="30" height="14" rx="4" className={s.ilBlockA} />
        <rect x="40" y="44" width="30" height="14" rx="4" className={s.ilBlockB} />
        <circle cx="86" cy="58" r="12" className={s.ilBad} />
        <path d="M81 53l10 10M91 53L81 63" className={s.ilBadX} />
      </svg>
    )
  }
  return (
    <svg className={s.illus} viewBox="0 0 120 88" aria-hidden="true">
      <rect x="10" y="10" width="100" height="68" rx="10" className={s.ilFrame} />
      <path d="M10 26h100M36 26v52M62 26v52M88 26v52" className={s.ilLine} />
      <rect x="15" y="32" width="17" height="16" rx="3" className={s.ilBlockA} />
      <rect x="41" y="44" width="17" height="22" rx="3" className={s.ilBlockB} />
      <rect x="67" y="34" width="17" height="12" rx="3" className={s.ilBlockC} />
      <rect x="93" y="52" width="13" height="14" rx="3" className={s.ilBlockA} />
    </svg>
  )
}

const STEPS = [
  { title: 'Add courses', text: 'Search by code, name or instructor.' },
  { title: 'Set preferences', text: 'Days off, time window, gaps, blocked times.' },
  { title: 'Generate', text: 'Get ranked, clash-free weekly schedules.' },
]

export function EmptyState({ onDemo, hasCourses, onGenerate }) {
  return (
    <div className={`${s.state} ${s.emptyState}`}>
      <Illustration kind="empty" />
      <h2 className={s.stateTitle}>{hasCourses ? 'Ready when you are' : 'Plan your week'}</h2>
      <p className={s.stateText}>
        {hasCourses
          ? 'Set any preferences, then generate. Every combination is checked for clashes and ranked.'
          : 'Build a conflict-free weekly schedule in three steps.'}
      </p>
      <ol className={s.guide}>
        {STEPS.map((st, i) => (
          <li key={st.title} className={`${s.guideStep} ${hasCourses && i === 0 ? s.guideDone : ''}`}>
            <span className={s.guideNum} aria-hidden="true">{hasCourses && i === 0 ? <Icon name="check" size={14} /> : i + 1}</span>
            <span>
              <strong>{st.title}</strong>
              {hasCourses && i === 0 && <span className="sr-only"> (done)</span>}
              <span className={s.guideText}>{st.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className={s.stateActions}>
        {hasCourses && <Button variant="primary" icon="sparkle" onClick={onGenerate}>Generate schedules</Button>}
        <Button variant={hasCourses ? 'ghost' : 'primary'} icon={hasCourses ? undefined : 'sparkle'} onClick={onDemo}>Try the demo</Button>
      </div>
      {!hasCourses && <p className={s.stateHint}>The demo uses sample courses and won’t change your own plan.</p>}
    </div>
  )
}

export function NoSolution({ result, onRelax, daysOff = [] }) {
  const fixes = [...new Set(result.blockers.flatMap((b) => b.relax_to_fix))]
  return (
    <div className={s.state} role="alert">
      <Illustration kind="blocked" />
      <h2 className={s.stateTitle}>No schedule fits these constraints</h2>
      <ul className={s.blockers}>
        {result.blockers.map((b, i) => (
          <li key={i}><Icon name="alert" size={14} /><span>{b.message}</span></li>
        ))}
      </ul>
      {fixes.length > 0 && (
        <>
          <p className={s.stateText}>Try relaxing one constraint:</p>
          <div className={s.stateActions}>
            {fixes.map((f) => (
              <Button key={f} variant="secondary" icon="sparkle" onClick={() => onRelax(f)}>{relaxLabel(f, daysOff)}</Button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className={s.state} role="alert">
      <span className={s.errorIcon}><Icon name="alert" size={22} /></span>
      <h2 className={s.stateTitle}>Something went wrong</h2>
      <p className={s.stateText}>{message}</p>
      <p className={s.stateHint}>The free server may be waking up. This can take up to a minute.</p>
      {onRetry && <div className={s.stateActions}><Button variant="secondary" onClick={onRetry}>Try again</Button></div>}
    </div>
  )
}

export function LoadingState() {
  return (
    <div className={s.skeleton} aria-busy="true" aria-label="Generating schedules">
      <div className={s.skHeader}>
        <span className={s.sk} style={{ width: 180, height: 36 }} />
        <span className={s.sk} style={{ width: 120, height: 36 }} />
        <span className={s.sk} style={{ width: 44, height: 44, borderRadius: '50%' }} />
      </div>
      <div className={s.skPills}>
        {[140, 110, 170].map((w) => <span key={w} className={s.sk} style={{ width: w, height: 24 }} />)}
      </div>
      <div className={s.skGrid}>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={s.skCol}>
            <span className={s.sk} style={{ height: 70 + ((i * 37) % 60), marginTop: 20 + ((i * 53) % 90) }} />
            <span className={s.sk} style={{ height: 50 + ((i * 29) % 40), marginTop: 30 }} />
          </div>
        ))}
      </div>
      <span className="sr-only">Generating schedules…</span>
    </div>
  )
}
