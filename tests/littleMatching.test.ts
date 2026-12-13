import { describe, expect, it } from 'vitest'
import { makeRound, say, type MatchingTask, type PairsTask } from '@/little/games/matching/generator'
import { ANIMALS, CARDS, FAMILIES, SHADOWS, TOGETHER } from '@/little/games/matching/data'
import { getLittleGame } from '@/little/registry'
import { levelsFor } from '@/little/adaptive'
import { NEVER_SAY } from '@/little/feedback'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('matching')!

function each(fn: (level: number, age: LittleAge, lang: LittleLang, seed: number) => void) {
  for (const age of AGES) for (const level of levelsFor(def, age)) for (const lang of LANGS) for (const seed of SEEDS) fn(level, age, lang, seed)
}

const clean = (s: string) => {
  expect(s).not.toMatch(/undefined|NaN|\[object|null/)
  for (const w of NEVER_SAY) expect(s.toLowerCase()).not.toContain(w)
}

describe('Potriviri și perechi: registry', () => {
  it('is playable, has 5 levels for both ages', () => {
    expect(def.ready).toBe(true)
    expect(def.load).not.toBeNull()
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3, 4, 5])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5])
  })
})

describe('Potriviri și perechi: data', () => {
  it('has unique ids and both languages everywhere', () => {
    for (const list of [ANIMALS, FAMILIES, SHADOWS, TOGETHER, CARDS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length)
    for (const a of ANIMALS) {
      expect(a.name.ro && a.name.en && a.sound.ro && a.sound.en, a.id).toBeTruthy()
    }
    expect(ANIMALS.filter((a) => a.early).length).toBeGreaterThanOrEqual(6)
    for (const f of FAMILIES) expect(f.mother.name.ro && f.baby.name.ro && f.mother.name.en && f.baby.name.en, f.id).toBeTruthy()
    for (const t of TOGETHER) expect(t.first.name.ro && t.second.name.ro && t.first.name.en && t.second.name.en, t.id).toBeTruthy()
  })

  it('every emoji in the data is a plain string with no private-use or placeholder characters', () => {
    const all = [
      ...ANIMALS.map((a) => a.emoji),
      ...SHADOWS.map((a) => a.emoji),
      ...CARDS.map((a) => a.emoji),
    ]
    for (const e of all) expect(e).not.toMatch(/[-?]/)
  })
})

describe('Potriviri și perechi: generator', () => {
  it('is deterministic for a seed', () => {
    for (const level of [1, 2, 3, 4, 5]) {
      const a = makeRound({ level, age: '5-6', lang: 'ro', seed: 42 })
      expect(makeRound({ level, age: '5-6', lang: 'ro', seed: 42 })).toEqual(a)
      expect(makeRound({ level, age: '5-6', lang: 'ro', seed: 43 })).not.toEqual(a)
    }
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks`, () => {
    each((level, age, lang, seed) => {
      const tasks = makeRound({ level, age, lang, seed })
      expect(tasks).toHaveLength(ROUND_TASKS)
      expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
      for (const t of tasks) {
        expect(t.instruction.say.length).toBeGreaterThan(5)
        clean(t.instruction.say)
        clean(t.instruction.word)
        check(t, level, age, lang)
      }
    })
  }, 60000)

  function check(t: MatchingTask, level: number, age: LittleAge, lang: LittleLang) {
    const kind = { 1: 'sound', 2: 'pairs', 3: 'pairs', 4: 'pairs', 5: 'memory' }[level]
    expect(t.kind).toBe(kind)
    if (t.kind === 'sound') return checkSound(t, age, lang)
    if (t.kind === 'pairs') return checkPairs(t, level, age)
    expect(t.cards).toHaveLength(t.pairs * 2)
    expect(new Set(t.cards.map((c) => c.id)).size).toBe(t.cards.length)
    const perPair = new Map<string, number>()
    for (const c of t.cards) {
      perPair.set(c.pair, (perPair.get(c.pair) ?? 0) + 1)
      clean(c.name)
    }
    expect(perPair.size).toBe(t.pairs)
    for (const k of perPair.values()) expect(k).toBe(2)
  }

  function checkSound(t: Extract<MatchingTask, { kind: 'sound' }>, age: LittleAge, lang: LittleLang) {
    expect(t.options.length).toBeGreaterThanOrEqual(2)
    expect(t.options.length).toBeLessThanOrEqual(4)
    expect(new Set(t.options.map((o) => o.id)).size).toBe(t.options.length)
    expect(t.options.filter((o) => o.id === t.answer)).toHaveLength(1)
    expect(t.instruction.say).toContain(t.sound)
    for (const o of t.options) {
      clean(o.says)
      const a = ANIMALS.find((x) => x.id === o.id)!
      if (age === '3-4') expect(a.early).toBe(true)
      expect(o.says.toLowerCase()).toContain(a.sound[lang])
    }
  }

  function checkPairs(t: PairsTask, level: number, age: LittleAge) {
    expect(t.mode).toBe({ 2: 'baby', 3: 'shadow', 4: 'together' }[level])
    expect(t.pairs.length).toBeGreaterThanOrEqual(2)
    expect(t.pairs.length).toBeLessThanOrEqual(3)
    if (age === '3-4') expect(t.pairs.length).toBeLessThanOrEqual(3)
    const ids = t.pairs.map((p) => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect([...t.itemOrder].sort()).toEqual([...ids].sort())
    expect([...t.targetOrder].sort()).toEqual([...ids].sort())
    expect(t.itemOrder.some((id, i) => id !== t.targetOrder[i])).toBe(true)
    for (const p of t.pairs) {
      clean(p.said)
      clean(p.item.name)
      clean(p.target.name)
      expect(p.said.length).toBeGreaterThan(3)
      if (t.mode === 'shadow') expect(p.item.visual).toEqual(p.target.visual)
    }
  }

  it('the youngest start with 2 pairs and the 3-pair boards come late; 5–6 start at 2 then 3', () => {
    for (const level of [2, 3, 4]) {
      const young = makeRound({ level, age: '3-4', lang: 'ro', seed: 5 }) as PairsTask[]
      expect(young.map((t) => t.pairs.length)).toEqual([2, 2, 2, 2, 3])
      const old = makeRound({ level, age: '5-6', lang: 'ro', seed: 5 }) as PairsTask[]
      expect(old.map((t) => t.pairs.length)).toEqual([2, 3, 3, 3, 3])
    }
  })

  it('memory grows 2 → 3 → 4 pairs; the youngest never see more than 3', () => {
    const sizes = (age: LittleAge) => (makeRound({ level: 5, age, lang: 'en', seed: 9 }) as Extract<MatchingTask, { kind: 'memory' }>[]).map((t) => t.pairs)
    expect(sizes('3-4')).toEqual([2, 2, 2, 3, 3])
    expect(sizes('5-6')).toEqual([2, 3, 3, 4, 4])
  })

  it('Romanian sentences read naturally', () => {
    expect(say.whoSays('mu, mu', 'ro')).toBe('Cine face mu, mu?')
    expect(say.animalSays('vaca', 'mu, mu', 'ro')).toBe('Vaca face mu, mu.')
    expect(say.and('vaca', 'vițelul', 'ro')).toBe('Vaca și vițelul!')
    expect(say.goesWith('șoseta', 'pantoful', 'ro')).toBe('Șoseta merge cu pantoful!')
    expect(say.whoSays('moo, moo', 'en')).toBe('Who says moo, moo?')
    expect(say.goesWith('the sock', 'the shoe', 'en')).toBe('The sock goes with the shoe!')
  })
})
