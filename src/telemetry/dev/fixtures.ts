/**
 * Deterministic fake telemetry for the admin usage view (dev page, tests, screenshots). Never shipped to a
 * production bundle: only src/telemetry/dev/DevUsagePage.tsx (a DEV-only route) and tests import it.
 */
import type { EventRec, GameRec, PageSeg, TelemetryDoc } from '../types'

const DAY = 86_400_000

/** Small seeded generator (mulberry32) so the same fixture comes out every time */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hex = (r: () => number, n: number) => Array.from({ length: n }, () => Math.floor(r() * 16).toString(16)).join('')
const uuid = (r: () => number) => `${hex(r, 8)}-${hex(r, 4)}-4${hex(r, 3)}-a${hex(r, 3)}-${hex(r, 12)}`
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]

const PLATFORMS = [
  { dc: 'phone', os: 'android', br: 'chrome', w: 6 },
  { dc: 'phone', os: 'ios', br: 'safari', w: 3 },
  { dc: 'tablet', os: 'android', br: 'chrome', w: 2 },
  { dc: 'tablet', os: 'ios', br: 'safari', w: 1 },
  { dc: 'desktop', os: 'windows', br: 'chrome', w: 2 },
  { dc: 'desktop', os: 'macos', br: 'safari', w: 1 },
  { dc: 'phone', os: 'android', br: 'samsung', w: 1 },
] as const
const COUNTRIES = ['RO', 'RO', 'RO', 'RO', 'MD', 'IT', 'ES', 'DE', 'Europe', 'other']
const SUBJECTS = ['mat', 'mat', 'mat', 'rom', 'eng', 'stiinte']
const SKILLS = ['mat.add.nocarry.20', 'mat.sub.20', 'mat.mul.table.2', 'rom.syl.count.1', 'mat.cmp.100']
const FLOW: string[][] = [
  ['/', '/singleplayer', '/game'],
  ['/', '/learn', '/learn/mission/mat', '/learn/bit/mat/:index', '/learn/map/mat'],
  ['/', '/practice', '/practice/mat.add.nocarry.20'],
  ['/', '/learn', '/learn/check/mat', '/learn/report/mat'],
  ['/', '/multiplayer', '/create', '/lobby', '/game'],
  ['/', '/settings'],
  ['/', '/learn/exam', '/learn/exam/:exam/:test'],
]

export interface FixtureOptions {
  /** "now" of the fixture: the last session ends shortly before it */
  now: number
  days?: number
  devices?: number
  seed?: number
}

export function makeFixtureDocs({ now, days = 14, devices = 28, seed = 7 }: FixtureOptions): TelemetryDoc[] {
  const r = rng(seed)
  const docs: TelemetryDoc[] = []
  const profiles = Array.from({ length: devices }, () => {
    const p = pick(r, PLATFORMS.flatMap((x) => Array<(typeof PLATFORMS)[number]>(x.w).fill(x)))
    return {
      id: uuid(r), p, cc: pick(r, COUNTRIES), l: r() < 0.82 ? 'ro' : 'en', g: r() < 0.15 ? -1 : Math.floor(r() * 9),
      pwa: r() < 0.3, parent: r() < 0.2, teacher: r() < 0.06, firstDay: Math.floor(r() * days),
    }
  })
  for (const dev of profiles) {
    for (let day = dev.firstDay; day < days; day++) {
      if (day !== dev.firstDay && r() > 0.35) continue // most devices come back now and then
      const count = r() < 0.2 ? 2 : 1
      for (let k = 0; k < count; k++) {
        const hour = r() < 0.6 ? 16 + Math.floor(r() * 5) : 7 + Math.floor(r() * 14)
        const t0 = now - (days - 1 - day) * DAY - 3600_000 * (new Date(now).getHours() - hour) - Math.floor(r() * 3000) * 1000
        if (t0 > now - 60_000) continue
        const flow = pick(r, FLOW)
        const pv: PageSeg[] = []
        let at = 0
        for (const route of flow) {
          const sec = 8 + Math.floor(r() * 80)
          pv.push({ route, at, sec, cont: false })
          at += sec
        }
        const gm: GameRec[] = []
        if (flow.includes('/game')) {
          const memory = r() < 0.3
          gm.push({
            type: memory ? 'memory' : pick(r, ['race', 'calc', 'equations', 'counting', 'sequence', 'shapes'] as const),
            variant: memory ? pick(r, ['classic', 'timer', 'moves', 'missing']) : '',
            theme: memory ? pick(r, ['animals', 'mixed', 'fruits']) : '',
            ctx: flow.includes('/multiplayer') ? 'room' : r() < 0.2 ? 'duel' : 'solo',
            pace: memory ? '' : r() < 0.25 ? 'sprint' : 'race',
            players: flow.includes('/multiplayer') ? 2 + Math.floor(r() * 3) : 1,
            answered: 10, pct: memory ? -1 : 40 + Math.floor(r() * 61), sec: 40 + Math.floor(r() * 120), ok: r() < 0.82,
            at: Math.max(0, at - 90), skills: memory ? [] : [pick(r, SKILLS)],
          })
        }
        const ev: EventRec[] = []
        const subject = pick(r, SUBJECTS)
        if (flow.includes('/learn/check/mat')) {
          ev.push({ kind: 'eval_start', a: 'mat', b: String(Math.max(0, dev.g)), c: '', at: 20 })
          if (r() < 0.7) ev.push({ kind: 'eval_done', a: 'mat', b: String(Math.max(0, dev.g)), c: pick(r, ['above', 'at', 'near', 'below']), at: 150 })
        }
        if (flow.includes('/learn/bit/mat/:index')) ev.push({ kind: 'daily_bit', a: 'mat', b: pick(r, ['learn', 'practice', 'review', 'challenge']), c: '', at: 120 })
        if (flow.includes('/practice/mat.add.nocarry.20')) {
          ev.push({ kind: 'practice', a: subject, b: String(50 + Math.floor(r() * 51)), c: '', at: 100 })
          if (r() < 0.2) ev.push({ kind: 'island', a: subject, b: '', c: '', at: 110 })
        }
        if (flow.includes('/learn/exam/:exam/:test')) ev.push({ kind: 'exam', a: 'en2', b: pick(r, ['0-49', '50-69', '70-89', '90-100']), c: '', at: 200 })
        if (r() < 0.05) ev.push({ kind: 'err', a: pick(r, ['TypeError', 'ChunkLoadError']), b: pick(r, flow), c: '', at: 30 })
        docs.push({
          v: 1, d: dev.id, s: uuid(r), n: 0, t0, t1: t0 + at * 1000 + 15_000, b: day > days - 3 ? '2026-12-09 10:30' : '2026-12-01 08:00',
          l: dev.l as 'ro' | 'en', dc: dev.p.dc, os: dev.p.os, br: dev.p.br, pwa: dev.pwa, cc: dev.cc, g: dev.g,
          pa: dev.parent, ta: dev.teacher, pv, gm, ev, createdAt: t0 + at * 1000 + 20_000,
        })
      }
    }
  }
  return docs
}
