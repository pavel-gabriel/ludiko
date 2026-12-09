/**
 * The local buffer of documents not sent yet (memory + localStorage). Capped: at most 200 list items and 100 KB,
 * nothing older than 30 days; the oldest documents are dropped first. Opt-out clears it.
 */
import { BUFFER_CAPS } from './types.ts'
import type { WireDoc } from './types.ts'
import { itemCount } from './encode.ts'
import type { KeyValueStore } from './device.ts'
import { BUFFER_KEY } from './consent.ts'

export { BUFFER_KEY }

/** Drop stale documents, then the oldest ones until both caps hold. Pure. */
export function capBuffer(docs: WireDoc[], now: number): WireDoc[] {
  let out = docs.filter((d) => now - d.t1 <= BUFFER_CAPS.maxAgeMs)
  const items = () => out.reduce((n, d) => n + itemCount(d), 0)
  const bytes = () => JSON.stringify(out).length
  while (out.length > 1 && (items() > BUFFER_CAPS.maxItems || bytes() > BUFFER_CAPS.maxBytes)) out = out.slice(1)
  // a single document over the caps cannot happen with the encode limits; drop it rather than keep junk
  if (out.length === 1 && bytes() > BUFFER_CAPS.maxBytes) out = []
  return out
}

export function loadBuffer(store: KeyValueStore | null): WireDoc[] {
  try {
    const raw = store?.getItem(BUFFER_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((d): d is WireDoc => !!d && typeof d === 'object' && typeof (d as WireDoc).s === 'string'
      && typeof (d as WireDoc).n === 'number' && typeof (d as WireDoc).pv === 'string')
  } catch {
    return []
  }
}

export function saveBuffer(store: KeyValueStore | null, docs: WireDoc[]): void {
  try {
    if (docs.length === 0) store?.removeItem(BUFFER_KEY)
    else store?.setItem(BUFFER_KEY, JSON.stringify(docs))
  } catch { /* storage full or unavailable: the memory copy still works */ }
}

export function clearBuffer(store: KeyValueStore | null): void {
  try { store?.removeItem(BUFFER_KEY) } catch { /* ignore */ }
}
