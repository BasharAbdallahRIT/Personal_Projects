/**
 * Small fuzzy matcher for the course palette. Scores a course against a query
 * by subject, number, title and instructor, and returns highlight ranges.
 */

const norm = (s) => (s || '').toLowerCase()
const compact = (s) => norm(s).replace(/[\s-]+/g, '')

function subsequence(needle, hay) {
  let i = 0
  for (let j = 0; j < hay.length && i < needle.length; j++) if (hay[j] === needle[i]) i++
  return i === needle.length
}

function rangesFor(text, token) {
  const out = []
  const t = norm(text)
  let from = 0
  while (token && (from = t.indexOf(token, from)) !== -1) {
    out.push([from, from + token.length])
    from += token.length
  }
  return out
}

export function matchCourse(course, query) {
  const q = norm(query).trim()
  if (!q) return { score: 1, titleRanges: [], keyRanges: [] }
  const key = course.course_key
  const qCompact = compact(q)
  const keyCompact = compact(key)
  let score = 0
  const titleRanges = []
  const keyRanges = []

  if (keyCompact === qCompact) score += 120
  else if (keyCompact.startsWith(qCompact)) score += 90
  else if (keyCompact.includes(qCompact)) score += 60

  for (const token of q.split(/\s+/)) {
    let hit = false
    const kr = rangesFor(key, token)
    if (kr.length) { keyRanges.push(...kr); score += 25; hit = true }
    const tr = rangesFor(course.title, token)
    if (tr.length) {
      titleRanges.push(...tr)
      const wordStart = tr.some(([s]) => s === 0 || /\s|\(|\//.test(course.title[s - 1]))
      score += wordStart ? 30 : 15
      hit = true
    }
    if (course.instructors?.some((i) => norm(i).includes(token))) { score += 12; hit = true }
    if (norm(course.department).includes(token)) { score += 6; hit = true }
    if (!hit && token.length > 2 && subsequence(token, compact(course.title))) { score += 5; hit = true }
    if (!hit) return null
  }
  return score > 0 ? { score, titleRanges: merge(titleRanges), keyRanges: merge(keyRanges) } : null
}

function merge(ranges) {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0])
  const out = []
  for (const r of sorted) {
    const last = out[out.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else out.push([...r])
  }
  return out
}

export function searchCourses(courses, query, attributes = []) {
  const wanted = attributes.map((a) => a.toLowerCase())
  const out = []
  for (const c of courses) {
    if (wanted.length) {
      const codes = c.attribute_codes.map((x) => x.toLowerCase())
      if (!wanted.some((w) => codes.includes(w))) continue
    }
    const m = matchCourse(c, query)
    if (m) out.push({ course: c, ...m })
  }
  out.sort((a, b) => b.score - a.score || a.course.course_key.localeCompare(b.course.course_key))
  return out
}
