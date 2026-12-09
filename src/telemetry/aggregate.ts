/**
 * Admin usage statistics: pure aggregation of decoded telemetry documents (no Firebase, no React).
 * `mergeSessions` glues the chunks of one session together; `aggregate` computes everything the "Statistici de
 * utilizare" section shows; `toCsv` exports it. Day / hour / weekday use the offset given by the caller (minutes
 * east of UTC), so the numbers are the same in every test environment.
 */
import type { EventRec, GameRec, TelemetryDoc } from './types'

const DAY = 86_400_000

export interface Visit {
  route: string
  /** epoch ms when the visit began */
  at: number
  sec: number
}

export interface Session {
  id: string
  device: string
  t0: number
  t1: number
  durSec: number
  os: string
  br: string
  dc: string
  lang: string
  cc: string
  grade: number
  pwa: boolean
  parent: boolean
  teacher: boolean
  build: string
  chunks: number
  visits: Visit[]
  games: (GameRec & { atMs: number })[]
  events: (EventRec & { atMs: number })[]
}

/** Group documents by session (dedupe by chunk), order the chunks, glue page-view continuations together */
export function mergeSessions(docs: TelemetryDoc[]): Session[] {
  const bySession = new Map<string, Map<number, TelemetryDoc>>()
  for (const d of docs) {
    if (!d.s) continue
    let chunks = bySession.get(d.s)
    if (!chunks) bySession.set(d.s, (chunks = new Map()))
    chunks.set(d.n, d)
  }
  const out: Session[] = []
  for (const [id, chunkMap] of bySession) {
    const chunks = [...chunkMap.values()].sort((a, b) => a.n - b.n)
    const last = chunks[chunks.length - 1]
    const t0 = Math.min(...chunks.map((c) => c.t0))
    const t1 = Math.max(...chunks.map((c) => c.t1))
    const visits: Visit[] = []
    const games: Session['games'] = []
    const events: Session['events'] = []
    for (const c of chunks) {
      for (const p of c.pv) {
        const prev = visits[visits.length - 1]
        if (p.cont && prev && prev.route === p.route) prev.sec += p.sec
        else visits.push({ route: p.route, at: c.t0 + p.at * 1000, sec: p.sec })
      }
      for (const g of c.gm) games.push({ ...g, atMs: c.t0 + g.at * 1000 })
      for (const e of c.ev) events.push({ ...e, atMs: c.t0 + e.at * 1000 })
    }
    out.push({
      id, device: last.d, t0, t1, durSec: Math.max(0, Math.round((t1 - t0) / 1000)),
      os: last.os, br: last.br, dc: last.dc, lang: last.l, cc: last.cc, grade: last.g, pwa: last.pwa,
      parent: last.pa, teacher: last.ta, build: last.b, chunks: chunks.length, visits, games, events,
    })
  }
  return out.sort((a, b) => b.t0 - a.t0)
}

/* ------------------------------------------------------------------ helpers */

export function dayKey(ms: number, offsetMin = 0): string {
  return new Date(ms + offsetMin * 60_000).toISOString().slice(0, 10)
}
const hourOf = (ms: number, offsetMin: number) => new Date(ms + offsetMin * 60_000).getUTCHours()
/** 0 = Monday ... 6 = Sunday */
const weekdayOf = (ms: number, offsetMin: number) => (new Date(ms + offsetMin * 60_000).getUTCDay() + 6) % 7

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const avg = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0)
function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const pct = (num: number, den: number) => (den > 0 ? (100 * num) / den : 0)

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>()
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1)
  return m
}
const rows = (m: Map<string, number>) => [...m].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))

/* ------------------------------------------------------------------ result */

export interface BreakdownRow { key: string; devices: number; sessions: number }

export interface UsageStats {
  from: number
  to: number
  sessions: number
  kpis: {
    devices: number
    newDevices: number
    returningDevices: number
    sessions: number
    avgSessionSec: number
    medianSessionSec: number
    avgPagesPerSession: number
    pwaShare: number
    errors: number
    gamesPlayed: number
  }
  daily: { day: string; devices: number; sessions: number }[]
  pages: { route: string; views: number; totalSec: number; avgSec: number; exits: number }[]
  games: {
    byTypeContext: { type: string; ctx: string; plays: number; finishedPct: number; avgSec: number; avgCorrect: number | null }[]
    memoryVariants: { key: string; count: number }[]
    memoryThemes: { key: string; count: number }[]
    topSkills: { key: string; count: number }[]
  }
  learning: {
    evaluations: { subject: string; grade: string; started: number; completed: number }[]
    verdicts: { key: string; count: number }[]
    dailyBitsBySubject: { key: string; count: number }[]
    dailyBitsByKind: { key: string; count: number }[]
    practice: { subject: string; sessions: number; avgCorrect: number }[]
    exams: { exam: string; band: string; count: number }[]
    islands: { key: string; count: number }[]
    plansCreated: number
    plansCompleted: number
  }
  errorsByName: { key: string; count: number }[]
  errorsByRoute: { key: string; count: number }[]
  breakdowns: {
    deviceClass: BreakdownRow[]
    os: BreakdownRow[]
    browser: BreakdownRow[]
    language: BreakdownRow[]
    country: BreakdownRow[]
    grade: BreakdownRow[]
    build: BreakdownRow[]
  }
  retention: { afterDays: number; cohort: number; returned: number; pct: number }[]
  /** sessions started per weekday (0 = Monday) x hour of day */
  heatmap: number[][]
}

function breakdown(sessions: Session[], key: (s: Session) => string): BreakdownRow[] {
  const devices = new Map<string, Set<string>>()
  const counts = new Map<string, number>()
  for (const s of sessions) {
    const k = key(s)
    counts.set(k, (counts.get(k) ?? 0) + 1)
    if (!devices.has(k)) devices.set(k, new Set())
    devices.get(k)!.add(s.device)
  }
  return [...counts].map(([k, n]) => ({ key: k, devices: devices.get(k)!.size, sessions: n }))
    .sort((a, b) => b.devices - a.devices || b.sessions - a.sessions || a.key.localeCompare(b.key))
}

export interface AggregateOptions {
  /** the period shown: sessions starting in [from, to) are counted; earlier sessions only tell new from returning */
  from: number
  to: number
  /** minutes east of UTC for days / hours (default 0) */
  offsetMin?: number
}

export function aggregate(all: Session[], opts: AggregateOptions): UsageStats {
  const offset = opts.offsetMin ?? 0
  const list = all.filter((s) => s.t0 >= opts.from && s.t0 < opts.to)

  /* first time each device appears in everything that was loaded */
  const firstSeen = new Map<string, number>()
  for (const s of all) firstSeen.set(s.device, Math.min(firstSeen.get(s.device) ?? Infinity, s.t0))
  const deviceSet = new Set(list.map((s) => s.device))
  const newDevices = [...deviceSet].filter((d) => (firstSeen.get(d) ?? 0) >= opts.from).length

  const visits = list.flatMap((s) => s.visits)
  const games = list.flatMap((s) => s.games)
  const events = list.flatMap((s) => s.events)
  const evOf = (kind: EventRec['kind']) => events.filter((e) => e.kind === kind)
  const durations = list.map((s) => s.durSec)
  const deviceHasPwa = new Map<string, boolean>()
  for (const s of list) deviceHasPwa.set(s.device, (deviceHasPwa.get(s.device) ?? false) || s.pwa)

  /* daily */
  const days = new Map<string, { devices: Set<string>; sessions: number }>()
  for (let t = opts.from; t < opts.to && t - opts.from < 400 * DAY; t += DAY) {
    days.set(dayKey(t, offset), { devices: new Set(), sessions: 0 })
  }
  for (const s of list) {
    const k = dayKey(s.t0, offset)
    const d = days.get(k) ?? { devices: new Set<string>(), sessions: 0 }
    d.devices.add(s.device)
    d.sessions += 1
    days.set(k, d)
  }
  const daily = [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, d]) => ({ day, devices: d.devices.size, sessions: d.sessions }))

  /* pages */
  const pageMap = new Map<string, { views: number; totalSec: number; exits: number }>()
  const page = (r: string) => pageMap.get(r) ?? pageMap.set(r, { views: 0, totalSec: 0, exits: 0 }).get(r)!
  for (const s of list) {
    for (const v of s.visits) {
      const p = page(v.route)
      p.views += 1
      p.totalSec += v.sec
    }
    const last = s.visits[s.visits.length - 1]
    if (last) page(last.route).exits += 1
  }
  const pages = [...pageMap].map(([route, p]) => ({ route, views: p.views, totalSec: p.totalSec, avgSec: p.views ? p.totalSec / p.views : 0, exits: p.exits }))
    .sort((a, b) => b.views - a.views || a.route.localeCompare(b.route))

  /* games */
  const groups = new Map<string, GameRec[]>()
  for (const g of games) {
    const k = `${g.type}|${g.ctx}`
    groups.set(k, [...(groups.get(k) ?? []), g])
  }
  const byTypeContext = [...groups].map(([k, gs]) => {
    const [type, ctx] = k.split('|')
    const finished = gs.filter((g) => g.ok)
    const scored = finished.filter((g) => g.pct >= 0)
    return {
      type, ctx, plays: gs.length, finishedPct: pct(finished.length, gs.length),
      avgSec: avg(gs.map((g) => g.sec)), avgCorrect: scored.length ? avg(scored.map((g) => g.pct)) : null,
    }
  }).sort((a, b) => b.plays - a.plays || a.type.localeCompare(b.type))
  const memory = games.filter((g) => g.type === 'memory')
  const skillCounts = new Map<string, number>()
  for (const g of games) for (const sk of g.skills) skillCounts.set(sk, (skillCounts.get(sk) ?? 0) + 1)

  /* learning */
  const evalMap = new Map<string, { subject: string; grade: string; started: number; completed: number }>()
  const evalRow = (subject: string, grade: string) => {
    const k = `${subject}|${grade}`
    return evalMap.get(k) ?? evalMap.set(k, { subject, grade, started: 0, completed: 0 }).get(k)!
  }
  for (const e of evOf('eval_start')) evalRow(e.a, e.b).started += 1
  for (const e of evOf('eval_done')) evalRow(e.a, e.b).completed += 1
  const evaluations = [...evalMap.values()].sort((a, b) => a.subject.localeCompare(b.subject) || Number(a.grade) - Number(b.grade))
  const practiceBySubject = new Map<string, number[]>()
  for (const e of evOf('practice')) practiceBySubject.set(e.a, [...(practiceBySubject.get(e.a) ?? []), Number(e.b) || 0])
  const examMap = countBy(evOf('exam'), (e) => `${e.a}|${e.b}`)

  /* errors */
  const errs = evOf('err')

  /* retention: a device is "seen again" when it has a session at least N days after its first one */
  const byDevice = new Map<string, number[]>()
  for (const s of all) byDevice.set(s.device, [...(byDevice.get(s.device) ?? []), s.t0])
  const lastLoaded = all.length ? Math.max(...all.map((s) => s.t0)) : 0
  const retention = [1, 7].map((n) => {
    let cohort = 0
    let returned = 0
    for (const [dev, times] of byDevice) {
      if (!deviceSet.has(dev)) continue
      const first = Math.min(...times)
      if (first < opts.from) continue // only devices that are new in this period make a fair cohort
      if (dayKey(first, offset) > dayKey(lastLoaded - n * DAY, offset)) continue // not old enough to judge
      cohort += 1
      const firstDay = Date.parse(dayKey(first, offset))
      if (times.some((t) => Date.parse(dayKey(t, offset)) >= firstDay + n * DAY)) returned += 1
    }
    return { afterDays: n, cohort, returned, pct: pct(returned, cohort) }
  })

  /* heatmap */
  const heatmap = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const s of list) heatmap[weekdayOf(s.t0, offset)][hourOf(s.t0, offset)] += 1

  return {
    from: opts.from,
    to: opts.to,
    sessions: list.length,
    kpis: {
      devices: deviceSet.size,
      newDevices,
      returningDevices: deviceSet.size - newDevices,
      sessions: list.length,
      avgSessionSec: avg(durations),
      medianSessionSec: median(durations),
      avgPagesPerSession: list.length ? visits.length / list.length : 0,
      pwaShare: pct([...deviceHasPwa.values()].filter(Boolean).length, deviceHasPwa.size),
      errors: errs.length,
      gamesPlayed: games.length,
    },
    daily,
    pages,
    games: {
      byTypeContext,
      memoryVariants: rows(countBy(memory, (g) => g.variant || 'classic')),
      memoryThemes: rows(countBy(memory, (g) => g.theme || 'mixed')),
      topSkills: rows(skillCounts).slice(0, 15),
    },
    learning: {
      evaluations,
      verdicts: rows(countBy(evOf('eval_done'), (e) => e.c || 'n/a')),
      dailyBitsBySubject: rows(countBy(evOf('daily_bit'), (e) => e.a)),
      dailyBitsByKind: rows(countBy(evOf('daily_bit'), (e) => e.b)),
      practice: [...practiceBySubject].map(([subject, ps]) => ({ subject, sessions: ps.length, avgCorrect: avg(ps) }))
        .sort((a, b) => b.sessions - a.sessions || a.subject.localeCompare(b.subject)),
      exams: [...examMap].map(([k, count]) => ({ exam: k.split('|')[0], band: k.split('|')[1], count }))
        .sort((a, b) => a.exam.localeCompare(b.exam) || a.band.localeCompare(b.band)),
      islands: rows(countBy(evOf('island'), (e) => e.a)),
      plansCreated: evOf('plan_new').length,
      plansCompleted: evOf('plan_done').length,
    },
    errorsByName: rows(countBy(errs, (e) => e.a || 'Error')).slice(0, 10),
    errorsByRoute: rows(countBy(errs, (e) => e.b || '/other')).slice(0, 10),
    breakdowns: {
      deviceClass: breakdown(list, (s) => s.dc),
      os: breakdown(list, (s) => s.os),
      browser: breakdown(list, (s) => s.br),
      language: breakdown(list, (s) => s.lang),
      country: breakdown(list, (s) => s.cc),
      grade: breakdown(list, (s) => (s.grade < 0 ? 'none' : String(s.grade))),
      build: breakdown(list, (s) => s.build || '?'),
    },
    retention,
    heatmap,
  }
}

/** The latest sessions, newest first; `device` keeps only that device's sessions */
export function accessLog(all: Session[], opts: { device?: string; limit?: number } = {}): Session[] {
  const list = opts.device ? all.filter((s) => s.device === opts.device) : all
  return [...list].sort((a, b) => b.t0 - a.t0).slice(0, opts.limit ?? 100)
}

/** First 6 characters of a device id (what the Access log shows) */
export const shortId = (id: string) => id.slice(0, 6)

/* ------------------------------------------------------------------ CSV */

function csvCell(v: string | number): string {
  const s = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(2)) : v
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Long format: section,label,metric,value (opens everywhere, pivot as you like) */
export function toCsv(stats: UsageStats, offsetMin = 0): string {
  const lines: string[] = ['section,label,metric,value']
  const add = (section: string, label: string, metric: string, value: string | number) =>
    lines.push([section, label, metric, value].map(csvCell).join(','))
  add('period', dayKey(stats.from, offsetMin), 'to', dayKey(stats.to - 1, offsetMin))
  for (const [k, v] of Object.entries(stats.kpis)) add('kpi', '', k, v)
  for (const d of stats.daily) { add('daily', d.day, 'devices', d.devices); add('daily', d.day, 'sessions', d.sessions) }
  for (const p of stats.pages) {
    add('pages', p.route, 'views', p.views); add('pages', p.route, 'total_sec', p.totalSec)
    add('pages', p.route, 'avg_sec', p.avgSec); add('pages', p.route, 'exits', p.exits)
  }
  for (const g of stats.games.byTypeContext) {
    const l = `${g.type}/${g.ctx}`
    add('games', l, 'plays', g.plays); add('games', l, 'finished_pct', g.finishedPct); add('games', l, 'avg_sec', g.avgSec)
    if (g.avgCorrect !== null) add('games', l, 'avg_correct_pct', g.avgCorrect)
  }
  for (const r of stats.games.memoryVariants) add('memory_variant', r.key, 'plays', r.count)
  for (const r of stats.games.memoryThemes) add('memory_theme', r.key, 'plays', r.count)
  for (const r of stats.games.topSkills) add('top_skills', r.key, 'plays', r.count)
  for (const e of stats.learning.evaluations) {
    add('evaluations', `${e.subject}/grade${e.grade}`, 'started', e.started)
    add('evaluations', `${e.subject}/grade${e.grade}`, 'completed', e.completed)
  }
  for (const r of stats.learning.verdicts) add('verdicts', r.key, 'count', r.count)
  for (const r of stats.learning.dailyBitsBySubject) add('daily_bits_subject', r.key, 'count', r.count)
  for (const r of stats.learning.dailyBitsByKind) add('daily_bits_kind', r.key, 'count', r.count)
  for (const r of stats.learning.practice) { add('practice', r.subject, 'sessions', r.sessions); add('practice', r.subject, 'avg_correct_pct', r.avgCorrect) }
  for (const r of stats.learning.exams) add('exams', `${r.exam}/${r.band}`, 'count', r.count)
  for (const r of stats.learning.islands) add('islands', r.key, 'count', r.count)
  add('plans', '', 'created', stats.learning.plansCreated)
  add('plans', '', 'completed', stats.learning.plansCompleted)
  for (const r of stats.errorsByName) add('errors_name', r.key, 'count', r.count)
  for (const r of stats.errorsByRoute) add('errors_route', r.key, 'count', r.count)
  for (const [name, list] of Object.entries(stats.breakdowns)) {
    for (const r of list) { add(`by_${name}`, r.key, 'devices', r.devices); add(`by_${name}`, r.key, 'sessions', r.sessions) }
  }
  for (const r of stats.retention) {
    add('retention', `day${r.afterDays}`, 'cohort', r.cohort); add('retention', `day${r.afterDays}`, 'returned', r.returned)
    add('retention', `day${r.afterDays}`, 'pct', r.pct)
  }
  stats.heatmap.forEach((hours, wd) => hours.forEach((n, h) => { if (n) add('heatmap', `wd${wd}/h${h}`, 'sessions', n) }))
  return lines.join('\n') + '\n'
}
