export const PALETTE_SIZE = 8

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Deterministic color slot per course: each course prefers the slot its
 * code hashes to; collisions take the next free slot, in selection order.
 * The same selection always yields the same colors, everywhere in the UI.
 */
export function assignColors(courseKeys) {
  const used = new Set()
  const out = {}
  for (const key of courseKeys) {
    let slot = hash(key) % PALETTE_SIZE
    for (let i = 0; i < PALETTE_SIZE && used.has(slot); i++) slot = (slot + 1) % PALETTE_SIZE
    used.add(slot)
    out[key] = slot
  }
  return out
}

export const colorClass = (slot) => `cc-${slot ?? 0}`
