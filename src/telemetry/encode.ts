/**
 * Telemetry wire format: pack / unpack the three lists, split a session's data into documents that respect the
 * firestore.rules limits, and build the Firestore REST body. No dependencies (runs under plain Node in the rules
 * test, and ships in the small lazy telemetry chunk).
 */
import {
  BROWSER_FAMILIES, DEVICE_CLASSES, EVENT_KINDS, GAME_CONTEXTS, GAME_PACES, GAME_TYPES, LIMITS, OS_FAMILIES,
  UI_LANGS,
} from './types.ts'
import type {
  EventRec, GameRec, PageSeg, SessionHeader, TelemetryDoc, WireDoc,
} from './types.ts'

/** Characters that may appear in a stored value. Everything else becomes "_" (no free text can pass). */
export const TOKEN_CHARS = /[^A-Za-z0-9_.:/+-]/g

export function token(value: unknown, max: number = LIMITS.tokenChars): string {
  if (value === undefined || value === null) return ''
  return String(value).replace(TOKEN_CHARS, '_').slice(0, max)
}

function int(value: unknown, min: number, max: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

/* ------------------------------------------------------------------ pack */

export function packPage(p: PageSeg): string {
  return `${token(p.route, LIMITS.routeChars)},${int(p.at, 0, 999_999)},${int(p.sec, 0, 99_999)},${p.cont ? 1 : 0};`
}

export function packGame(g: GameRec): string {
  const skills = g.skills.slice(0, LIMITS.gameSkills).map((s) => token(s, LIMITS.skillChars)).filter(Boolean).join('+')
  return [
    token(g.type, 12), token(g.variant, 12), token(g.theme, 24), token(g.ctx, 12), token(g.pace, 8),
    int(g.players, 0, 99), int(g.answered, 0, 9999), int(g.pct, -1, 100), int(g.sec, 0, 99_999),
    g.ok ? 1 : 0, int(g.at, 0, 999_999), skills,
  ].join(',') + ';'
}

export function packEvent(e: EventRec): string {
  return `${token(e.kind, 12)},${token(e.a)},${token(e.b)},${token(e.c)},${int(e.at, 0, 999_999)};`
}

/* ------------------------------------------------------------------ unpack (tolerant: stored data is untrusted) */

function items(s: unknown): string[][] {
  if (typeof s !== 'string') return []
  return s.split(';').filter(Boolean).map((i) => i.split(','))
}
const num = (v: string | undefined, fallback = 0) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback)
const oneOf = <T extends string>(list: readonly T[], v: string | undefined, fallback: T): T =>
  (list as readonly string[]).includes(v ?? '') ? (v as T) : fallback

export function unpackPages(s: unknown): PageSeg[] {
  return items(s).map((f) => ({ route: f[0] || '/other', at: num(f[1]), sec: num(f[2]), cont: f[3] === '1' }))
}

export function unpackGames(s: unknown): GameRec[] {
  return items(s).map((f) => ({
    type: oneOf(GAME_TYPES, f[0], 'race'),
    variant: f[1] ?? '',
    theme: f[2] ?? '',
    ctx: oneOf(GAME_CONTEXTS, f[3], 'solo'),
    pace: oneOf(GAME_PACES, f[4], ''),
    players: num(f[5], 1),
    answered: num(f[6]),
    pct: num(f[7], -1),
    sec: num(f[8]),
    ok: f[9] === '1',
    at: num(f[10]),
    skills: (f[11] ?? '').split('+').filter(Boolean),
  }))
}

export function unpackEvents(s: unknown): EventRec[] {
  return items(s).flatMap((f) => {
    const kind = (EVENT_KINDS as readonly string[]).includes(f[0]) ? (f[0] as EventRec['kind']) : null
    return kind ? [{ kind, a: f[1] ?? '', b: f[2] ?? '', c: f[3] ?? '', at: num(f[4]) }] : []
  })
}

/** Wire document (as read back from Firestore) -> decoded document. Never throws. */
export function decodeDoc(w: Partial<WireDoc> & { createdAt?: number }): TelemetryDoc {
  return {
    v: num(String(w.v), 0),
    d: typeof w.d === 'string' ? w.d : '',
    s: typeof w.s === 'string' ? w.s : '',
    n: num(String(w.n)),
    t0: num(String(w.t0)),
    t1: num(String(w.t1)),
    b: typeof w.b === 'string' ? w.b : '',
    l: oneOf(UI_LANGS, w.l, 'ro'),
    dc: oneOf(DEVICE_CLASSES, w.dc, 'desktop'),
    os: oneOf(OS_FAMILIES, w.os, 'other'),
    br: oneOf(BROWSER_FAMILIES, w.br, 'other'),
    pwa: w.pwa === true,
    cc: typeof w.cc === 'string' ? w.cc : 'other',
    g: num(String(w.g), -1),
    pa: w.pa === true,
    ta: w.ta === true,
    pv: unpackPages(w.pv),
    gm: unpackGames(w.gm),
    ev: unpackEvents(w.ev),
    createdAt: w.createdAt,
  }
}

/* ------------------------------------------------------------------ documents */

export const docId = (header: Pick<SessionHeader, 's' | 'n'>): string => `${header.s}_${header.n}`

/**
 * Split one flush into documents that respect every limit (items per list and characters per list).
 * `header.n` is the number of the FIRST document; the following ones count on. Returns [] when there is nothing to send.
 */
export function packChunks(header: SessionHeader, pv: PageSeg[], gm: GameRec[], ev: EventRec[]): WireDoc[] {
  const docs: WireDoc[] = []
  let i = 0
  let j = 0
  let k = 0
  while (i < pv.length || j < gm.length || k < ev.length) {
    let spv = ''
    let sgm = ''
    let sev = ''
    let np = 0
    let ng = 0
    let ne = 0
    while (i < pv.length && np < LIMITS.pvItems) {
      const s = packPage(pv[i])
      if (spv.length + s.length > LIMITS.pvChars) break
      spv += s; np++; i++
    }
    while (j < gm.length && ng < LIMITS.gmItems) {
      const s = packGame(gm[j])
      if (sgm.length + s.length > LIMITS.gmChars) break
      sgm += s; ng++; j++
    }
    while (k < ev.length && ne < LIMITS.evItems) {
      const s = packEvent(ev[k])
      if (sev.length + s.length > LIMITS.evChars) break
      sev += s; ne++; k++
    }
    if (np + ng + ne === 0) break // cannot happen with capped tokens; avoids an endless loop
    docs.push({ ...header, n: header.n + docs.length, pv: spv, gm: sgm, ev: sev })
  }
  return docs
}

/** Number of list items in a wire doc (buffer cap) */
export function itemCount(w: Pick<WireDoc, 'pv' | 'gm' | 'ev'>): number {
  const n = (s: string) => (s.match(/;/g) ?? []).length
  return n(w.pv) + n(w.gm) + n(w.ev)
}

/* ------------------------------------------------------------------ REST */

type FsValue = { stringValue: string } | { integerValue: string } | { booleanValue: boolean }

function fsFields(w: WireDoc): Record<string, FsValue> {
  const out: Record<string, FsValue> = {}
  for (const [key, value] of Object.entries(w)) {
    if (typeof value === 'string') out[key] = { stringValue: value }
    else if (typeof value === 'boolean') out[key] = { booleanValue: value }
    else out[key] = { integerValue: String(Math.round(value as number)) }
  }
  return out
}

export function commitUrl(projectId: string, apiKey: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents:commit?key=${encodeURIComponent(apiKey)}`
}

/**
 * Body of `POST .../documents:commit`: creates `telemetry/{s}_{n}` (the precondition makes a retry after a lost
 * response answer ALREADY_EXISTS instead of writing twice) and stamps `createdAt` with the SERVER time, which
 * firestore.rules compares with request.time. A plain createDocument call cannot set a server timestamp.
 */
export function commitBody(projectId: string, w: WireDoc): unknown {
  return {
    writes: [
      {
        update: {
          name: `projects/${projectId}/databases/(default)/documents/telemetry/${docId(w)}`,
          fields: fsFields(w),
        },
        updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        currentDocument: { exists: false },
      },
    ],
  }
}
