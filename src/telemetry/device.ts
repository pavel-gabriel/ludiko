/**
 * The anonymous device id: a random uuid kept in localStorage, replaced by a new one every 30 days, so it can
 * never follow a device for long. Not derived from anything about the device (no fingerprinting).
 */
import { TIMING } from './types.ts'
import { DEVICE_KEY } from './consent.ts'

export { DEVICE_KEY }

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** A random uuid (v4 format). `crypto.randomUUID` where it exists, else getRandomValues (Math.random only in a browser with no crypto at all). */
export function randomUuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto
  if (c?.randomUUID) return c.randomUUID()
  const b = new Uint8Array(16)
  if (c?.getRandomValues) c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * The device id for `now`: the stored one while it is younger than 30 days, otherwise a fresh one (stored with
 * its creation time). Storage that fails still returns a usable id (per page load).
 */
export function getDeviceId(store: KeyValueStore | null, now: number, uuid: () => string = randomUuid): string {
  try {
    const raw = store?.getItem(DEVICE_KEY)
    if (raw) {
      const rec = JSON.parse(raw) as { id?: unknown; at?: unknown }
      if (typeof rec.id === 'string' && UUID.test(rec.id) && typeof rec.at === 'number'
        && now >= rec.at && now - rec.at < TIMING.deviceRotateMs) {
        return rec.id
      }
    }
  } catch { /* unreadable: replace it */ }
  const id = uuid()
  try { store?.setItem(DEVICE_KEY, JSON.stringify({ id, at: now })) } catch { /* private mode */ }
  return id
}

/** Forget the device id (opt-out) */
export function clearDeviceId(store: KeyValueStore | null): void {
  try { store?.removeItem(DEVICE_KEY) } catch { /* ignore */ }
}
