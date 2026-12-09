/**
 * App session state machine (pure: every function takes `now`). A session ends after 30 minutes hidden or
 * without interaction (or after 12 hours); time on a page only counts while the tab is visible AND the person
 * touched the app within the last 5 minutes. `cut()` drains what happened since the last flush.
 */
import { TIMING } from './types.ts'
import type { EventRec, GameRec, PageSeg } from './types.ts'

interface Seg { route: string; atMs: number; ms: number; cont: boolean }

export interface SessionState {
  id: string
  startedAt: number
  lastActivity: number
  /** next document number of this session */
  nextChunk: number
  visible: boolean
  hiddenAt: number | null
  /** current page pattern (null = a page that is not tracked, or none yet) */
  route: string | null
  routeStart: number
  /** visible, active milliseconds on the current page not yet flushed */
  routeMs: number
  /** since when the current page is being timed (null while hidden) */
  routeSince: number | null
  /** the current page was already reported by an earlier flush */
  routeCont: boolean
  segs: Seg[]
  games: { rec: Omit<GameRec, 'at'>; atMs: number }[]
  events: { rec: Omit<EventRec, 'at'>; atMs: number }[]
}

export function newSession(id: string, now: number, visible = true): SessionState {
  return {
    id, startedAt: now, lastActivity: now, nextChunk: 0, visible, hiddenAt: visible ? null : now,
    route: null, routeStart: now, routeMs: 0, routeSince: null, routeCont: false,
    segs: [], games: [], events: [],
  }
}

/** Add the time since `routeSince` to the current page, but never past `lastActivity + grace` */
export function accrue(s: SessionState, now: number): void {
  if (s.route !== null && s.routeSince !== null) {
    const until = Math.min(now, s.lastActivity + TIMING.graceMs)
    if (until > s.routeSince) s.routeMs += until - s.routeSince
    s.routeSince = now
  }
}

/** The person did something (tap, key, game event): the session is alive */
export function touch(s: SessionState, now: number): void {
  accrue(s, now)
  if (now > s.lastActivity) s.lastActivity = now
}

function closeSeg(s: SessionState): void {
  if (s.route !== null) s.segs.push({ route: s.route, atMs: s.routeStart, ms: s.routeMs, cont: s.routeCont })
}

/** A page change. A repeat of the same pattern is not a new view. `route` null = a page that is not tracked. */
export function setRoute(s: SessionState, route: string | null, now: number): void {
  touch(s, now)
  if (route === s.route) return
  accrue(s, now)
  closeSeg(s)
  s.route = route
  s.routeStart = now
  s.routeMs = 0
  s.routeCont = false
  s.routeSince = route !== null && s.visible ? now : null
}

export function setVisible(s: SessionState, visible: boolean, now: number): void {
  if (visible === s.visible) return
  accrue(s, now)
  s.visible = visible
  if (!visible) {
    s.routeSince = null
    s.hiddenAt = now
    if (now > s.lastActivity) s.lastActivity = now
  } else {
    s.hiddenAt = null
    s.routeSince = s.route !== null ? now : null
    s.lastActivity = Math.max(s.lastActivity, now)
  }
}

export function addGame(s: SessionState, rec: Omit<GameRec, 'at'>, now: number): void {
  touch(s, now)
  s.games.push({ rec, atMs: now - Math.max(0, rec.sec) * 1000 })
}

export function addEvent(s: SessionState, rec: Omit<EventRec, 'at'>, now: number): void {
  touch(s, now)
  s.events.push({ rec, atMs: now })
}

/** Hidden or idle for 30 minutes (or older than 12 hours): the next thing that happens belongs to a new session */
export function expired(s: SessionState, now: number): boolean {
  if (now - s.startedAt > TIMING.maxSessionMs) return true
  const since = s.visible ? s.lastActivity : (s.hiddenAt ?? s.lastActivity)
  return now - since > TIMING.idleMs
}

export interface Cut {
  pv: PageSeg[]
  gm: GameRec[]
  ev: EventRec[]
  /** last activity (epoch ms), never before the start */
  t1: number
}

const secs = (s: SessionState, ms: number) => Math.max(0, Math.round((ms - s.startedAt) / 1000))

/** Everything since the last cut, as wire records; the open page keeps counting as a continuation. Empty lists = nothing new. */
export function cut(s: SessionState, now: number): Cut {
  accrue(s, now)
  const segs = [...s.segs]
  if (s.route !== null && s.routeMs > 0) {
    segs.push({ route: s.route, atMs: s.routeStart, ms: s.routeMs, cont: s.routeCont })
    s.routeStart = now
    s.routeMs = 0
    s.routeCont = true
  }
  const out: Cut = {
    pv: segs.map((g) => ({ route: g.route, at: secs(s, g.atMs), sec: Math.round(g.ms / 1000), cont: g.cont })),
    gm: s.games.map((g) => ({ ...g.rec, at: secs(s, g.atMs) })),
    ev: s.events.map((e) => ({ ...e.rec, at: secs(s, e.atMs) })),
    t1: Math.max(s.startedAt, s.lastActivity),
  }
  s.segs = []
  s.games = []
  s.events = []
  return out
}

export const hasContent = (c: Cut): boolean => c.pv.length + c.gm.length + c.ev.length > 0
