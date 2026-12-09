/**
 * The telemetry client core: sessions + buffer + transport, with every outside thing injected (clock, storage,
 * fetch, document events, context) so the whole behaviour is unit-tested without a browser.
 * The wiring to the real app is in client.ts; the tiny entry point the app calls is track.ts.
 */
import { LIMITS, TELEMETRY_VERSION } from './types.ts'
import type { EventKind, EventRec, GameRec, SessionHeader, TrackMap, TrackName, UiLang, WireDoc } from './types.ts'
import { docId, packChunks } from './encode.ts'
import { capBuffer, clearBuffer, loadBuffer, saveBuffer } from './buffer.ts'
import { clearDeviceId, getDeviceId, randomUuid } from './device.ts'
import type { KeyValueStore } from './device.ts'
import type { EnvFacts } from './env.ts'
import { routePattern } from './route.ts'
import { addEvent, addGame, cut, expired, hasContent, newSession, setRoute, setVisible, touch } from './session.ts'
import type { SessionState } from './session.ts'
import { backoffMs, sendAll } from './transport.ts'
import type { FirestoreConfig } from './transport.ts'

/** What the app knows about the person at the moment (never a name or an id) */
export interface AppContext {
  grade: number
  parent: boolean
  teacher: boolean
  lang: UiLang
}

export interface Deps {
  now: () => number
  storage: KeyValueStore | null
  fetch: typeof fetch
  /** Firestore project + key; null = telemetry cannot send (nothing is collected then) */
  config: FirestoreConfig | null
  /** the stored choice: true / false / undefined (never chosen) */
  enabled: () => boolean
  context: () => AppContext
  env: () => EnvFacts
  build: string
  base?: string
  uuid?: () => string
  /** is the page visible right now */
  visible: () => boolean
}

export interface Client {
  /** a page was shown (real pathname; the pattern is computed here) */
  page(pathname: string): void
  track<K extends TrackName>(name: K, data: TrackMap[K]): void
  /** "hidden" / "pagehide" flush with keepalive and end nothing; "tick" is the 60 s timer */
  flush(reason: 'tick' | 'hide' | 'start' | 'manual'): Promise<void>
  /** the tab became visible / hidden */
  visibility(visible: boolean): void
  /** any interaction (throttled by the caller) */
  activity(): void
  /** the person turned the switch off: forget everything now */
  optOut(): void
  /** the browser came back online: try again soon */
  online(): void
  /** for tests and the Settings page */
  state(): { session: SessionState | null; buffer: WireDoc[]; failures: number; inFlight: boolean }
}

/** Free text never gets in: only these shapes of data become event fields */
function tok(v: unknown): string {
  return v === undefined || v === null ? '' : String(v)
}

export function eventFor(name: Exclude<TrackName, 'game_end'>, data: TrackMap[Exclude<TrackName, 'game_end'>]): Omit<EventRec, 'at'> {
  const d = data as unknown as Record<string, unknown>
  const kind = name as EventKind
  switch (name) {
    case 'eval_start': return { kind, a: tok(d.subject), b: tok(d.grade), c: '' }
    case 'eval_done': return { kind, a: tok(d.subject), b: tok(d.grade), c: tok(d.verdict) }
    case 'daily_bit': return { kind, a: tok(d.subject), b: tok(d.kind), c: '' }
    case 'island': return { kind, a: tok(d.subject), b: '', c: '' }
    case 'practice': return { kind, a: tok(d.subject), b: tok(Math.round(Number(d.pct))), c: '' }
    case 'exam': return { kind, a: tok(d.exam), b: tok(d.band), c: '' }
    case 'plan_new':
    case 'plan_done': return { kind, a: tok(d.subject), b: '', c: '' }
    case 'err': return { kind, a: tok(d.name), b: tok(d.route), c: '' }
    default: return { kind, a: '', b: '', c: '' }
  }
}

export function createClient(deps: Deps): Client {
  const uuid = deps.uuid ?? randomUuid
  let session: SessionState | null = null
  let env: EnvFacts | null = null
  let buffer: WireDoc[] = []
  let loaded = false
  let currentRoute: string | null = null
  let inFlight = false
  let failures = 0
  let nextTryAt = 0
  let pending: Promise<void> = Promise.resolve()

  const on = () => deps.config !== null && deps.enabled()

  function ensureLoaded(): void {
    if (loaded) return
    loaded = true
    buffer = capBuffer(loadBuffer(deps.storage), deps.now())
  }

  function persist(): void {
    buffer = capBuffer(buffer, deps.now())
    saveBuffer(deps.storage, buffer)
  }

  function header(s: SessionState, t1: number, n: number): SessionHeader {
    const ctx = deps.context()
    const e = env ?? (env = deps.env())
    return {
      v: TELEMETRY_VERSION,
      d: getDeviceId(deps.storage, s.startedAt, uuid),
      s: s.id,
      n,
      t0: s.startedAt,
      t1,
      b: deps.build.slice(0, 24),
      l: ctx.lang,
      dc: e.dc, os: e.os, br: e.br, pwa: e.pwa, cc: e.cc,
      g: Number.isInteger(ctx.grade) && ctx.grade >= 0 && ctx.grade <= 8 ? ctx.grade : -1,
      pa: ctx.parent,
      ta: ctx.teacher,
    }
  }

  /** Move what happened since the last cut into the buffer as documents */
  function drain(now: number): void {
    if (!session) return
    const c = cut(session, now)
    if (!hasContent(c) || session.nextChunk > LIMITS.maxChunk) return
    const docs = packChunks(header(session, c.t1, session.nextChunk), c.pv, c.gm, c.ev)
    const room = LIMITS.maxChunk + 1 - session.nextChunk
    const kept = docs.slice(0, Math.max(0, room))
    session.nextChunk += kept.length
    buffer = [...buffer, ...kept]
    persist()
  }

  function endSession(now: number): void {
    if (!session) return
    drain(now)
    session = null
  }

  /** A stale session ended when the person went away, not now */
  function endIfStale(now: number): boolean {
    if (!session || !expired(session, now)) return false
    endSession(Math.max(session.startedAt, session.visible ? session.lastActivity : (session.hiddenAt ?? session.lastActivity)))
    return true
  }

  /** The session for `now`: a new one when the old one is hidden / idle for 30 minutes */
  function current(now: number): SessionState | null {
    if (!on()) return null
    ensureLoaded()
    if (endIfStale(now)) void send(false)
    if (!session) {
      session = newSession(uuid(), now, deps.visible())
      env = null
      if (currentRoute !== null) setRoute(session, currentRoute, now)
    }
    return session
  }

  function send(keepalive: boolean): Promise<void> {
    if (!on() || inFlight || buffer.length === 0 || !deps.config) return pending
    const now = deps.now()
    if (!keepalive && now < nextTryAt) return pending
    inFlight = true
    const cfg = deps.config
    const batch = [...buffer]
    pending = sendAll(deps.fetch, cfg, batch, keepalive)
      .then((round) => {
        const remaining = new Set(round.left.map(docId))
        const sentOrDropped = new Set(batch.filter((d) => !remaining.has(docId(d))).map(docId))
        buffer = buffer.filter((d) => !sentOrDropped.has(docId(d)))
        failures = round.failed ? failures + 1 : 0
        nextTryAt = deps.now() + backoffMs(failures)
        if (on()) persist()
      })
      .catch(() => { failures += 1; nextTryAt = deps.now() + backoffMs(failures) })
      .finally(() => { inFlight = false })
    return pending
  }

  return {
    page(pathname) {
      const now = deps.now()
      currentRoute = routePattern(pathname, deps.base ?? '/')
      const s = current(now)
      if (s) setRoute(s, currentRoute, now)
    },

    track(name, data) {
      const now = deps.now()
      const s = current(now)
      if (!s) return
      if (name === 'game_end') {
        const g = data as TrackMap['game_end']
        const rec: Omit<GameRec, 'at'> = {
          type: g.type, variant: g.variant, theme: g.theme, ctx: g.ctx, pace: g.pace, players: g.players,
          answered: g.answered, pct: g.pct, sec: g.sec, ok: g.ok, skills: g.skills,
        }
        addGame(s, rec, now)
      } else {
        addEvent(s, eventFor(name as Exclude<TrackName, 'game_end'>, data as TrackMap[Exclude<TrackName, 'game_end'>]), now)
      }
    },

    async flush(reason) {
      if (!on()) return
      const now = deps.now()
      ensureLoaded()
      if (!endIfStale(now)) drain(now)
      await send(reason === 'hide')
    },

    visibility(visible) {
      if (!on()) return
      const now = deps.now()
      if (visible) {
        const s = current(now) // starts a new session if the old one is stale
        if (s) setVisible(s, true, now)
      } else if (session) {
        setVisible(session, false, now)
        drain(now)
        void send(true)
      }
    },

    activity() {
      if (!on()) return
      const now = deps.now()
      const s = current(now) // a tap after 30 idle minutes starts a new session on the current page
      if (s) touch(s, now)
    },

    optOut() {
      session = null
      buffer = []
      loaded = true
      failures = 0
      nextTryAt = 0
      clearBuffer(deps.storage)
      clearDeviceId(deps.storage)
    },

    online() {
      nextTryAt = 0
      failures = Math.min(failures, 1)
    },

    state: () => ({ session, buffer, failures, inFlight }),
  }
}
