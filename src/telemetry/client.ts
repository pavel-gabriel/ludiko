/**
 * Wires the telemetry core to the real app: localStorage, fetch, the document's visibility/pagehide events, the
 * stores that know the grade and the signed-in accounts. Loaded lazily by track.ts (never part of the first paint).
 */
import i18n from '@/i18n/config'
import { readFamilyState } from '@/family/familyState'
import { useAuthStore } from '@/store/authStore'
import { useProfileStore } from '@/store/profileStore'
import { useSettingsStore } from '@/store/settingsStore'
import { telemetryEnabled } from './consent'
import { createClient, type AppContext, type Client } from './core'
import { readEnv } from './env'
import { token } from './encode'
import { routePattern } from './route'
import { TIMING } from './types'
import type { TrackMap, TrackName } from './types'

function storage() {
  try { return window.localStorage } catch { return null }
}

function context(): AppContext {
  const grade = useProfileStore.getState().activeProfile?.grade
  const auth = useAuthStore.getState()
  let parent = false
  try { parent = readFamilyState() !== null } catch { /* storage off */ }
  return {
    grade: typeof grade === 'number' ? grade : -1,
    parent,
    teacher: auth.teacherProfile !== null || auth.uid !== null,
    lang: (i18n.language ?? 'ro').toLowerCase().startsWith('en') ? 'en' : 'ro',
  }
}

const env = import.meta.env
const config = env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID
  ? { apiKey: String(env.VITE_FIREBASE_API_KEY), projectId: String(env.VITE_FIREBASE_PROJECT_ID) }
  : null

const client: Client = createClient({
  now: () => Date.now(),
  storage: storage(),
  fetch: (...args) => fetch(...args),
  config,
  enabled: () => telemetryEnabled(useSettingsStore.getState().telemetry),
  context,
  env: readEnv,
  build: typeof __APP_BUILD__ === 'string' ? __APP_BUILD__ : '',
  base: import.meta.env.BASE_URL,
  visible: () => document.visibilityState !== 'hidden',
})

let started = false
let lastTouch = 0

function errorName(value: Error): string {
  return token(value.name || 'Error', 32)
}

/** Install the listeners once (they stay cheap: everything inside the client returns early while telemetry is off) */
export function start(): void {
  if (started) return
  started = true
  const doc = document
  doc.addEventListener('visibilitychange', () => client.visibility(doc.visibilityState !== 'hidden'))
  window.addEventListener('pagehide', () => client.visibility(false))
  window.addEventListener('online', () => { client.online(); void client.flush('manual') })
  const touch = () => {
    const now = Date.now()
    if (now - lastTouch < 5000) return
    lastTouch = now
    client.activity()
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) {
    window.addEventListener(ev, touch, { passive: true, capture: true })
  }
  window.addEventListener('error', (e) => trackError(e.error))
  window.addEventListener('unhandledrejection', (e) => trackError(e.reason))
  setInterval(() => { if (doc.visibilityState !== 'hidden') void client.flush('tick') }, TIMING.flushEveryMs)
  // leftover buffer from an earlier visit
  setTimeout(() => { void client.flush('start') }, 3000)
}

/** Pattern of the page on screen (for error events; never a raw path); null on pages that are not tracked */
let route: string | null = '/'
function currentRoute(): string | null {
  return route
}

function trackErrorName(name: string): void {
  const r = currentRoute()
  if (r !== null) client.track('err', { name: token(name, 32) || 'Error', route: r })
}

/** Only the NAME of an Error object is kept: a thrown string or a message could hold free text */
function trackError(value: unknown): void {
  trackErrorName(value instanceof Error ? errorName(value) : 'Error')
}

export function page(pathname: string): void {
  start()
  route = routePattern(pathname, import.meta.env.BASE_URL)
  client.page(pathname)
}

export function track<K extends TrackName>(name: K, data: TrackMap[K]): void {
  if (name === 'err') { trackErrorName(String((data as TrackMap['err'] | undefined)?.name ?? 'Error')); return }
  client.track(name, data)
}

export function optOut(): void {
  client.optOut()
}

export default client
