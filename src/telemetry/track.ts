/**
 * The ONLY telemetry file the app imports (tiny, in the main bundle): `track('game_end', {...})`, `trackPage(path)`,
 * `setTelemetryEnabled(on)`. The real client (src/telemetry/client.ts, ~5 KB) is loaded a couple of seconds
 * after the first paint, and never when telemetry is off or Firebase is not configured. Calls made before it
 * has loaded are queued (at most 100) and replayed. Everything here swallows its errors.
 */
import { useSettingsStore } from '@/store/settingsStore'
import { BUFFER_KEY, DEVICE_KEY, telemetryEnabled } from './consent'
import type { TrackMap, TrackName } from './types'

type ClientModule = typeof import('./client')

const env = import.meta.env
const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID)

let mod: ClientModule | null = null
let queue: Array<(m: ClientModule) => void> = []
let timer: ReturnType<typeof setTimeout> | null = null
/** the page on screen, remembered even while telemetry is off (switching it on starts a session right there) */
let lastPath = '/'

/** Is telemetry on right now (a choice in Settings, else the default: on unless the browser says "do not track") */
export function telemetryOn(): boolean {
  return configured && telemetryEnabled(useSettingsStore.getState().telemetry)
}

function load(): void {
  timer = null
  import('./client').then((m) => {
    mod = m
    const q = queue
    queue = []
    for (const fn of q) { try { fn(m) } catch { /* never break the app */ } }
  }).catch(() => { queue = [] })
}

function run(fn: (m: ClientModule) => void, now = false): void {
  if (mod) { try { fn(mod) } catch { /* ignore */ } return }
  queue.push(fn)
  if (queue.length > 100) queue.shift()
  if (now) { if (timer) clearTimeout(timer); load() } else if (!timer) timer = setTimeout(load, 2500)
}

/** Record one event (see TrackMap in types.ts). No-op while telemetry is off. */
export function track<K extends TrackName>(name: K, data: TrackMap[K]): void {
  if (!telemetryOn()) return
  run((m) => m.track(name, data))
}

/** A page was shown. Call on every route change with the real pathname; the pattern is computed inside. */
export function trackPage(pathname: string): void {
  lastPath = pathname
  if (!telemetryOn()) return
  run((m) => m.page(pathname))
}

/** Settings switch: store the choice; off = forget the buffer and the device id right now */
export function setTelemetryEnabled(on: boolean): void {
  useSettingsStore.getState().setTelemetry(on)
  if (!on) {
    queue = []
    try { localStorage.removeItem(BUFFER_KEY); localStorage.removeItem(DEVICE_KEY) } catch { /* storage off */ }
    if (mod) mod.optOut()
  } else if (configured) {
    run((m) => m.page(lastPath), true)
  }
}
