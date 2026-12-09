import { describe, expect, it } from 'vitest'
import { accessLog, aggregate, dayKey, mergeSessions, shortId, toCsv } from '@/telemetry/aggregate'
import { makeFixtureDocs } from '@/telemetry/dev/fixtures'
import type { EventRec, GameRec, PageSeg, TelemetryDoc } from '@/telemetry/types'

const DAY = 86_400_000
const HOUR = 3_600_000
/** Monday 2026-12-07 00:00 UTC */
const MON = Date.UTC(2026, 11, 7)

function doc(over: Partial<TelemetryDoc> & { pv?: PageSeg[]; gm?: GameRec[]; ev?: EventRec[] } = {}): TelemetryDoc {
  return {
    v: 1, d: 'aaaaaaaa-0000-4000-8000-000000000001', s: 's1', n: 0, t0: MON + 10 * HOUR, t1: MON + 10 * HOUR + 120_000,
    b: '2026-12-09 10:30', l: 'ro', dc: 'phone', os: 'android', br: 'chrome', pwa: false, cc: 'RO', g: 3, pa: false, ta: false,
    pv: [], gm: [], ev: [], ...over,
  }
}
const page = (route: string, at: number, sec: number, cont = false): PageSeg => ({ route, at, sec, cont })
const game = (over: Partial<GameRec> = {}): GameRec => ({
  type: 'race', variant: '', theme: '', ctx: 'solo', pace: 'race', players: 1, answered: 10, pct: 80, sec: 60, ok: true, at: 5, skills: [], ...over,
})
const ev = (kind: EventRec['kind'], a = '', b = '', c = '', at = 1): EventRec => ({ kind, a, b, c, at })

const A = 'aaaaaaaa-0000-4000-8000-000000000001'
const B = 'bbbbbbbb-0000-4000-8000-000000000002'
const C = 'cccccccc-0000-4000-8000-000000000003'

/** Period: Mon 7 .. Wed 9 Dec (3 days). Device C was already seen on 30 Nov (returning). */
const FROM = MON
const TO = MON + 3 * DAY

const docs: TelemetryDoc[] = [
  // device A: Monday 10:00, 120 s, PWA, two chunks of one session
  doc({ s: 'sA1', n: 0, d: A, pwa: true, pv: [page('/', 0, 20), page('/game', 20, 40)], gm: [game({ type: 'race', skills: ['mat.add.nocarry.20'] })], ev: [ev('practice', 'mat', '90')] }),
  doc({ s: 'sA1', n: 1, d: A, pwa: true, t0: MON + 10 * HOUR, t1: MON + 10 * HOUR + 180_000, pv: [page('/game', 60, 30, true), page('/learn', 90, 10)] }),
  // device A again on Tuesday 10:00 (returns after 1 day)
  doc({ s: 'sA2', d: A, pwa: true, t0: MON + DAY + 10 * HOUR, t1: MON + DAY + 10 * HOUR + 60_000, pv: [page('/', 0, 30)], gm: [game({ type: 'memory', variant: 'timer', theme: 'animals', pct: -1, ok: false, sec: 20 })] }),
  // device B: Tuesday 18:00, English, iPad, no profile, an error and an evaluation
  doc({
    s: 'sB1', d: B, t0: MON + DAY + 18 * HOUR, t1: MON + DAY + 18 * HOUR + 300_000, l: 'en', dc: 'tablet', os: 'ios', br: 'safari', g: -1, cc: 'MD',
    pv: [page('/', 0, 10), page('/learn/check/mat', 10, 200), page('/learn/report/mat', 210, 60)],
    ev: [ev('eval_start', 'mat', '3'), ev('eval_done', 'mat', '3', 'near'), ev('err', 'TypeError', '/learn/check/mat'), ev('daily_bit', 'mat', 'practice'), ev('exam', 'en2', '70-89')],
  }),
  // device C: seen on 30 Nov (before the period) and on Wednesday
  doc({ s: 'sC0', d: C, t0: Date.UTC(2026, 10, 30, 12), t1: Date.UTC(2026, 10, 30, 12) + 60_000, pv: [page('/', 0, 5)] }),
  doc({ s: 'sC1', d: C, t0: MON + 2 * DAY + 9 * HOUR, t1: MON + 2 * DAY + 9 * HOUR + 600_000, dc: 'desktop', os: 'windows', br: 'chrome', cc: 'Europe', g: 5,
    pv: [page('/', 0, 5), page('/settings', 5, 595)], gm: [game({ type: 'calc', ctx: 'duel', pct: 60, sec: 100 }), game({ type: 'race', pct: 100, sec: 20, skills: ['mat.add.nocarry.20', 'rom.syl.count.1'] })] }),
]

describe('mergeSessions', () => {
  const sessions = mergeSessions(docs)

  it('glues the chunks of a session together and glues a continued page view back into one', () => {
    const a1 = sessions.find((s) => s.id === 'sA1')!
    expect(a1.chunks).toBe(2)
    expect(a1.visits.map((v) => [v.route, v.sec])).toEqual([['/', 20], ['/game', 70], ['/learn', 10]])
    expect(a1.t1 - a1.t0).toBe(180_000)
    expect(a1.durSec).toBe(180)
    expect(a1.games).toHaveLength(1)
    expect(a1.events).toHaveLength(1)
  })

  it('ignores a duplicate chunk and orders sessions newest first', () => {
    const merged = mergeSessions([...docs, docs[0]])
    expect(merged.find((s) => s.id === 'sA1')!.visits).toHaveLength(3)
    expect(merged.map((s) => s.t0)).toEqual([...merged.map((s) => s.t0)].sort((x, y) => y - x))
  })

  it('does not merge a continuation into a different page', () => {
    const [s] = mergeSessions([doc({ pv: [page('/a', 0, 5), page('/b', 5, 5, true)] })])
    expect(s.visits.map((v) => v.route)).toEqual(['/a', '/b'])
  })

  it('skips documents without a session id', () => {
    expect(mergeSessions([doc({ s: '' })])).toEqual([])
  })
})

describe('aggregate: KPIs on fixture data', () => {
  const stats = aggregate(mergeSessions(docs), { from: FROM, to: TO })

  it('counts devices, new vs returning, sessions, lengths, pages, PWA share, errors', () => {
    const k = stats.kpis
    expect(k.devices).toBe(3)
    expect(k.sessions).toBe(4) // sA1, sA2, sB1, sC1 (sC0 is before the period)
    expect(k.newDevices).toBe(2) // A and B were first seen inside the period, C on 30 Nov
    expect(k.returningDevices).toBe(1)
    expect(k.avgSessionSec).toBeCloseTo((180 + 60 + 300 + 600) / 4)
    expect(k.medianSessionSec).toBe((180 + 300) / 2)
    expect(k.avgPagesPerSession).toBeCloseTo((3 + 1 + 3 + 2) / 4)
    expect(k.pwaShare).toBeCloseTo(100 / 3) // only A has an installed app
    expect(k.errors).toBe(1)
    expect(k.gamesPlayed).toBe(4)
  })

  it('daily devices and sessions (one row per day of the period, empty days included)', () => {
    expect(stats.daily).toEqual([
      { day: '2026-12-07', devices: 1, sessions: 1 },
      { day: '2026-12-08', devices: 2, sessions: 2 },
      { day: '2026-12-09', devices: 1, sessions: 1 },
    ])
  })

  it('pages: views, total and average time, exits', () => {
    const p = Object.fromEntries(stats.pages.map((r) => [r.route, r]))
    expect(p['/'].views).toBe(4)
    expect(p['/'].totalSec).toBe(20 + 30 + 10 + 5)
    expect(p['/'].avgSec).toBeCloseTo(65 / 4)
    expect(p['/game'].views).toBe(1)
    expect(p['/game'].totalSec).toBe(70)
    expect(p['/learn/report/mat'].exits).toBe(1)
    expect(p['/settings'].exits).toBe(1)
    expect(p['/'].exits).toBe(1) // sA2 ends on "/"
    expect(stats.pages[0].route).toBe('/') // most viewed first
  })

  it('games per type and context, memory variants and themes, top skills', () => {
    const race = stats.games.byTypeContext.find((g) => g.type === 'race' && g.ctx === 'solo')!
    expect(race).toMatchObject({ plays: 2, finishedPct: 100 })
    expect(race.avgCorrect).toBeCloseTo(90)
    const mem = stats.games.byTypeContext.find((g) => g.type === 'memory')!
    expect(mem).toMatchObject({ plays: 1, finishedPct: 0, avgCorrect: null })
    expect(stats.games.byTypeContext.find((g) => g.type === 'calc' && g.ctx === 'duel')!.avgCorrect).toBe(60)
    expect(stats.games.memoryVariants).toEqual([{ key: 'timer', count: 1 }])
    expect(stats.games.memoryThemes).toEqual([{ key: 'animals', count: 1 }])
    expect(stats.games.topSkills[0]).toEqual({ key: 'mat.add.nocarry.20', count: 2 })
  })

  it('learning events', () => {
    const l = stats.learning
    expect(l.evaluations).toEqual([{ subject: 'mat', grade: '3', started: 1, completed: 1 }])
    expect(l.verdicts).toEqual([{ key: 'near', count: 1 }])
    expect(l.dailyBitsBySubject).toEqual([{ key: 'mat', count: 1 }])
    expect(l.dailyBitsByKind).toEqual([{ key: 'practice', count: 1 }])
    expect(l.practice).toEqual([{ subject: 'mat', sessions: 1, avgCorrect: 90 }])
    expect(l.exams).toEqual([{ exam: 'en2', band: '70-89', count: 1 }])
    expect(stats.errorsByName).toEqual([{ key: 'TypeError', count: 1 }])
    expect(stats.errorsByRoute).toEqual([{ key: '/learn/check/mat', count: 1 }])
  })

  it('breakdowns count unique devices and sessions', () => {
    const b = stats.breakdowns
    expect(b.deviceClass).toEqual(expect.arrayContaining([{ key: 'phone', devices: 1, sessions: 2 }, { key: 'tablet', devices: 1, sessions: 1 }, { key: 'desktop', devices: 1, sessions: 1 }]))
    expect(b.os.map((r) => r.key).sort()).toEqual(['android', 'ios', 'windows'])
    expect(b.language).toEqual(expect.arrayContaining([{ key: 'en', devices: 1, sessions: 1 }]))
    expect(b.country.map((r) => r.key).sort()).toEqual(['Europe', 'MD', 'RO'])
    expect(b.grade.map((r) => r.key).sort()).toEqual(['3', '5', 'none'])
    expect(b.build).toEqual([{ key: '2026-12-09 10:30', devices: 3, sessions: 4 }])
  })

  it('retention: devices that are new in the period and came back', () => {
    // A and B are new; A came back on day +1 (B did not). Day 7 cannot be judged yet (the data ends 2 days later).
    expect(stats.retention[0]).toMatchObject({ afterDays: 1, cohort: 2, returned: 1, pct: 50 })
    expect(stats.retention[1]).toMatchObject({ afterDays: 7, cohort: 0, returned: 0 })
  })

  it('peak hours: sessions per weekday x hour of the first visit', () => {
    expect(stats.heatmap).toHaveLength(7)
    expect(stats.heatmap[0]).toHaveLength(24)
    expect(stats.heatmap[0][10]).toBe(1) // Monday 10:00
    expect(stats.heatmap[1][10]).toBe(1) // Tuesday 10:00
    expect(stats.heatmap[1][18]).toBe(1) // Tuesday 18:00
    expect(stats.heatmap[2][9]).toBe(1) // Wednesday 09:00
    expect(stats.heatmap.flat().reduce((a, b) => a + b, 0)).toBe(4)
  })

  it('uses the caller\'s time zone offset for days and hours', () => {
    const east = aggregate(mergeSessions(docs), { from: FROM, to: TO, offsetMin: 180 }) // UTC+3
    expect(east.heatmap[0][13]).toBe(1)
    expect(dayKey(MON + 22 * HOUR, 180)).toBe('2026-12-08')
  })

  it('an empty period gives zeros, not NaN', () => {
    const none = aggregate([], { from: FROM, to: TO })
    expect(none.kpis).toMatchObject({ devices: 0, sessions: 0, avgSessionSec: 0, medianSessionSec: 0, avgPagesPerSession: 0, pwaShare: 0, errors: 0 })
    expect(none.daily).toHaveLength(3)
    expect(JSON.stringify(none)).not.toContain('null,null')
    expect(Number.isNaN(none.kpis.avgPagesPerSession)).toBe(false)
  })
})

describe('access log', () => {
  const sessions = mergeSessions(docs)
  it('lists the latest sessions first and filters by device', () => {
    const all = accessLog(sessions)
    expect(all[0].t0).toBeGreaterThanOrEqual(all[1].t0)
    expect(accessLog(sessions, { device: A }).map((s) => s.id).sort()).toEqual(['sA1', 'sA2'])
    expect(accessLog(sessions, { limit: 2 })).toHaveLength(2)
    expect(accessLog(sessions, { device: 'nope' })).toEqual([])
  })
  it('shows the first 6 characters of the device id', () => {
    expect(shortId(A)).toBe('aaaaaa')
  })
})

describe('CSV export', () => {
  it('writes sections in long format with escaping', () => {
    const csv = toCsv(aggregate(mergeSessions(docs), { from: FROM, to: TO }))
    const lines = csv.trim().split('\n')
    expect(lines[0]).toBe('section,label,metric,value')
    expect(lines).toContain('kpi,,devices,3')
    expect(lines).toContain('daily,2026-12-08,sessions,2')
    expect(lines).toContain('pages,/game,views,1')
    expect(lines).toContain('games,race/solo,plays,2')
    expect(lines).toContain('verdicts,near,count,1')
    expect(lines).toContain('retention,day1,pct,50')
    expect(lines.every((l) => l.split(',').length >= 4)).toBe(true)
  })
  it('quotes values with a comma or a quote', () => {
    const stats = aggregate(mergeSessions([doc({ pv: [page('/a,b', 0, 1)] })]), { from: FROM, to: TO })
    expect(toCsv(stats)).toContain('pages,"/a,b",views,1')
  })
})

describe('fixture generator (admin dev page)', () => {
  it('is deterministic and produces a believable period', () => {
    const now = Date.UTC(2026, 11, 9, 14)
    const a = makeFixtureDocs({ now })
    const b = makeFixtureDocs({ now })
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(a.length).toBeGreaterThan(50)
    const stats = aggregate(mergeSessions(a), { from: now - 7 * DAY, to: now + 60_000, offsetMin: 120 })
    expect(stats.kpis.devices).toBeGreaterThan(5)
    expect(stats.kpis.sessions).toBeGreaterThan(stats.kpis.devices - 1)
    expect(stats.games.byTypeContext.length).toBeGreaterThan(2)
    expect(stats.pages.length).toBeGreaterThan(5)
  })
})
