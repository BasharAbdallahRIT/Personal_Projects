const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string'
        ? body.detail
        : (body.detail || []).map((d) => `${(d.loc || []).slice(1).join('.')}: ${d.msg}`).join('; ')
    } catch { /* keep statusText */ }
    throw new Error(detail || `Request failed (${res.status})`)
  }
  return res.json()
}

const qs = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString()

export const api = {
  terms: () => request('/terms'),
  attributes: () => request('/attributes'),
  seats: () => request('/seats'),
  commonHours: (term) => request(`/common-hours?${qs({ term })}`),
  courses: (term, q, attribute) => request(`/courses?${qs({ term, q, attribute })}`),
  sections: (term, course) => request(`/sections?${qs({ term, course })}`),
  generate: (body) => request('/generate', { method: 'POST', body: JSON.stringify(body) }),
}
