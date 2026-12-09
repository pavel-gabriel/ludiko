import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { telemetryEnabled, privacySignal } from '@/telemetry/consent'
import { DEVICE_KEY, clearDeviceId, getDeviceId, randomUuid, UUID } from '@/telemetry/device'
import { BUFFER_KEY, capBuffer, clearBuffer, loadBuffer, saveBuffer } from '@/telemetry/buffer'
import {
  commitBody, commitUrl, decodeDoc, docId, itemCount, packChunks, packEvent, packGame, packPage, token,
  unpackEvents, unpackGames, unpackPages,
} from '@/telemetry/encode'
import { browserFamily, countryFromTimeZone, deviceClass, osFamily } from '@/telemetry/env'
import {
  accrue, addEvent, addGame, cut, expired, newSession, setRoute, setVisible, touch,
} from '@/telemetry/session'
import { backoffMs, sendAll, sendDoc } from '@/telemetry/transport'
import { BUFFER_CAPS, LIMITS, TIMING } from '@/telemetry/types'
import type { EventRec, GameRec, PageSeg, SessionHeader, WireDoc } from '@/telemetry/types'

const MIN = 60_000
const DAY = 86_400_000

function memoryStore(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial))
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

const header = (over: Partial<SessionHeader> = {}): SessionHeader => ({
  v: 1, d: randomUuid(), s: randomUuid(), n: 0, t0: 1_700_000_000_000, t1: 1_700_000_060_000, b: '2026-12-09 10:30', l: 'ro',
  dc: 'phone', os: 'android', br: 'chrome', pwa: false, cc: 'RO', g: 3, pa: false, ta: false, ...over,
})
const game = (over: Partial<GameRec> = {}): GameRec => ({
  type: 'race', variant: '', theme: '', ctx: 'solo', pace: 'race', players: 1, answered: 10, pct: 80, sec: 90, ok: true, at: 5,
  skills: ['mat.add.nocarry.20'], ...over,
})

describe('device id: random, rotated every 30 days', () => {
  it('is a uuid, stored, and stable while it is young', () => {
    const store = memoryStore()
    const a = getDeviceId(store, 1_000_000)
    expect(a).toMatch(UUID)
    expect(getDeviceId(store, 1_000_000 + 29 * DAY)).toBe(a)
    expect(JSON.parse(store.m.get(DEVICE_KEY)!)).toEqual({ id: a, at: 1_000_000 })
  })

  it('rotates after 30 days (new id, new creation time)', () => {
    const store = memoryStore()
    const a = getDeviceId(store, 0)
    const b = getDeviceId(store, 30 * DAY + 1)
    expect(b).not.toBe(a)
    expect(b).toMatch(UUID)
    expect(JSON.parse(store.m.get(DEVICE_KEY)!).at).toBe(30 * DAY + 1)
    expect(getDeviceId(store, 30 * DAY + 2)).toBe(b)
  })

  it('rotates when the clock went backwards or the record is damaged', () => {
    const store = memoryStore()
    const a = getDeviceId(store, 10 * DAY)
    expect(getDeviceId(store, 5 * DAY)).not.toBe(a)
    store.m.set(DEVICE_KEY, '{not json')
    expect(getDeviceId(store, 6 * DAY)).toMatch(UUID)
    store.m.set(DEVICE_KEY, JSON.stringify({ id: 'Ana Popescu', at: 6 * DAY }))
    expect(getDeviceId(store, 6 * DAY)).toMatch(UUID)
  })

  it('works without storage (a fresh id per call, nothing thrown)', () => {
    expect(getDeviceId(null, 1)).toMatch(UUID)
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') }, removeItem: () => { throw new Error('denied') } }
    expect(getDeviceId(broken, 1)).toMatch(UUID)
    expect(() => clearDeviceId(broken)).not.toThrow()
  })

  it('ids are random: 200 of them are all different, and the fallback is a uuid too', () => {
    expect(new Set(Array.from({ length: 200 }, randomUuid)).size).toBe(200)
    const real = globalThis.crypto
    vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real) })
    expect(randomUuid()).toMatch(UUID)
    vi.unstubAllGlobals()
  })

  it('clearDeviceId forgets it', () => {
    const store = memoryStore()
    getDeviceId(store, 1)
    clearDeviceId(store)
    expect(store.m.has(DEVICE_KEY)).toBe(false)
  })
})

describe('consent: on by default, off for GPC / DNT, the person decides', () => {
  it('is on when nothing was chosen and the browser sends no signal', () => {
    expect(telemetryEnabled(undefined, false)).toBe(true)
  })
  it('defaults OFF with Global Privacy Control or Do Not Track', () => {
    expect(privacySignal({ globalPrivacyControl: true })).toBe(true)
    expect(privacySignal({ doNotTrack: '1' })).toBe(true)
    expect(privacySignal({ msDoNotTrack: '1' })).toBe(true)
    expect(privacySignal({ doNotTrack: '0' })).toBe(false)
    expect(privacySignal({})).toBe(false)
    expect(telemetryEnabled(undefined, true)).toBe(false)
  })
  it('a choice in Settings always wins over the default', () => {
    expect(telemetryEnabled(true, true)).toBe(true)
    expect(telemetryEnabled(false, false)).toBe(false)
  })
})

describe('environment: coarse families only', () => {
  const UAS = {
    androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    samsung: 'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.0.0 Mobile/15E148 Safari/604.1',
    ipadMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    winEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0',
    winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0',
    linuxChrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    cros: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  }
  it('operating system family', () => {
    expect(osFamily(UAS.androidChrome)).toBe('android')
    expect(osFamily(UAS.iphone)).toBe('ios')
    expect(osFamily(UAS.ipadMac, 5)).toBe('ios')
    expect(osFamily(UAS.macSafari, 0)).toBe('macos')
    expect(osFamily(UAS.winEdge)).toBe('windows')
    expect(osFamily(UAS.linuxChrome)).toBe('linux')
    expect(osFamily(UAS.cros)).toBe('chromeos')
    expect(osFamily('SomeBot/1.0')).toBe('other')
    expect(osFamily('')).toBe('other')
  })
  it('browser family', () => {
    expect(browserFamily(UAS.androidChrome)).toBe('chrome')
    expect(browserFamily(UAS.samsung)).toBe('samsung')
    expect(browserFamily(UAS.iphone)).toBe('safari')
    expect(browserFamily(UAS.iphoneChrome)).toBe('chrome')
    expect(browserFamily(UAS.winEdge)).toBe('edge')
    expect(browserFamily(UAS.winFirefox)).toBe('firefox')
    expect(browserFamily(UAS.macSafari)).toBe('safari')
    expect(browserFamily('Mozilla/5.0 OPR/110')).toBe('other')
    expect(browserFamily('')).toBe('other')
  })
  it('device class from viewport and pointer', () => {
    expect(deviceClass(390, 844, true, UAS.iphone)).toBe('phone')
    expect(deviceClass(844, 390, true, UAS.iphone)).toBe('phone') // landscape phone
    expect(deviceClass(820, 1180, true, UAS.ipadMac)).toBe('tablet')
    expect(deviceClass(1280, 800, true, UAS.androidChrome)).toBe('tablet')
    expect(deviceClass(1920, 1080, false, UAS.winEdge)).toBe('desktop')
    expect(deviceClass(500, 800, false, UAS.winEdge)).toBe('desktop') // a narrow desktop window is not a phone
    expect(deviceClass(1920, 1080, true, '')).toBe('desktop')
  })
  it('country from the time zone only', () => {
    expect(countryFromTimeZone('Europe/Bucharest')).toBe('RO')
    expect(countryFromTimeZone('Europe/Chisinau')).toBe('MD')
    expect(countryFromTimeZone('Europe/Rome')).toBe('IT')
    expect(countryFromTimeZone('Europe/Tallinn')).toBe('Europe')
    expect(countryFromTimeZone('Asia/Tokyo')).toBe('Asia')
    expect(countryFromTimeZone('America/Argentina/Buenos_Aires')).toBe('America')
    expect(countryFromTimeZone('UTC')).toBe('other')
    expect(countryFromTimeZone('')).toBe('other')
    expect(countryFromTimeZone(undefined)).toBe('other')
    expect(countryFromTimeZone('Mars/Olympus')).toBe('other')
  })
})

describe('session: splitting and time on page', () => {
  it('counts time on a page only while the tab is visible', () => {
    const s = newSession('s1', 0)
    setRoute(s, '/', 0)
    setVisible(s, false, 10_000) // hidden after 10 s
    setVisible(s, true, 10 * MIN) // back much later: the hidden minutes do not count
    setRoute(s, '/learn', 10 * MIN + 5_000)
    const c = cut(s, 10 * MIN + 15_000)
    expect(c.pv.map((p) => [p.route, p.sec, p.cont])).toEqual([['/', 15, false], ['/learn', 10, false]]) // 10 s + 5 s visible; the 10 hidden minutes do not count
  })

  it('stops counting when the person is idle for more than the grace period (5 min)', () => {
    const s = newSession('s1', 0)
    setRoute(s, '/learn/mission/mat', 0)
    // no interaction at all for 20 minutes while the tab stays visible
    const c = cut(s, 20 * MIN)
    expect(c.pv[0].sec).toBe(TIMING.graceMs / 1000)
    // an interaction keeps it going
    const s2 = newSession('s2', 0)
    setRoute(s2, '/learn', 0)
    for (let t = 2 * MIN; t <= 20 * MIN; t += 2 * MIN) touch(s2, t)
    expect(cut(s2, 20 * MIN).pv[0].sec).toBe(20 * 60)
  })

  it('a repeat of the same pattern is not a new view, and untracked pages are not reported', () => {
    const s = newSession('s1', 0)
    setRoute(s, '/learn', 0)
    setRoute(s, '/learn', 5_000)
    setRoute(s, null, 8_000) // /admin or /dev
    setRoute(s, '/', 20_000)
    const c = cut(s, 30_000)
    expect(c.pv.map((p) => p.route)).toEqual(['/learn', '/'])
  })

  it('a cut hands over what happened so far and the open page continues as a continuation', () => {
    const s = newSession('s1', 1_000)
    setRoute(s, '/game', 1_000)
    const first = cut(s, 31_000)
    expect(first.pv).toEqual([{ route: '/game', at: 0, sec: 30, cont: false }])
    const second = cut(s, 61_000)
    expect(second.pv).toEqual([{ route: '/game', at: 30, sec: 30, cont: true }])
    expect(cut(s, 61_000).pv).toEqual([]) // nothing new
  })

  it('offsets are seconds after the session start; games remember when they began', () => {
    const s = newSession('s1', 100_000)
    setRoute(s, '/game', 100_000)
    addGame(s, { type: 'race', variant: '', theme: '', ctx: 'solo', pace: 'race', players: 1, answered: 10, pct: 70, sec: 40, ok: true, skills: [] }, 160_000)
    addEvent(s, { kind: 'practice', a: 'mat', b: '90', c: '' }, 170_000)
    const c = cut(s, 170_000)
    expect(c.gm[0].at).toBe(20) // began 40 s before its end at +60 s
    expect(c.ev[0].at).toBe(70)
    expect(c.t1).toBe(170_000)
  })

  it('a session is over after 30 minutes hidden or idle, or after 12 hours', () => {
    const hidden = newSession('h', 0)
    setRoute(hidden, '/', 0)
    setVisible(hidden, false, 5 * MIN)
    expect(expired(hidden, 5 * MIN + 29 * MIN)).toBe(false)
    expect(expired(hidden, 5 * MIN + 31 * MIN)).toBe(true)
    const idle = newSession('i', 0)
    expect(expired(idle, 29 * MIN)).toBe(false)
    touch(idle, 29 * MIN)
    expect(expired(idle, 58 * MIN)).toBe(false)
    expect(expired(idle, 60 * MIN)).toBe(true)
    const long = newSession('l', 0)
    for (let t = 0; t <= 13 * 60; t += 10) touch(long, t * MIN)
    expect(expired(long, 12 * 3_600_000 + 1)).toBe(true)
  })

  it('hiding and showing again is cheap and idempotent', () => {
    const s = newSession('s1', 0)
    setRoute(s, '/', 0)
    setVisible(s, true, 1_000) // already visible: nothing
    setVisible(s, false, 2_000)
    setVisible(s, false, 3_000) // already hidden: nothing
    accrue(s, 50_000)
    expect(s.routeMs).toBe(2_000)
  })
})

describe('buffer caps', () => {
  const doc = (n: number, items = 5, t1 = 1_000_000): WireDoc => ({
    ...header({ n, t1 }), pv: '/,0,1,0;'.repeat(items), gm: '', ev: '',
  })

  it('keeps at most 200 list items: the oldest documents go first', () => {
    const docs = Array.from({ length: 50 }, (_, i) => doc(i, 5)) // 250 items
    const out = capBuffer(docs, 1_000_000)
    expect(out.reduce((n, d) => n + itemCount(d), 0)).toBeLessThanOrEqual(BUFFER_CAPS.maxItems)
    expect(out[out.length - 1].n).toBe(49)
    expect(out[0].n).toBeGreaterThan(0)
  })

  it('keeps at most 100 KB', () => {
    const fat = (n: number): WireDoc => ({ ...doc(n, 1), b: 'x'.repeat(10), pv: ('/' + 'a'.repeat(60) + ',0,1,0;').repeat(50) })
    const out = capBuffer(Array.from({ length: 80 }, (_, i) => fat(i)), 1_000_000)
    expect(JSON.stringify(out).length).toBeLessThanOrEqual(BUFFER_CAPS.maxBytes)
    expect(out.length).toBeGreaterThan(0)
  })

  it('drops documents older than 30 days', () => {
    const now = 100 * DAY
    const out = capBuffer([doc(0, 1, now - 31 * DAY), doc(1, 1, now - DAY)], now)
    expect(out.map((d) => d.n)).toEqual([1])
  })

  it('persists, reloads, ignores junk, and clears', () => {
    const store = memoryStore()
    saveBuffer(store, [doc(0), doc(1)])
    expect(loadBuffer(store).map((d) => d.n)).toEqual([0, 1])
    store.m.set(BUFFER_KEY, '{"a":1}')
    expect(loadBuffer(store)).toEqual([])
    store.m.set(BUFFER_KEY, JSON.stringify([{ nope: 1 }, doc(2)]))
    expect(loadBuffer(store).map((d) => d.n)).toEqual([2])
    store.m.set(BUFFER_KEY, 'garbage')
    expect(loadBuffer(store)).toEqual([])
    saveBuffer(store, [doc(3)])
    clearBuffer(store)
    expect(store.m.has(BUFFER_KEY)).toBe(false)
    saveBuffer(store, []) // an empty buffer removes the key
    expect(store.m.has(BUFFER_KEY)).toBe(false)
    expect(() => saveBuffer(null, [doc(0)])).not.toThrow()
  })
})

describe('wire format', () => {
  it('only the characters A-Za-z0-9_.:/+- survive: no sentence can be smuggled through', () => {
    expect(token('Ana Popescu')).toBe('Ana_Popescu')
    expect(token('ion@example.com')).toBe('ion_example.com')
    expect(token('a,b;c')).toBe('a_b_c')
    expect(token('Ștefan')).toBe('_tefan')
    expect(token('x'.repeat(100))).toHaveLength(LIMITS.tokenChars)
    expect(token('/learn/report/mat', LIMITS.routeChars)).toBe('/learn/report/mat')
    expect(token(undefined)).toBe('')
    expect(token(null)).toBe('')
    expect(token(42)).toBe('42')
  })

  it('round-trips page views, games and events', () => {
    const pv: PageSeg[] = [{ route: '/practice/mat.add.nocarry.20', at: 3, sec: 41, cont: false }, { route: '/', at: 50, sec: 2, cont: true }]
    expect(unpackPages(pv.map(packPage).join(''))).toEqual(pv)
    const g = game({ type: 'memory', variant: 'timer', theme: 'animals', pace: '', pct: -1, ok: false, skills: ['a.b', 'c.d'] })
    expect(unpackGames(packGame(g))).toEqual([g])
    const ev: EventRec = { kind: 'eval_done', a: 'mat', b: '3', c: 'near', at: 99 }
    expect(unpackEvents(packEvent(ev))).toEqual([ev])
  })

  it('clamps numbers and keeps at most 3 skills per game', () => {
    const g = game({ answered: 1e9, pct: 1234, sec: -5, players: 500, skills: ['a.b', 'c.d', 'e.f', 'g.h'] })
    const [back] = unpackGames(packGame(g))
    expect(back.answered).toBe(9999)
    expect(back.pct).toBe(100)
    expect(back.sec).toBe(0)
    expect(back.players).toBe(99)
    expect(back.skills).toHaveLength(LIMITS.gameSkills)
  })

  it('splits a flush into documents that respect the item limits, numbering them on', () => {
    const pv = Array.from({ length: 120 }, (_, i) => ({ route: '/learn', at: i, sec: 1, cont: false }))
    const gm = Array.from({ length: 65 }, () => game())
    const ev = Array.from({ length: 101 }, (_, i) => ({ kind: 'err' as const, a: 'TypeError', b: '/game', c: '', at: i }))
    const docs = packChunks(header({ n: 4 }), pv, gm, ev)
    expect(docs.map((d) => d.n)).toEqual(docs.map((_, i) => 4 + i))
    for (const d of docs) {
      expect(itemCount({ pv: d.pv, gm: '', ev: '' })).toBeLessThanOrEqual(LIMITS.pvItems)
      expect(itemCount({ pv: '', gm: d.gm, ev: '' })).toBeLessThanOrEqual(LIMITS.gmItems)
      expect(itemCount({ pv: '', gm: '', ev: d.ev })).toBeLessThanOrEqual(LIMITS.evItems)
      expect(d.pv.length).toBeLessThanOrEqual(LIMITS.pvChars)
      expect(d.gm.length).toBeLessThanOrEqual(LIMITS.gmChars)
      expect(d.ev.length).toBeLessThanOrEqual(LIMITS.evChars)
    }
    const all = docs.map((d) => ({ pv: unpackPages(d.pv), gm: unpackGames(d.gm), ev: unpackEvents(d.ev) }))
    expect(all.flatMap((d) => d.pv)).toHaveLength(120)
    expect(all.flatMap((d) => d.gm)).toHaveLength(65)
    expect(all.flatMap((d) => d.ev)).toHaveLength(101)
    expect(packChunks(header(), [], [], [])).toEqual([])
  })

  it('decodeDoc survives garbage from the database', () => {
    const d = decodeDoc({ v: 1, pv: 12 as unknown as string, os: 'beos' as 'other', gm: 'zzz;' })
    expect(d.os).toBe('other')
    expect(d.pv).toEqual([])
    expect(d.gm).toHaveLength(1)
    expect(decodeDoc({}).dc).toBe('desktop')
    expect(decodeDoc({ ev: 'bogus,a,b,c,1;err,x,/,,2;' }).ev.map((e) => e.kind)).toEqual(['err'])
  })

  it('every packed list matches the regular expressions firestore.rules enforces', () => {
    const rules = readFileSync('firestore.rules', 'utf8')
    const block = rules.slice(rules.indexOf('match /telemetry/{docId}'), rules.indexOf('// ===== Usage telemetry (end)'))
    const re = (field: string) => {
      const m = block.match(new RegExp(`d\\.${field}\\.matches\\('([^']+)'\\)`))
      expect(m, field).not.toBeNull()
      return new RegExp(m![1])
    }
    const rpv = re('pv'); const rgm = re('gm'); const rev = re('ev')
    const docs = packChunks(
      header(),
      Array.from({ length: 50 }, (_, i) => ({ route: '/learn/report/mat', at: i, sec: 3, cont: i % 2 === 0 })),
      Array.from({ length: 30 }, () => game({ skills: ['mat.add.nocarry.20', 'rom.syl.count.1'] })),
      Array.from({ length: 50 }, () => ({ kind: 'err' as const, a: 'Weird Name; drop', b: '/x y', c: 'ș', at: 1 })),
    )
    expect(docs).toHaveLength(1)
    expect(docs[0].pv).toMatch(rpv)
    expect(docs[0].gm).toMatch(rgm)
    expect(docs[0].ev).toMatch(rev)
    // and the rule rejects what the client never produces
    expect('hello world;').not.toMatch(rpv)
    expect('/,0,1,0;'.repeat(51)).not.toMatch(rpv)
    expect('/,0,1,0;'.repeat(31)).not.toMatch(rgm)
    expect('err,a,,,1;'.repeat(51)).not.toMatch(rev)
  })

  it('the document id is session id + chunk number', () => {
    const h = header({ n: 7 })
    expect(docId(h)).toBe(`${h.s}_7`)
  })
})

describe('REST payload', () => {
  const doc: WireDoc = { ...header({ n: 2 }), pv: '/,0,5,0;', gm: '', ev: '' }

  it('is a :commit of one create with the server timestamp, typed Firestore values and no extras', () => {
    expect(commitUrl('proj-1', 'KEY 1')).toBe('https://firestore.googleapis.com/v1/projects/proj-1/databases/(default)/documents:commit?key=KEY%201')
    const body = commitBody('proj-1', doc) as { writes: Array<Record<string, any>> }
    expect(body.writes).toHaveLength(1)
    const w = body.writes[0]
    expect(w.update.name).toBe(`projects/proj-1/databases/(default)/documents/telemetry/${doc.s}_2`)
    expect(w.currentDocument).toEqual({ exists: false })
    expect(w.updateTransforms).toEqual([{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }])
    const f = w.update.fields
    expect(Object.keys(f).sort()).toEqual(['b', 'br', 'cc', 'd', 'dc', 'ev', 'g', 'gm', 'l', 'n', 'os', 'pa', 'pv', 'pwa', 's', 't0', 't1', 'ta', 'v'])
    expect(f.v).toEqual({ integerValue: '1' })
    expect(f.n).toEqual({ integerValue: '2' })
    expect(f.pwa).toEqual({ booleanValue: false })
    expect(f.d).toEqual({ stringValue: doc.d })
    expect(f.pv).toEqual({ stringValue: '/,0,5,0;' })
    expect(f.g).toEqual({ integerValue: '3' })
  })

  it('sends one POST with keepalive when asked, no cookies, no referrer', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }))
    const r = await sendDoc(fetchFn as unknown as typeof fetch, { projectId: 'p', apiKey: 'k' }, doc, true)
    expect(r).toBe('sent')
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(commitUrl('p', 'k'))
    expect(init.method).toBe('POST')
    expect(init.keepalive).toBe(true)
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect(JSON.parse(init.body as string)).toEqual(commitBody('p', doc))
  })

  it.each([
    [200, 'sent'], [409, 'sent'], [403, 'drop'], [400, 'drop'], [404, 'drop'],
    [429, 'retry'], [500, 'retry'], [503, 'retry'], [408, 'retry'],
  ])('status %i -> %s', async (status, expected) => {
    const fetchFn = vi.fn(async () => new Response('', { status }))
    expect(await sendDoc(fetchFn as unknown as typeof fetch, { projectId: 'p', apiKey: 'k' }, doc)).toBe(expected)
  })

  it('a network error is a retry, never an exception', async () => {
    const fetchFn = vi.fn(async () => { throw new TypeError('Failed to fetch') })
    expect(await sendDoc(fetchFn as unknown as typeof fetch, { projectId: 'p', apiKey: 'k' }, doc)).toBe('retry')
  })

  it('sendAll goes one by one, oldest first, and stops at the first failure', async () => {
    const docs = [0, 1, 2, 3].map((n) => ({ ...doc, n }))
    const order: number[] = []
    let inFlight = 0
    let maxInFlight = 0
    const fetchFn = vi.fn(async (_u: string, init: RequestInit) => {
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight)
      const n = JSON.parse(init.body as string).writes[0].update.fields.n.integerValue
      order.push(Number(n))
      await Promise.resolve()
      inFlight--
      return new Response('', { status: n === '2' ? 500 : 200 })
    })
    const round = await sendAll(fetchFn as unknown as typeof fetch, { projectId: 'p', apiKey: 'k' }, docs)
    expect(order).toEqual([0, 1, 2])
    expect(maxInFlight).toBe(1)
    expect(round.left.map((d) => d.n)).toEqual([2, 3])
    expect(round.failed).toBe(true)
  })

  it('a refused document is dropped so it cannot block the queue, but the round still backs off', async () => {
    const docs = [0, 1].map((n) => ({ ...doc, n }))
    const fetchFn = vi.fn(async () => new Response('', { status: 403 }))
    const round = await sendAll(fetchFn as unknown as typeof fetch, { projectId: 'p', apiKey: 'k' }, docs)
    expect(round.left.map((d) => d.n)).toEqual([1])
    expect(round.failed).toBe(true)
  })

  it('exponential backoff: 30 s, 1 min, 2 min ... capped at 1 hour', () => {
    expect([0, 1, 2, 3, 4].map(backoffMs)).toEqual([0, 30_000, 60_000, 120_000, 240_000])
    expect(backoffMs(20)).toBe(3_600_000)
  })
})
