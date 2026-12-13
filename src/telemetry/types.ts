/**
 * Usage telemetry: THE event contract (version 1). Read docs/ADMIN.md "Usage stats" and docs/PRIVACY_DATA_MAP.md
 * (rows T7, D18, D19, C17) before changing anything here: every field is a promise made on the /privacy page.
 *
 * Rules for this file (so `tests/rules/emulator-rules.mjs` can run it under plain Node): no enums, no
 * parameter properties, no imports except other telemetry files with an explicit `.ts` extension.
 *
 * What is NEVER collected: IP address, names, nicknames, e-mail, free text, profile ids, room codes, ids of
 * sessions/assignments/plans/classes, error messages or stacks.
 *
 * Wire format. A document is one flush chunk of one app session. Firestore security rules cannot loop over a
 * list, so the three lists travel as compact strings that a single regular expression can bound: items end
 * with ";" and fields inside an item are separated by ",". Every value is limited to the characters
 * `A-Za-z0-9_.:/+-` (see `token()` in encode.ts) so no sentence can be smuggled through. firestore.rules checks
 * the same limits (collection `telemetry`).
 */

export const TELEMETRY_VERSION = 1
export const TELEMETRY_COLLECTION = 'telemetry'

/** Per-document limits (mirrored in firestore.rules) */
export const LIMITS = {
  pvItems: 50,
  gmItems: 30,
  evItems: 50,
  pvChars: 4000,
  gmChars: 8000,
  evChars: 6000,
  /** longest route pattern kept */
  routeChars: 64,
  tokenChars: 32,
  /** skill ids kept per game record */
  gameSkills: 3,
  skillChars: 48,
  /** most chunks per session (docId suffix) */
  maxChunk: 999,
} as const

/** Local buffer caps (client): oldest dropped first */
export const BUFFER_CAPS = { maxItems: 200, maxBytes: 100_000, maxAgeMs: 30 * 86_400_000 } as const

/** Session / device timing */
export const TIMING = {
  /** a session ends after this long hidden or without interaction */
  idleMs: 30 * 60_000,
  /** longest session before a new one starts anyway */
  maxSessionMs: 12 * 3_600_000,
  /** time on a page keeps counting this long after the last interaction (reading a lesson) */
  graceMs: 5 * 60_000,
  flushEveryMs: 60_000,
  deviceRotateMs: 30 * 86_400_000,
  retentionDays: 180,
} as const

export const DEVICE_CLASSES = ['phone', 'tablet', 'desktop'] as const
export const OS_FAMILIES = ['android', 'ios', 'windows', 'macos', 'linux', 'chromeos', 'other'] as const
export const BROWSER_FAMILIES = ['chrome', 'safari', 'firefox', 'edge', 'samsung', 'other'] as const
export const UI_LANGS = ['ro', 'en'] as const
/**
 * Game types. The last nine are the little-kids games ("Cei mici", src/little/types.ts LITTLE_GAME_IDS, kept in step by
 * tests/littleTelemetry.test.ts); 'counting' is both the classic "Numărăm" and the little "Numărăm cu degețelul":
 * the context ('little') tells them apart.
 */
export const GAME_TYPES = [
  'race', 'memory', 'calc', 'equations', 'counting', 'sequence', 'shapes',
  'colors-shapes', 'matching', 'puzzle', 'patterns', 'compare', 'sounds-letters', 'tracing', 'montessori',
] as const
/** 'little' = a "Cei mici" game (/mici, always one player); variant = level ("l1".."l6"), theme = age band ("3-4", "5-6") */
export const GAME_CONTEXTS = ['solo', 'duel', 'room', 'teacher', 'interactive', 'little'] as const
export const GAME_PACES = ['race', 'sprint', ''] as const
export const EVENT_KINDS = [
  'eval_start', 'eval_done', 'daily_bit', 'island', 'practice', 'exam', 'plan_new', 'plan_done', 'err',
] as const

export type DeviceClass = (typeof DEVICE_CLASSES)[number]
export type OsFamily = (typeof OS_FAMILIES)[number]
export type BrowserFamily = (typeof BROWSER_FAMILIES)[number]
export type UiLang = (typeof UI_LANGS)[number]
export type GameKind = (typeof GAME_TYPES)[number]
export type GameContext = (typeof GAME_CONTEXTS)[number]
export type GamePace = (typeof GAME_PACES)[number]
export type EventKind = (typeof EVENT_KINDS)[number]

/** Everything that describes the session and the device (coarse on purpose) */
export interface SessionHeader {
  v: number
  /** anonymous device id (random uuid, rotated every 30 days) */
  d: string
  /** session id (random uuid) */
  s: string
  /** chunk number inside the session, 0-based; the document id is `${s}_${n}` */
  n: number
  /** session start / last activity, epoch ms */
  t0: number
  t1: number
  /** app build stamp (__APP_BUILD__) */
  b: string
  l: UiLang
  dc: DeviceClass
  os: OsFamily
  br: BrowserFamily
  /** installed PWA (display-mode standalone) */
  pwa: boolean
  /** country guessed from the time zone only: "RO", "MD", another ISO code from a small table, a region ("Europe") or "other" */
  cc: string
  /** active profile grade 0..8, -1 = no profile */
  g: number
  /** a parent account is signed in on this device */
  pa: boolean
  /** a teacher account is signed in */
  ta: boolean
}

/** One stretch of time on a page. `cont` = the page was already open (a flush split it): not a new view */
export interface PageSeg {
  route: string
  /** seconds after session start */
  at: number
  /** seconds the page was visible */
  sec: number
  cont: boolean
}

export interface GameRec {
  type: GameKind
  /** memory: classic | timer | moves | missing; a little game: its level "l1".."l6"; else "" */
  variant: string
  /** memory picture set; a little game: the age band "3-4" | "5-6"; else "" */
  theme: string
  ctx: GameContext
  pace: GamePace
  players: number
  /** questions answered (0 when abandoned) */
  answered: number
  /** correct answers in percent, -1 = not applicable */
  pct: number
  sec: number
  /** finished (true) or abandoned (false) */
  ok: boolean
  /** seconds after session start (when it began) */
  at: number
  /** public content skill ids practised (at most 3) */
  skills: string[]
}

export interface EventRec {
  kind: EventKind
  /** up to three short tokens, meaning per kind (see TrackMap) */
  a: string
  b: string
  c: string
  /** seconds after session start */
  at: number
}

/** A stored document, decoded */
export interface TelemetryDoc extends SessionHeader {
  pv: PageSeg[]
  gm: GameRec[]
  ev: EventRec[]
  /** server time the document was created (epoch ms), filled by the reader, not part of the wire doc */
  createdAt?: number
}

/** What goes over the wire (and into firestore.rules): the header plus the three packed lists */
export interface WireDoc extends SessionHeader {
  pv: string
  gm: string
  ev: string
}

/** The typed events behind `track(name, data)` */
export interface TrackMap {
  /** one game ended (finished) or was left (abandoned) */
  game_end: Omit<GameRec, 'at'> & { at?: number }
  /** a level check ("evaluare") started for a subject; grade = the child's class */
  eval_start: { subject: string; grade: number }
  eval_done: { subject: string; grade: number; verdict: string }
  /** a daily challenge bit done: kind = mission step kind */
  daily_bit: { subject: string; kind: string }
  island: { subject: string }
  practice: { subject: string; pct: number }
  /** exam practice done: exam = exam kind (en2, ...), band = score band (0-49, 50-69, 70-89, 90-100) */
  exam: { exam: string; band: string }
  plan_new: { subject?: string }
  plan_done: { subject?: string }
  /** an uncaught error: route pattern + error NAME only */
  err: { name: string; route: string }
}
export type TrackName = keyof TrackMap

/** Score band for `exam` events */
export function scoreBand(pct: number): string {
  if (!Number.isFinite(pct)) return 'na'
  if (pct < 50) return '0-49'
  if (pct < 70) return '50-69'
  if (pct < 90) return '70-89'
  return '90-100'
}
