import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createClient, eventFor, type AppContext, type Deps } from '@/telemetry/core'
import { DEVICE_KEY } from '@/telemetry/device'
import { BUFFER_KEY } from '@/telemetry/buffer'
import { decodeDoc } from '@/telemetry/encode'
import { UUID } from '@/telemetry/device'
import { EVENT_KINDS, GAME_CONTEXTS, GAME_PACES, GAME_TYPES, LIMITS, TELEMETRY_VERSION, TIMING, type TrackMap, type WireDoc } from '@/telemetry/types'

const MIN = 60_000
const T0 = 1_800_000_000_000

function harness(over: Partial<Deps> = {}, ctx: Partial<AppContext> = {}) {
  let now = T0
  let enabled = true
  let visible = true
  const m = new Map<string, string>()
  const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  const sent: Array<{ url: string; body: any; keepalive?: boolean }> = []
  let status = 200
  let pending: (() => void) | null = null
  let holdNext = false
  let ids = 0
  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(init.body as string), keepalive: init.keepalive })
    if (holdNext) await new Promise<void>((res) => { pending = res })
    return new Response('', { status })
  })
  const deps: Deps = {
    now: () => now,
    storage,
    fetch: fetchFn as unknown as typeof fetch,
    config: { projectId: 'proj', apiKey: 'key' },
    enabled: () => enabled,
    context: () => ({ grade: 3, parent: false, teacher: false, lang: 'ro', ...ctx }),
    env: () => ({ dc: 'phone', os: 'android', br: 'chrome', pwa: true, cc: 'RO' }),
    build: '2026-12-09 10:30',
    uuid: () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`,
    visible: () => visible,
    ...over,
  }
  const c = createClient(deps)
  return {
    c, m, sent, fetchFn,
    advance: (ms: number) => { now += ms },
    setEnabled: (v: boolean) => { enabled = v },
    setVisible: (v: boolean) => { visible = v },
    setStatus: (s: number) => { status = s },
    hold: () => { holdNext = true },
    release: () => { holdNext = false; pending?.() },
    now: () => now,
    docs: (): WireDoc[] => sent.map((s) => {
      const f = s.body.writes[0].update.fields
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries<any>(f)) out[k] = v.stringValue ?? v.booleanValue ?? Number(v.integerValue)
      return out as unknown as WireDoc
    }),
  }
}

describe('telemetry client core', () => {
  it('records page views with time on page and sends them on flush', async () => {
    const h = harness()
    h.c.page('/')
    h.advance(20_000)
    h.c.page('/learn/report/mat?x=1')
    h.advance(30_000)
    await h.c.flush('manual')
    expect(h.sent).toHaveLength(1)
    const d = decodeDoc(h.docs()[0])
    expect(d.pv.map((p) => [p.route, p.sec, p.cont])).toEqual([['/', 20, false], ['/learn/report/mat', 30, false]])
    expect(d.v).toBe(TELEMETRY_VERSION)
    expect(d.d).toMatch(UUID)
    expect(d.s).toMatch(UUID)
    expect(d.n).toBe(0)
    expect(d).toMatchObject({ dc: 'phone', os: 'android', br: 'chrome', pwa: true, cc: 'RO', g: 3, pa: false, ta: false, l: 'ro', b: '2026-12-09 10:30' })
    expect(d.t0).toBe(T0)
    expect(d.t1).toBe(T0 + 20_000)
    expect(h.sent[0].url).toContain('/v1/projects/proj/databases/(default)/documents:commit?key=key')
  })

  it('the next flush sends only what is new, with the next chunk number and the open page as a continuation', async () => {
    const h = harness()
    h.c.page('/game')
    h.advance(10_000)
    await h.c.flush('tick')
    h.advance(20_000)
    h.c.activity()
    await h.c.flush('tick')
    const [a, b] = h.docs().map(decodeDoc)
    expect(a.n).toBe(0)
    expect(b.n).toBe(1)
    expect(a.s).toBe(b.s)
    expect(b.pv).toEqual([{ route: '/game', at: 10, sec: 20, cont: true }])
    expect(h.m.has(BUFFER_KEY)).toBe(false) // all sent: nothing is kept
  })

  it('tracks games and learning events; errors carry the route pattern and the error name only', async () => {
    const h = harness()
    h.c.page('/game')
    h.advance(5_000)
    h.c.track('game_end', { type: 'memory', variant: 'timer', theme: 'animals', ctx: 'duel', pace: '', players: 2, answered: 8, pct: -1, sec: 42, ok: true, skills: [] })
    h.c.track('eval_start', { subject: 'mat', grade: 3 })
    h.c.track('eval_done', { subject: 'mat', grade: 3, verdict: 'near' })
    h.c.track('daily_bit', { subject: 'rom', kind: 'practice' })
    h.c.track('island', { subject: 'mat' })
    h.c.track('practice', { subject: 'mat', pct: 87.6 })
    h.c.track('exam', { exam: 'en2', band: '70-89' })
    h.c.track('plan_new', {})
    h.c.track('plan_done', { subject: 'mat' })
    h.c.track('err', { name: 'TypeError', route: '/game' })
    await h.c.flush('manual')
    const d = decodeDoc(h.docs()[0])
    expect(d.gm).toHaveLength(1)
    expect(d.gm[0]).toMatchObject({ type: 'memory', variant: 'timer', theme: 'animals', ctx: 'duel', players: 2, ok: true })
    expect(d.ev.map((e) => [e.kind, e.a, e.b, e.c])).toEqual([
      ['eval_start', 'mat', '3', ''], ['eval_done', 'mat', '3', 'near'], ['daily_bit', 'rom', 'practice', ''],
      ['island', 'mat', '', ''], ['practice', 'mat', '88', ''], ['exam', 'en2', '70-89', ''], ['plan_new', '', '', ''],
      ['plan_done', 'mat', '', ''], ['err', 'TypeError', '/game', ''],
    ])
  })

  it('every TrackMap event kind has an encoder and a known kind', () => {
    const names = ['eval_start', 'eval_done', 'daily_bit', 'island', 'practice', 'exam', 'plan_new', 'plan_done', 'err'] as const
    for (const n of names) expect(EVENT_KINDS).toContain(eventFor(n, {} as TrackMap[typeof n]).kind)
    expect([...EVENT_KINDS].sort()).toEqual([...names].sort())
  })

  it('never lets free text in: hostile values come out as plain tokens', async () => {
    const h = harness()
    h.c.page('/')
    h.c.track('err', { name: 'Ana Popescu <script>; DROP', route: '/lobby?code=ABC123' })
    h.c.track('exam', { exam: 'x y', band: 'ion@example.com' })
    await h.c.flush('manual')
    const w = h.docs()[0]
    for (const s of [w.pv, w.gm, w.ev]) expect(s).toMatch(/^([A-Za-z0-9_.:/+,-]*;)*$/)
    expect(w.ev).not.toMatch(/[ <@]/)
    expect(JSON.stringify(h.sent[0].body)).not.toContain('Ana Popescu')
  })

  it('a session ends after 30 minutes hidden; the next page starts a new one (new session id) on the page shown', async () => {
    const h = harness()
    h.c.page('/learn')
    h.advance(10_000)
    h.setVisible(false)
    h.c.visibility(false) // flushes with keepalive
    await h.c.flush('manual') // waits for that request
    h.advance(31 * MIN)
    h.setVisible(true)
    h.c.visibility(true)
    h.advance(15_000)
    await h.c.flush('manual')
    await h.c.flush('manual')
    const docs = h.docs().map(decodeDoc)
    expect(docs).toHaveLength(2)
    expect(docs[0].s).not.toBe(docs[1].s)
    expect(docs[0].t1).toBeLessThanOrEqual(T0 + 10_000)
    expect(docs[1].pv).toEqual([{ route: '/learn', at: 0, sec: 15, cont: false }])
    expect(docs[1].t0).toBe(T0 + 10_000 + 31 * MIN)
    expect(h.sent[0].keepalive).toBe(true)
  })

  it('hiding the tab (or leaving the page) flushes at once with keepalive', async () => {
    const h = harness()
    h.c.page('/')
    h.advance(12_000)
    h.c.visibility(false)
    await h.c.flush('manual')
    expect(h.sent.length).toBeGreaterThanOrEqual(1)
    expect(h.sent[0].keepalive).toBe(true)
    expect(decodeDoc(h.docs()[0]).pv[0].sec).toBe(12)
  })

  it('an idle visible session is closed by the next tick after 30 minutes and a later tap starts a new one', async () => {
    const h = harness()
    h.c.page('/practice')
    h.advance(1_000)
    await h.c.flush('tick')
    h.advance(31 * MIN)
    await h.c.flush('tick') // idle for 31 minutes: the session ends, nothing new is invented
    expect(h.c.state().session).toBeNull()
    h.advance(5_000)
    h.c.activity()
    expect(h.c.state().session).not.toBeNull()
    expect(h.c.state().session!.route).toBe('/practice')
  })

  it('keeps at most one request in flight', async () => {
    const h = harness()
    h.c.page('/')
    h.advance(5_000)
    h.hold()
    const first = h.c.flush('manual')
    await Promise.resolve()
    h.advance(5_000)
    h.c.page('/learn')
    const second = h.c.flush('manual')
    await Promise.resolve()
    expect(h.fetchFn).toHaveBeenCalledTimes(1)
    expect(h.c.state().inFlight).toBe(true)
    h.release()
    await first
    await second
    await h.c.flush('manual')
    // the second document goes out after the first one finished, never beside it
    expect(h.fetchFn).toHaveBeenCalledTimes(2)
  })

  it('keeps the buffer when the request fails and backs off exponentially', async () => {
    const h = harness()
    h.setStatus(500)
    h.c.page('/')
    h.advance(5_000)
    await h.c.flush('manual')
    expect(h.fetchFn).toHaveBeenCalledTimes(1)
    expect(h.c.state().buffer).toHaveLength(1)
    expect(JSON.parse(h.m.get(BUFFER_KEY)!)).toHaveLength(1) // survives a reload
    expect(h.c.state().failures).toBe(1)
    h.advance(10_000)
    await h.c.flush('tick') // too early: no request
    expect(h.fetchFn).toHaveBeenCalledTimes(1)
    h.advance(25_000) // 35 s since the failure (> 30 s)
    await h.c.flush('tick')
    expect(h.fetchFn).toHaveBeenCalledTimes(2)
    expect(h.c.state().failures).toBe(2)
    h.advance(50_000) // second wait is 60 s
    await h.c.flush('tick')
    expect(h.fetchFn).toHaveBeenCalledTimes(2)
    h.setStatus(200)
    h.advance(20_000)
    await h.c.flush('tick')
    expect(h.fetchFn.mock.calls.length).toBeGreaterThan(2) // the whole queue goes out, oldest first
    expect(h.c.state().buffer).toHaveLength(0)
    expect(h.c.state().failures).toBe(0)
  })

  it('is offline-safe: a thrown fetch keeps the buffer and nothing escapes', async () => {
    const h = harness({ fetch: (async () => { throw new TypeError('offline') }) as unknown as typeof fetch })
    h.c.page('/')
    h.advance(5_000)
    await expect(h.c.flush('manual')).resolves.toBeUndefined()
    expect(h.c.state().buffer).toHaveLength(1)
  })

  it('sends a leftover buffer from an earlier visit on the next start', async () => {
    const first = harness()
    first.setStatus(500)
    first.c.page('/learn')
    first.advance(8_000)
    await first.c.flush('manual')
    expect(first.m.has(BUFFER_KEY)).toBe(true)
    // "next start": a new client over the same storage
    const h2 = harness({ storage: { getItem: (k) => first.m.get(k) ?? null, setItem: (k, v) => void first.m.set(k, v), removeItem: (k) => void first.m.delete(k) } })
    await h2.c.flush('start')
    expect(h2.sent).toHaveLength(1)
    expect(decodeDoc(h2.docs()[0]).pv[0].route).toBe('/learn')
    expect(first.m.has(BUFFER_KEY)).toBe(false)
  })

  it('caps the buffer while the network is down (oldest dropped)', async () => {
    const h = harness()
    h.setStatus(500)
    for (let i = 0; i < 60; i++) {
      h.advance(2 * MIN) // a new session every time would need 30 idle minutes; chunks are enough
      h.c.page(i % 2 ? '/learn' : '/')
      for (let k = 0; k < 6; k++) { h.c.track('island', { subject: 'mat' }) }
      await h.c.flush('tick')
      h.advance(2 * 3_600_000) // way past the backoff
    }
    const buf = h.c.state().buffer
    const items = buf.reduce((n, d) => n + (d.pv.match(/;/g) ?? []).length + (d.ev.match(/;/g) ?? []).length, 0)
    expect(items).toBeLessThanOrEqual(200)
    expect(JSON.stringify(buf).length).toBeLessThanOrEqual(100_000)
  })

  it('opt-out: stops sending, clears the buffer and the device id', async () => {
    const h = harness()
    h.setStatus(500)
    h.c.page('/')
    h.advance(5_000)
    await h.c.flush('manual')
    expect(h.m.has(BUFFER_KEY)).toBe(true)
    expect(h.m.has(DEVICE_KEY)).toBe(true)
    h.setEnabled(false)
    h.c.optOut()
    expect(h.m.has(BUFFER_KEY)).toBe(false)
    expect(h.m.has(DEVICE_KEY)).toBe(false)
    expect(h.c.state().buffer).toEqual([])
    h.setStatus(200)
    const calls = h.fetchFn.mock.calls.length
    h.c.page('/learn')
    h.c.track('island', { subject: 'mat' })
    h.advance(10_000)
    await h.c.flush('manual')
    h.c.visibility(false)
    h.c.activity()
    expect(h.fetchFn.mock.calls.length).toBe(calls)
    expect(h.m.has(BUFFER_KEY)).toBe(false)
    expect(h.m.has(DEVICE_KEY)).toBe(false)
    expect(h.c.state().session).toBeNull()
  })

  it('opting back in starts a session right on the current page', async () => {
    const h = harness()
    h.setEnabled(false)
    h.c.page('/settings')
    await h.c.flush('manual')
    expect(h.fetchFn).not.toHaveBeenCalled()
    h.setEnabled(true)
    h.c.page('/settings')
    h.advance(7_000)
    await h.c.flush('manual')
    expect(decodeDoc(h.docs()[0]).pv).toEqual([{ route: '/settings', at: 0, sec: 7, cont: false }])
  })

  it('does nothing at all without Firebase config (no storage writes, no requests)', async () => {
    const h = harness({ config: null })
    h.c.page('/')
    h.c.track('island', { subject: 'mat' })
    h.advance(10_000)
    await h.c.flush('manual')
    h.c.visibility(false)
    expect(h.fetchFn).not.toHaveBeenCalled()
    expect(h.m.size).toBe(0)
  })

  it('does not track /admin or /dev pages', async () => {
    const h = harness()
    h.c.page('/admin')
    h.advance(10_000)
    h.c.page('/dev/usage')
    h.advance(10_000)
    await h.c.flush('manual')
    expect(h.fetchFn).not.toHaveBeenCalled()
    h.c.page('/')
    h.advance(3_000)
    await h.c.flush('manual')
    expect(decodeDoc(h.docs()[0]).pv.map((p) => p.route)).toEqual(['/'])
  })

  it('reports the context at flush time: grade, parent and teacher flags; no profile = -1', async () => {
    const a = harness({}, { grade: -1, parent: true, teacher: true, lang: 'en' })
    a.c.page('/')
    a.advance(2_000)
    await a.c.flush('manual')
    expect(decodeDoc(a.docs()[0])).toMatchObject({ g: -1, pa: true, ta: true, l: 'en' })
    const b = harness({}, { grade: 12 })
    b.c.page('/')
    b.advance(2_000)
    await b.c.flush('manual')
    expect(decodeDoc(b.docs()[0]).g).toBe(-1) // out of range: never reported
  })

  it('the device id is the same across sessions of one device and is a uuid', async () => {
    const h = harness()
    h.c.page('/')
    h.advance(2_000)
    await h.c.flush('manual')
    h.advance(40 * MIN)
    h.c.activity() // a new session
    h.advance(2_000)
    await h.c.flush('manual')
    const [a, b] = h.docs().map(decodeDoc)
    expect(a.s).not.toBe(b.s)
    expect(a.d).toBe(b.d)
    expect(a.d).toMatch(UUID)
  })

  it('the stored documents contain exactly the schema keys and no identifying key', async () => {
    const h = harness()
    h.c.page('/')
    h.advance(2_000)
    await h.c.flush('manual')
    const keys = Object.keys(h.docs()[0]).sort()
    expect(keys).toEqual(['b', 'br', 'cc', 'd', 'dc', 'ev', 'g', 'gm', 'l', 'n', 'os', 'pa', 'pv', 'pwa', 's', 't0', 't1', 'ta', 'v'])
  })
})

describe('firestore.rules stay in step with the client contract', () => {
  const rules = readFileSync('firestore.rules', 'utf8')
  const block = rules.slice(rules.indexOf('match /telemetry/{docId}'), rules.indexOf('// ===== Usage telemetry (end)'))
  const list = (xs: readonly string[]) => `[${xs.map((x) => `'${x}'`).join(', ')}]`

  it('allows exactly the schema keys', () => {
    const keys = ['v', 'createdAt', 'd', 's', 'n', 't0', 't1', 'b', 'l', 'dc', 'os', 'br', 'pwa', 'cc', 'g', 'pa', 'ta', 'pv', 'gm', 'ev']
    for (const k of keys) expect(block).toContain(`'${k}'`)
    expect(block).toMatch(/hasAll\(\[[^\]]+\]\)/)
    expect(block).toMatch(/hasOnly\(\[[^\]]+\]\)/)
    // hasAll and hasOnly list the same 20 keys
    const lists = [...block.matchAll(/has(?:All|Only)\((\[[^\]]+\])\)/g)].map((m) => m[1].match(/'[^']+'/g)!.sort().join())
    expect(lists[0]).toBe(lists[1])
    expect(lists[0].split(',')).toHaveLength(keys.length)
  })

  it('uses the same limits and enums as types.ts', () => {
    expect(block).toContain(`d.pv.size() <= ${LIMITS.pvChars}`)
    expect(block).toContain(`d.gm.size() <= ${LIMITS.gmChars}`)
    expect(block).toContain(`d.ev.size() <= ${LIMITS.evChars}`)
    expect(block).toContain(`{0,${LIMITS.pvItems}}`)
    expect(block).toContain(`{0,${LIMITS.gmItems}}`)
    expect(block).toContain(`{0,${LIMITS.evItems}}`)
    expect(block).toContain(`d.n <= ${LIMITS.maxChunk}`)
    expect(block).toContain(`d.v == ${TELEMETRY_VERSION}`)
    expect(block).toContain(list(['ro', 'en']))
    expect(block).toContain(list(['phone', 'tablet', 'desktop']))
    expect(block).toContain(list(['android', 'ios', 'windows', 'macos', 'linux', 'chromeos', 'other']))
    expect(block).toContain(list(['chrome', 'safari', 'firefox', 'edge', 'samsung', 'other']))
    expect(block).toContain('d.createdAt == request.time')
  })

  it('only an admin reads; nobody updates or deletes; creation needs no sign-in', () => {
    expect(block).toContain('allow read: if isAdmin();')
    expect(block).toContain('allow update, delete: if false;')
    expect(block).toMatch(/allow create: if validTelemetry\(request\.resource\.data\);/)
    expect(block).not.toMatch(/request\.auth/)
  })

  it('the game enums in types.ts are the ones the admin view labels', () => {
    expect(GAME_TYPES).toContain('race')
    expect(GAME_CONTEXTS).toContain('teacher')
    expect(GAME_PACES).toContain('sprint')
    expect(TIMING.retentionDays).toBe(180)
    expect(readFileSync('scripts/privacy/cleanup-telemetry.mjs', 'utf8')).toContain('RETENTION_DAYS = 180')
  })
})
