import { useMediaQuery } from '../../hooks'
import Button from '../ui/Button'
import Popover from '../ui/Popover'
import SegmentedControl from '../ui/SegmentedControl'
import Tooltip from '../ui/Tooltip'
import { Kbd } from '../ui/Controls'
import s from './TopBar.module.css'

function HowItWorks() {
  return (
    <div className={s.how}>
      <h2 className={s.howTitle}>How it works</h2>
      <ol className={s.steps}>
        <li><strong>Add courses</strong> for the term. Search by code, name or instructor, and filter by attributes like GE or WI.</li>
        <li><strong>Set preferences:</strong> days off, a time window, a gap limit, blocked times, and per-course instructor or section choices.</li>
        <li><strong>Generate.</strong> Every combination is checked for clashes and ranked by campus days, gaps and your choices.</li>
        <li><strong>Enroll in SIS</strong> using the class numbers. This planner never connects to SIS.</li>
      </ol>
      <p className={s.howNote}>Browse schedules with <Kbd>←</Kbd> <Kbd>→</Kbd>. Seat counts and reservations change, so always confirm in SIS.</p>
    </div>
  )
}

const SHORT = { Fall: 'Fall', Spring: 'Spr', Summer: 'Sum' }
const shortTerm = (t) => t.replace(/(\w+) 20(\d\d)/, (_, season, yy) => `${SHORT[season] || season} '${yy}`)

export default function TopBar({ terms, term, onTermChange, theme, onToggleTheme, savedCount, onOpenSaved, onShare }) {
  const narrow = useMediaQuery('(max-width: 420px)')
  return (
    <header className={s.bar}>
      <div className={s.brand}>
        <span className={s.mark} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4" />
          </svg>
        </span>
        <span className={s.name}>Dubai Planner</span>
      </div>

      {terms.length <= 1 ? (
        <span className={s.termTag}>{term}</span>
      ) : (
        <SegmentedControl
          className={s.terms}
          label="Term"
          value={term}
          onChange={onTermChange}
          options={terms.map((t) => ({ value: t.term, label: narrow ? shortTerm(t.term) : t.term, ariaLabel: t.term }))}
        />
      )}

      <div className={s.actions}>
        {onShare && (
          <Tooltip content="Copy a link to this setup">
            <Button variant="ghost" icon="link" onClick={onShare} aria-label="Share setup link">
              <span className={s.savedLabel}>Share</span>
            </Button>
          </Tooltip>
        )}
        <Tooltip content="Saved schedules">
          <Button variant="ghost" icon="bookmark" onClick={onOpenSaved} aria-label={`Saved schedules (${savedCount})`}>
            <span className={s.savedLabel}>Saved</span>
            {savedCount > 0 && <span className={s.count}>{savedCount}</span>}
          </Button>
        </Tooltip>
        <Popover label="How it works" trigger={(p) => (
          <Button {...p} variant="ghost" iconOnly icon="help" aria-label="How it works" />
        )}>
          <HowItWorks />
        </Popover>
        <Tooltip content={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          <Button variant="ghost" iconOnly icon={theme === 'dark' ? 'sun' : 'moon'} onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} />
        </Tooltip>
      </div>
    </header>
  )
}
