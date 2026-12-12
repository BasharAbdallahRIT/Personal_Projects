import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { KEYS, readJSON, writeJSON } from '../lib/storage'

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

/** Light/dark theme: follows the system until the user picks one, then persists it. */
export function useTheme() {
  const [choice, setChoice] = useState(() => readJSON(KEYS.theme, null))
  const [system, setSystem] = useState(() => (systemDark() ? 'dark' : 'light'))
  const theme = choice || system

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const toggle = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark'
    writeJSON(KEYS.theme, next)
    setChoice(next)
  }, [theme])

  return { theme, toggle }
}

export function useDebouncedValue(value, delay = 120) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

/** Current time, refreshed every minute (for the calendar's "now" line). */
export function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(t)
  }, [intervalMs])
  return now
}
