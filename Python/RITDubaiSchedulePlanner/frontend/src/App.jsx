import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_TERM, FEEDBACK_URL, enabledTermsFrom } from './config'
import { api } from './lib/api'
import { assignColors } from './lib/colors'
import { DEMO, enterDemo, exitDemo } from './lib/demo'
import { initialPlan, splitSaved } from './lib/planState'
import { EMPTY_PREFS, newId, relax, toRequest } from './lib/prefs'
import { decodePlan, encodePlan, shareUrl, tokenFromHash } from './lib/share'
import { KEYS, readJSON, writeJSON } from './lib/storage'
import { useMediaQuery, useTheme } from './hooks'
import TopBar from './components/layout/TopBar'
import CourseSearch from './components/search/CourseSearch'
import SelectedCourses from './components/courses/SelectedCourses'
import Preferences from './components/prefs/Preferences'
import ResultsPanel from './components/results/ResultsPanel'
import SavedDrawer from './components/results/SavedDrawer'
import Button from './components/ui/Button'
import Icon from './components/ui/Icon'
import Tooltip from './components/ui/Tooltip'
import { ToastProvider } from './components/ui/Toast'
import { useToast } from './components/ui/toastContext'
import s from './App.module.css'

function Planner() {
  const { theme, toggle } = useTheme()
  const toast = useToast()
  const isMobile = useMediaQuery('(max-width: 1023px)')
  const [initial] = useState(() => initialPlan(readJSON(KEYS.plan), readJSON(KEYS.legacyPlan)))
  const [savedInit] = useState(() => splitSaved(readJSON(KEYS.saved, [])))

  const [terms, setTerms] = useState([])
  const [attributes, setAttributes] = useState([])
  const [catalogData, setCatalogData] = useState({ term: null, list: [] })
  const [term, setTerm] = useState(() => {
    const token = tokenFromHash(window.location.hash)
    return (token && decodePlan(token)?.term) || initial.term
  })
  const [selected, setSelected] = useState(initial.selected)
  const [prefs, setPrefs] = useState(initial.prefs)
  const [sections, setSections] = useState({})
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [seatMeta, setSeatMeta] = useState(null)
  const [saved, setSaved] = useState(savedInit.visible)
  const [savedOpen, setSavedOpen] = useState(false)
  const [commonData, setCommonData] = useState({ term: null, windows: [] })
  const [demo, setDemo] = useState(null) // backup of the user's own plan while the demo runs
  // A shared link (#plan=...) is decoded once; it replaces the setup when the catalog arrives (Undo restores it).
  const [shared] = useState(() => {
    const token = tokenFromHash(window.location.hash)
    return token ? { token, plan: decodePlan(token) } : null
  })
  const pendingShare = useRef(shared?.plan || null)
  const latest = useRef(null)
  const shareApplier = useRef(null)
  const requested = useRef(new Set())
  const mainRef = useRef(null)

  useEffect(() => {
    api.terms().then((all) => setTerms(enabledTermsFrom(all)))
      .catch((e) => setError(`Cannot reach the planner server: ${e.message}`))
    api.attributes().then(setAttributes).catch(() => {})
    api.seats().then((r) => setSeatMeta(r.meta)).catch(() => {})
  }, [])

  useEffect(() => {
    if (!term) return
    let cancelled = false
    api.courses(term)
      .then((list) => {
        if (cancelled) return
        setCatalogData({ term, list })
        if (pendingShare.current?.term === term) shareApplier.current?.(pendingShare.current, list)
      })
      .catch(() => { if (!cancelled) setCatalogData({ term, list: [] }) })
    return () => { cancelled = true }
  }, [term])
  const catalog = useMemo(() => (catalogData.term === term ? catalogData.list : []), [catalogData, term])
  const catalogLoading = Boolean(term) && catalogData.term !== term

  // Common-hour windows detected by the API from the published sections (one source of truth).
  useEffect(() => {
    if (!term) return
    let cancelled = false
    api.commonHours(term)
      .then((r) => { if (!cancelled) setCommonData({ term, windows: r.terms?.[term] || [] }) })
      .catch(() => { if (!cancelled) setCommonData({ term, windows: [] }) })
    return () => { cancelled = true }
  }, [term])
  const commonHours = commonData.term === term ? commonData.windows : []

  // Persist the user's own plan. While the demo runs nothing is written, so a
  // reload (or Exit demo) always brings back the real plan.
  useEffect(() => { if (!demo) writeJSON(KEYS.plan, { term, selected, prefs }) }, [term, selected, prefs, demo])
  // Saved schedules from disabled terms stay in storage but are not shown.
  useEffect(() => { writeJSON(KEYS.saved, [...saved, ...savedInit.hidden]) }, [saved, savedInit])

  // Sections per selected course (refetched when seat counts update).
  useEffect(() => {
    if (!term) return
    for (const c of selected) {
      const key = `${term}|${c.course_key}|${seatMeta?.as_of || ''}`
      if (requested.current.has(key)) continue
      requested.current.add(key)
      api.sections(term, c.course_key)
        .then((r) => setSections((x) => ({ ...x, [key]: r })))
        .catch(() => setSections((x) => ({ ...x, [key]: [] })))
    }
  }, [term, selected, seatMeta])

  // Live seat counts arrive in the background (RIT's API is rate limited): poll while queued.
  useEffect(() => {
    if (!seatMeta?.pending) return
    const t = setTimeout(() => { api.seats().then((r) => setSeatMeta(r.meta)).catch(() => {}) }, 8000)
    return () => clearTimeout(t)
  }, [seatMeta])

  const sectionsByCourse = useMemo(() => Object.fromEntries(
    selected.map((c) => [c.course_key, sections[`${term}|${c.course_key}|${seatMeta?.as_of || ''}`]]),
  ), [selected, sections, term, seatMeta])

  const colors = useMemo(() => {
    const keys = selected.map((c) => c.course_key)
    for (const sch of result?.schedules || []) for (const c of sch.courses) if (!keys.includes(c.course_key)) keys.push(c.course_key)
    return assignColors(keys)
  }, [selected, result])

  useEffect(() => { latest.current = { term, selected, prefs } })
  useEffect(() => {
    if (!shared) return
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (!shared.plan) toast('That shared link is invalid or for a term that is no longer offered.', 'error')
  }, [shared, toast])

  function applyShare(plan, list) {
    pendingShare.current = null
    const before = latest.current
    const courses = plan.courses.map((k) => list.find((c) => c.course_key === k)).filter(Boolean)
    setSelected(courses)
    setPrefs(plan.prefs)
    setResult(null)
    const missing = plan.courses.length - courses.length
    toast(`Loaded a shared setup${missing ? ` (${missing} course${missing > 1 ? 's' : ''} not offered)` : ''}. It replaced your saved selections.`, 'info', {
      action: { label: 'Undo', onClick: () => { setTerm(before.term); setSelected(before.selected); setPrefs(before.prefs); setResult(null) } },
    })
  }

  useEffect(() => { shareApplier.current = applyShare })

  const run = useCallback(async (nextPrefs = prefs, nextSelected = selected, nextTerm = term) => {
    if (!nextSelected.length) return
    setLoading(true)
    setError('')
    if (isMobile) requestAnimationFrame(() => mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    try {
      const body = toRequest(nextTerm, nextSelected, nextPrefs)
      const res = await api.generate(body)
      if (res.seats) setSeatMeta(res.seats)
      setResult({ ...res, id: newId(), requestKey: JSON.stringify(body) })
    } catch (e) {
      setError(e.message)
      if (result) toast(e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [prefs, selected, term, isMobile, result, toast])

  const changeTerm = (t) => {
    if (t === term) return
    setTerm(t)
    setSelected([])
    setPrefs(EMPTY_PREFS)
    setResult(null)
  }

  const addCourse = useCallback((c) => setSelected((x) => (x.some((y) => y.course_key === c.course_key) ? x : [...x, c])), [])

  const removeCourse = useCallback((key) => {
    const lockedHere = new Set((sectionsByCourse[key] || []).map((x) => x.class_no))
    setSelected((x) => x.filter((c) => c.course_key !== key))
    setPrefs((p) => ({ ...p, locked: p.locked.filter((n) => !lockedHere.has(n)) }))
  }, [sectionsByCourse])

  const onRelax = (name) => {
    const next = relax(prefs, name)
    setPrefs(next)
    run(next)
  }

  const loadDemo = async () => {
    try {
      const all = DEMO.term === term && catalog.length ? catalog : await api.courses(DEMO.term)
      const chosen = DEMO.courses.map((k) => all.find((c) => c.course_key === k)).filter(Boolean)
      const { backup, next } = enterDemo({ term, selected, prefs, result }, chosen)
      setDemo((d) => d || backup) // starting the demo again keeps the original backup
      setTerm(next.term)
      setSelected(next.selected)
      setPrefs(next.prefs)
      run(next.prefs, next.selected, next.term)
    } catch (e) {
      setError(e.message)
    }
  }

  const leaveDemo = () => {
    const back = exitDemo(demo)
    setDemo(null)
    setTerm(back.term)
    setSelected(back.selected)
    setPrefs(back.prefs)
    setResult(back.result)
    setError('')
    toast('Demo closed. Your plan is back.')
  }

  const keepDemo = () => { setDemo(null); toast('The demo is now your plan.') }

  const reset = () => { setSelected([]); setPrefs(EMPTY_PREFS); setResult(null); setError('') }

  const share = async () => {
    const url = shareUrl(window.location.origin, encodePlan(term, selected.map((c) => c.course_key), prefs))
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied. Anyone with it gets these courses and preferences.')
    } catch {
      window.prompt('Copy this link', url)
    }
  }

  const saveSchedule = (schedule) => {
    const resultTerm = result?.term || term
    setSaved((x) => [{ id: newId(), key: `${resultTerm}|${schedule.class_nos.join(',')}`, term: resultTerm, savedAt: Date.now(), schedule }, ...x].slice(0, 30))
  }

  const openSaved = (entry) => {
    setResult({ schedules: [entry.schedule], blockers: [], term: entry.term, courses: entry.schedule.courses.map((c) => c.course_key), stats: {}, id: newId() })
    toast('Saved schedule opened')
  }

  const canGenerate = selected.length > 0 && !loading

  // Results are out of date when the plan changed after they were generated.
  const stale = useMemo(() => {
    if (!result?.requestKey || !term) return null
    const now = toRequest(term, selected, prefs)
    if (JSON.stringify(now) === result.requestKey) return null
    const flipped = { ...now, constraints: { ...now.constraints, exclude_common_hour: !now.constraints.exclude_common_hour } }
    return JSON.stringify(flipped) === result.requestKey ? 'common_hour' : 'plan'
  }, [result, term, selected, prefs])

  return (
    <div className={s.app}>
      <a href="#results" className={s.skip}>Skip to results</a>
      <TopBar terms={terms} term={term || DEFAULT_TERM} onTermChange={changeTerm} theme={theme} onToggleTheme={toggle}
        savedCount={saved.length} onOpenSaved={() => setSavedOpen(true)} onShare={selected.length ? share : null} />

      {demo && (
        <div className={s.demoBar} role="region" aria-label="Demo mode">
          <Icon name="sparkle" size={15} />
          <p className={s.demoText}><strong>Demo mode.</strong> <span className={s.demoMore}>Sample courses only. Your own plan is kept and comes back when you exit.</span></p>
          <Button size="sm" variant="ghost" onClick={keepDemo}>Keep as my plan</Button>
          <Button size="sm" variant="primary" icon="x" onClick={leaveDemo}>Exit demo</Button>
        </div>
      )}

      <div className={s.shell}>
        <aside className={s.sidebar} aria-label="Plan your schedule">
          <div className={s.sidebarScroll}>
            <CourseSearch catalog={catalog} catalogLoading={catalogLoading} attributes={attributes} selected={selected} onAdd={addCourse} />
            <SelectedCourses selected={selected} colors={colors} sections={sectionsByCourse} prefs={prefs} setPrefs={setPrefs} onRemove={removeCourse} />
            <Preferences prefs={prefs} setPrefs={setPrefs} seatsConnected={Boolean(seatMeta?.connected)} commonHours={commonHours} />
          </div>
          <div className={s.actionBar}>
            <Tooltip content={selected.length ? null : 'Add at least one course first'}>
              <Button variant="primary" size="lg" icon="sparkle" className={s.generate} loading={loading}
                aria-disabled={!canGenerate} onClick={() => canGenerate && run()}>
                {loading ? 'Generating…' : 'Generate schedules'}
              </Button>
            </Tooltip>
            {!demo && (
              <Button variant="ghost" size="lg" className={s.demoBtn} onClick={loadDemo} disabled={loading} aria-label="Try demo">
                <span className={s.demoLong}>Try demo</span><span className={s.demoShort}>Demo</span>
              </Button>
            )}
            {(selected.length > 0 || result) && !demo && (
              <Tooltip content="Clear courses and preferences">
                <Button variant="ghost" size="lg" iconOnly icon="trash" aria-label="Reset plan" onClick={reset} className={s.reset} />
              </Tooltip>
            )}
          </div>
        </aside>

        <main id="results" ref={mainRef} className={s.main} tabIndex={-1}>
          <ResultsPanel
            key={result?.id || 'none'}
            result={result}
            term={result?.term || term}
            selected={selected}
            colors={colors}
            daysOff={prefs.daysOff}
            commonHours={result?.common_hours || commonHours}
            stale={stale}
            loading={loading}
            error={error}
            seatMeta={seatMeta}
            hasCourses={selected.length > 0}
            saved={saved}
            onRelax={onRelax}
            onRetry={() => run()}
            onDemo={loadDemo}
            onGenerate={() => run()}
            onRefreshSeats={() => run()}
            onSave={saveSchedule}
          />
          <footer className={s.footer}>
            <p>Unofficial student project. Enrollment happens in SIS.</p>
            <p className={s.footNote}>
              Built from the published RIT Dubai {term || DEFAULT_TERM} class schedule. Times, seats and reservations can change.
              {' '}<a href={FEEDBACK_URL} target="_blank" rel="noreferrer">Report an issue or send feedback</a>
            </p>
          </footer>
        </main>
      </div>

      <SavedDrawer open={savedOpen} onClose={() => setSavedOpen(false)} saved={saved}
        onOpen={openSaved} onDelete={(id) => { setSaved((x) => x.filter((y) => y.id !== id)); toast('Saved schedule deleted') }} />
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <Planner />
    </ToastProvider>
  )
}
