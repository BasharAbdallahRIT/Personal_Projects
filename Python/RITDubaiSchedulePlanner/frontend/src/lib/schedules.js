/** Client-side ordering of the ranked schedules returned by /generate. */
export const SORTS = [
  { value: 'score', label: 'Best score' },
  { value: 'days', label: 'Fewest days' },
  { value: 'gaps', label: 'Fewest gaps' },
  { value: 'start', label: 'Latest start' },
]

export function sortSchedules(list, mode) {
  const out = [...list]
  const byScore = (a, b) => b.score - a.score || a.rank - b.rank
  if (mode === 'days') out.sort((a, b) => a.campus_days.length - b.campus_days.length || byScore(a, b))
  else if (mode === 'gaps') out.sort((a, b) => a.total_gap_minutes - b.total_gap_minutes || byScore(a, b))
  else if (mode === 'start') out.sort((a, b) => (b.earliest || '').localeCompare(a.earliest || '') || byScore(a, b))
  else out.sort(byScore)
  return out
}
