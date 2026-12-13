import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { LITTLE_AGES, LITTLE_GAME_IDS, ROUND_TASKS, isLittleGameId, type LittleGameDef, type LittleTaskResult } from '@/little/types'
import { LITTLE_GAMES, getLittleGame, isPlayable, visibleGames } from '@/little/registry'
import { LEVEL_DOWN_AT, LEVEL_UP_AT, clampLevel, levelMove, levelsFor, nextLevel, startLevel } from '@/little/adaptive'
import {
  MAX_STICKERS,
  STICKERS,
  ageFor,
  deleteLittleProgress,
  emptyLittleProgress,
  levelFor,
  loadLittleProgress,
  recordRound,
  sanitizeLittleProgress,
  saveLittleProgress,
  storeKey,
  withAge,
} from '@/little/progress'
import { GAME_CONTEXTS, GAME_TYPES } from '@/telemetry/types'
import { packGame, unpackGames } from '@/telemetry/encode'
import { routePattern } from '@/telemetry/route'

const r = (firstTry: boolean): LittleTaskResult => ({ firstTry, wrongTries: firstTry ? 0 : 2 })
const round = (right: number) => Array.from({ length: ROUND_TASKS }, (_, i) => r(i < right))
const cs = getLittleGame('colors-shapes') as LittleGameDef
const counting = getLittleGame('counting') as LittleGameDef

beforeEach(() => localStorage.clear())

describe('contract + registry', () => {
  it('registers every planned game exactly once, in the contract order', () => {
    expect(LITTLE_GAMES.map((g) => g.id)).toEqual([...LITTLE_GAME_IDS])
    expect(LITTLE_GAME_IDS).toHaveLength(9)
    expect(isLittleGameId('counting')).toBe(true)
    expect(isLittleGameId('nope')).toBe(false)
  })

  it('ids are public-safe tokens (≤ 16 chars, a-z and "-")', () => {
    for (const id of LITTLE_GAME_IDS) expect(id).toMatch(/^[a-z][a-z-]{1,15}$/)
  })

  it('the built games come first (wave 1 order kept), are playable and visible; the others are hidden "coming soon"', () => {
    const playable = LITTLE_GAMES.filter(isPlayable).map((g) => g.id)
    expect(playable.slice(0, 2)).toEqual(['colors-shapes', 'counting'])
    expect(playable).toEqual(expect.arrayContaining(['matching', 'puzzle', 'sounds-letters', 'tracing', 'patterns', 'compare', 'montessori']))
    expect(visibleGames().map((g) => g.id)).toEqual(playable)
    expect(visibleGames(true)).toHaveLength(9)
    for (const g of LITTLE_GAMES.filter((x) => !x.ready)) expect(g.load).toBeNull()
  })

  it('every game: Romanian and English title/intro, levels in order, every age it lists has a level', () => {
    for (const g of LITTLE_GAMES) {
      expect(g.title.ro && g.title.en && g.intro.ro && g.intro.en, g.id).toBeTruthy()
      expect(g.ages.length).toBeGreaterThan(0)
      const levels = g.levels.map((l) => l.level)
      expect(levels).toEqual([...levels].sort((a, b) => a - b))
      expect(new Set(levels).size).toBe(levels.length)
      for (const a of g.ages) expect(levelsFor(g, a).length, `${g.id} ${a}`).toBeGreaterThan(0)
      for (const l of g.levels) for (const a of l.ages) expect(LITTLE_AGES).toContain(a)
    }
  })

  it('a ready game loads a module with makeRound and TaskView', async () => {
    for (const g of LITTLE_GAMES.filter(isPlayable)) {
      const m = (await g.load!()).default
      expect(typeof m.makeRound).toBe('function')
      expect(typeof m.TaskView).toBe('function')
    }
  })
})

describe('adaptive level', () => {
  it('levels per age: 5–6 gets the extra levels', () => {
    expect(levelsFor(cs, '3-4')).toEqual([1, 2, 3, 4, 5])
    expect(levelsFor(cs, '5-6')).toEqual([1, 2, 3, 4, 5, 6])
    expect(levelsFor(counting, '3-4')).toEqual([1, 2, 3, 4])
    expect(levelsFor(counting, '5-6')).toEqual([1, 2, 3, 4, 5, 6])
    expect(startLevel(cs, '3-4')).toBe(1)
  })

  it('up at 4+ first-try answers, down at ≤ 1, else the same level', () => {
    expect(LEVEL_UP_AT).toBe(4)
    expect(LEVEL_DOWN_AT).toBe(1)
    expect(levelMove(round(5))).toBe('up')
    expect(levelMove(round(4))).toBe('up')
    expect(levelMove(round(3))).toBe('same')
    expect(levelMove(round(2))).toBe('same')
    expect(levelMove(round(1))).toBe('down')
    expect(nextLevel(cs, '5-6', 2, round(5))).toBe(3)
    expect(nextLevel(cs, '5-6', 2, round(3))).toBe(2)
    expect(nextLevel(cs, '5-6', 2, round(0))).toBe(1)
  })

  it('never goes below the first or above the last level of the age', () => {
    expect(nextLevel(cs, '3-4', 1, round(0))).toBe(1)
    expect(nextLevel(cs, '3-4', 5, round(5))).toBe(5)
    expect(nextLevel(cs, '5-6', 6, round(5))).toBe(6)
    expect(nextLevel(counting, '3-4', 4, round(5))).toBe(4)
  })

  it('a level reached at 5–6 is clamped when the parent switches to 3–4', () => {
    expect(clampLevel(cs, '3-4', 6)).toBe(5)
    expect(clampLevel(counting, '3-4', 6)).toBe(4)
    expect(clampLevel(cs, '3-4', undefined)).toBe(1)
    expect(nextLevel(cs, '3-4', 6, round(5))).toBe(5)
  })
})

describe('progress (this device, per profile)', () => {
  it('keys: per profile, or per device without one', () => {
    expect(storeKey('p1')).toBe('ludiko-little-p1')
    expect(storeKey(null)).toBe('ludiko-little-device')
  })

  it('records a round: next level, stars, rounds, a sticker (once)', () => {
    const p0 = emptyLittleProgress()
    const a = recordRound(p0, cs, { gameId: 'colors-shapes', level: 1, age: '3-4', results: round(5), at: 1000 })
    expect(a.nextLevel).toBe(2)
    expect(a.progress.games['colors-shapes']).toEqual({ level: 2, best: 2, rounds: 1, stars: 5, lastPlayed: 1000 })
    expect(a.sticker).toBe(STICKERS[0])
    expect(a.newSticker).toBe(true)
    expect(a.progress.stickers).toEqual([STICKERS[0]])
    const b = recordRound(a.progress, counting, { gameId: 'counting', level: 1, age: '3-4', results: round(1), at: 2000 })
    expect(b.sticker).toBe(STICKERS[1])
    expect(b.progress.games.counting?.level).toBe(1)
    expect(b.progress.stickers).toEqual([STICKERS[0], STICKERS[1]])
    expect(levelFor(b.progress, cs, '3-4')).toBe(2)
    expect(levelFor(b.progress, getLittleGame('puzzle')!, '3-4')).toBe(1)
    // the input is not mutated
    expect(p0).toEqual(emptyLittleProgress())
  })

  it('saves, loads and deletes; bad storage never breaks', () => {
    const p = withAge(emptyLittleProgress(), '5-6')
    saveLittleProgress('p1', p)
    expect(loadLittleProgress('p1')).toEqual(p)
    expect(loadLittleProgress('p2')).toEqual(emptyLittleProgress())
    deleteLittleProgress('p1')
    expect(loadLittleProgress('p1')).toEqual(emptyLittleProgress())
    localStorage.setItem(storeKey('p3'), '{not json')
    expect(loadLittleProgress('p3')).toEqual(emptyLittleProgress())
  })

  it('sanitises what it reads: unknown games/keys dropped, numbers bounded, stickers unique and capped', () => {
    const p = sanitizeLittleProgress({
      v: 1,
      age: '9-10',
      games: { counting: { level: 999, best: 'x', rounds: -4, stars: 3.6, lastPlayed: 5, evil: 'x' }, hack: { level: 1 } },
      stickers: ['🦄', '🦄', 5, 'x'.repeat(40), ...Array.from({ length: 300 }, (_, i) => `s${i}`)],
      extra: 'nope',
    })
    expect(p.age).toBeUndefined()
    expect(Object.keys(p.games)).toEqual(['counting'])
    expect(p.games.counting).toEqual({ level: 50, best: 50, rounds: 0, stars: 4, lastPlayed: 5 })
    expect(p.stickers.length).toBe(MAX_STICKERS)
    expect(new Set(p.stickers).size).toBe(p.stickers.length)
    expect(p).not.toHaveProperty('extra')
  })

  it('age band: the parent choice, else kinder / no profile → 3–4, a school grade → 5–6', () => {
    const p = emptyLittleProgress()
    expect(ageFor(p, null)).toBe('3-4')
    expect(ageFor(p, { stage: 'kinder' })).toBe('3-4')
    expect(ageFor(p, {})).toBe('5-6')
    expect(ageFor(withAge(p, '5-6'), { stage: 'kinder' })).toBe('5-6')
  })
})

describe('telemetry for the little games', () => {
  it('every little game id is a telemetry game type; "little" is a context', () => {
    for (const id of LITTLE_GAME_IDS) expect(GAME_TYPES as readonly string[]).toContain(id)
    expect(GAME_CONTEXTS as readonly string[]).toContain('little')
  })

  it('a little game record packs and unpacks without losing the id (types up to 16 chars)', () => {
    const rec = { type: 'sounds-letters' as const, variant: 'l3', theme: '5-6', ctx: 'little' as const, pace: '' as const, players: 1, answered: 5, pct: 80, sec: 70, ok: true, at: 3, skills: [] }
    const packed = packGame(rec)
    expect(packed).toMatch(/^([A-Za-z0-9_.:/+,-]*;)$/) // the firestore.rules regex for `gm`
    expect(unpackGames(packed)[0]).toEqual(rec)
  })

  it('route patterns /mici and /mici/:game (a known game id is kept, anything else is not)', () => {
    expect(routePattern('/mici')).toBe('/mici')
    expect(routePattern('/mici/colors-shapes')).toBe('/mici/colors-shapes')
    expect(routePattern('/mici/counting')).toBe('/mici/counting')
    expect(routePattern('/mici/Ana')).toBe('/mici/:game')
  })

  it('route.ts lists the same little game ids as the contract', () => {
    const src = readFileSync('src/telemetry/route.ts', 'utf8')
    const list = src.match(/const LITTLE_GAMES = \[([^\]]+)\]/)?.[1] ?? ''
    expect(list.split(',').map((s) => s.trim().replace(/'/g, '')).filter(Boolean)).toEqual([...LITTLE_GAME_IDS])
  })
})
