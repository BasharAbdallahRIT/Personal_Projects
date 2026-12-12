import { DAY_LABEL } from '../../lib/format'
import Button from '../ui/Button'
import Dialog from '../ui/Dialog'
import Icon from '../ui/Icon'
import s from './Results.module.css'

export default function SavedDrawer({ open, onClose, saved, onOpen, onDelete }) {
  return (
    <Dialog open={open} onClose={onClose} variant="sheet" title="Saved schedules"
      description="Stored in this browser only. Open one to view it again.">
      {saved.length === 0 ? (
        <div className={s.savedEmpty}>
          <Icon name="bookmark" size={20} />
          <p>Nothing saved yet. Press <strong>Save</strong> under a schedule to keep it here.</p>
        </div>
      ) : (
        <ul className={s.savedList}>
          {saved.map((x) => (
            <li key={x.id} className={s.savedItem}>
              <button type="button" className={s.savedOpen} onClick={() => { onOpen(x); onClose() }}>
                <span className={s.savedTitle}>{x.term} · {x.schedule.courses.map((c) => c.course_key).join(', ')}</span>
                <span className={s.savedMeta}>
                  Score {Math.round(x.schedule.score)} · {x.schedule.campus_days.map((d) => DAY_LABEL[d]).join(' ') || 'Online only'} · saved {new Date(x.savedAt).toLocaleDateString()}
                </span>
              </button>
              <Button variant="danger" size="sm" iconOnly icon="trash" aria-label={`Delete saved schedule from ${new Date(x.savedAt).toLocaleString()}`} onClick={() => onDelete(x.id)} />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
