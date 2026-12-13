import { describe, expect, it } from 'vitest'
import { makeRound as csRound, type ColorsShapesTask } from '@/little/games/colors-shapes/generator'
import { MAX_ON_SCREEN, makeRound as countRound, type CountingTask } from '@/little/games/counting/generator'
import { FIRST_COLORS, FIRST_SHAPES, PLAY_COLORS } from '@/little/lexicon'
import { getLittleGame } from '@/little/registry'
import { levelsFor } from '@/little/adaptive'
import { NEVER_SAY } from '@/little/feedback'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']

function each(gameId: 'colors-shapes' | 'counting', fn: (level: number, age: LittleAge, lang: LittleLang, seed: number) => void) {
  const def = getLittleGame(gameId)!
  for (const age of AGES) for (const level of levelsFor(def, age)) for (const lang of LANGS) for (const seed of SEEDS) fn(level, age, lang, seed)
}

const checkInstruction = (t: { instruction: { say: string; word: string } }) => {
  expect(t.instruction.say.length).toBeGreaterThan(5)
  expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object/)
  expect(t.instruction.word).not.toMatch(/undefined|NaN/)
  for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
}

describe('Culori și forme: generator', () => {
  it('is deterministic for a seed', () => {
    const a = csRound({ level: 3, age: '5-6', lang: 'ro', seed: 42 })
    const b = csRound({ level: 3, age: '5-6', lang: 'ro', seed: 42 })
    expect(a).toEqual(b)
    expect(csRound({ level: 3, age: '5-6', lang: 'ro', seed: 43 })).not.toEqual(a)
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks`, () => {
    each('colors-shapes', (level, age, lang, seed) => {
      const tasks = csRound({ level, age, lang, seed })
      expect(tasks).toHaveLength(ROUND_TASKS)
      expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
      for (const t of tasks) {
        checkInstruction(t)
        check(t, age)
      }
      const kinds = new Set(tasks.map((t) => t.kind))
      const expected: Record<number, string[]> = {
        1: ['tap-color', 'what-color'], 2: ['what-color', 'tap-color'], 3: ['sort-color'], 4: ['tap-shape'], 5: ['sort-shape'], 6: ['color-shape'],
      }
      for (const k of kinds) expect(expected[level]).toContain(k)
    })
  })

  function check(t: ColorsShapesTask, age: LittleAge) {
    const palette = age === '3-4' ? FIRST_COLORS : PLAY_COLORS
    switch (t.kind) {
      case 'tap-color': {
        expect(t.options.length).toBeGreaterThanOrEqual(2)
        expect(t.options.length).toBeLessThanOrEqual(3)
        expect(new Set(t.options.map((o) => o.color)).size).toBe(t.options.length) // only the colour differs
        expect(new Set(t.options.map((o) => o.toy)).size).toBe(1)
        expect(t.options.filter((o) => o.id === t.answer)).toHaveLength(1)
        for (const o of t.options) expect(palette).toContain(o.color)
        break
      }
      case 'what-color':
        expect(t.options).toHaveLength(3)
        expect(new Set(t.options).size).toBe(3)
        expect(t.options).toContain(t.thing.color)
        break
      case 'sort-color':
      case 'sort-shape': {
        const want = age === '3-4' ? 4 : 6
        expect(t.items).toHaveLength(want)
        expect(t.baskets[0]).not.toBe(t.baskets[1])
        for (const b of t.baskets) expect(t.items.some((i) => (t.kind === 'sort-color' ? (i as { color: string }).color : (i as { shape: string }).shape) === b)).toBe(true)
        for (const i of t.items) expect(t.baskets as readonly string[]).toContain(t.kind === 'sort-color' ? (i as { color: string }).color : (i as { shape: string }).shape)
        break
      }
      case 'tap-shape': {
        expect(new Set(t.options.map((o) => o.shape)).size).toBe(t.options.length)
        expect(new Set(t.options.map((o) => o.color)).size).toBe(1) // only the shape differs
        expect(t.options.filter((o) => o.id === t.answer)).toHaveLength(1)
        if (age === '3-4') for (const o of t.options) expect(FIRST_SHAPES).toContain(o.shape)
        break
      }
      case 'color-shape': {
        const targets = t.items.filter((i) => i.shape === t.target.shape && i.color === t.target.color)
        expect(targets.length).toBeGreaterThanOrEqual(2)
        expect(targets.length).toBeLessThanOrEqual(3)
        // distractors share the colour OR the shape (that is the point), and there are some of each
        expect(t.items.some((i) => i.shape === t.target.shape && i.color !== t.target.color)).toBe(true)
        expect(t.items.some((i) => i.shape !== t.target.shape && i.color === t.target.color)).toBe(true)
        expect(t.items.length).toBeLessThanOrEqual(8)
        break
      }
    }
  }

  it('speaks Romanian with agreement', () => {
    const r1 = csRound({ level: 1, age: '5-6', lang: 'ro', seed: 1 })
    for (const t of r1) expect(t.instruction.say).toMatch(/^(Arată-mi .+!|Ce culoare are .+\?)$/)
    const r6 = csRound({ level: 6, age: '5-6', lang: 'ro', seed: 5 })
    for (const t of r6) expect(t.instruction.say).toMatch(/^Pune \S+ \S+ în coș!$/)
    const all = SEEDS.flatMap((seed) => csRound({ level: 6, age: '5-6', lang: 'ro', seed }).map((t) => t.instruction.say))
    expect(all).toContain('Pune triunghiurile albastre în coș!')
    expect(all.some((s) => /stelele (roșii|galbene|albastre|verzi|portocalii|mov|roz|maro) /.test(s))).toBe(true)
  })

  it('no same toy twice in a row in level 1 (variety)', () => {
    for (const seed of SEEDS) {
      const toys = csRound({ level: 1, age: '3-4', lang: 'ro', seed }).map((t) => (t.kind === 'tap-color' ? t.toy : t.kind === 'what-color' ? t.thing.toy : null))
      for (let i = 1; i < toys.length; i++) expect(toys[i]).not.toBe(toys[i - 1])
    }
  })
})

describe('Numărăm cu degețelul: generator', () => {
  it('is deterministic for a seed', () => {
    expect(countRound({ level: 2, age: '3-4', lang: 'ro', seed: 9 })).toEqual(countRound({ level: 2, age: '3-4', lang: 'ro', seed: 9 }))
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks`, () => {
    each('counting', (level, age, lang, seed) => {
      const tasks = countRound({ level, age, lang, seed })
      expect(tasks).toHaveLength(ROUND_TASKS)
      for (let i = 0; i < tasks.length; i++) {
        checkInstruction(tasks[i])
        check(tasks[i], level, age)
        if (i > 0) expect(tasks[i].thing.id).not.toBe(tasks[i - 1].thing.id)
      }
    })
  })

  function check(t: CountingTask, level: number, age: LittleAge) {
    switch (t.kind) {
      case 'count-tap':
        expect([1, 4]).toContain(level)
        if (level === 1) {
          expect(t.n).toBeGreaterThanOrEqual(1)
          expect(t.n).toBeLessThanOrEqual(5)
        } else {
          expect(t.n).toBeGreaterThanOrEqual(5)
          expect(t.n).toBeLessThanOrEqual(age === '3-4' ? 8 : 10)
        }
        break
      case 'show-me':
        expect(t.target).toBeGreaterThanOrEqual(1)
        expect(t.target).toBeLessThanOrEqual(level === 2 ? 5 : 8)
        expect(t.pool).toBeGreaterThan(t.target)
        expect(t.pool).toBeLessThanOrEqual(MAX_ON_SCREEN)
        break
      case 'more':
        expect(t.left).not.toBe(t.right)
        expect(Math.min(t.left, t.right)).toBeGreaterThanOrEqual(1)
        expect(Math.max(t.left, t.right)).toBeLessThanOrEqual(age === '3-4' ? 5 : 8)
        if (age === '3-4') expect(Math.abs(t.left - t.right)).toBeGreaterThanOrEqual(2)
        break
      case 'dots':
      case 'digit':
        expect(age).toBe('5-6')
        expect(t.options).toHaveLength(3)
        expect(new Set(t.options).size).toBe(3)
        expect(t.options).toContain(t.n)
        for (const k of t.options) expect(k).toBeGreaterThanOrEqual(1)
        expect(Math.max(...t.options)).toBeLessThanOrEqual(t.kind === 'dots' ? 6 : 10)
        break
    }
  }

  it('Romanian with gender: "Arată-mi două mere!", "Câți pești…", "mai mulți pești"', () => {
    const says = SEEDS.flatMap((seed) => [2, 3, 5, 6].flatMap((level) => countRound({ level, age: '5-6', lang: 'ro', seed }).map((t) => t.instruction.say)))
    expect(says.some((s) => s.startsWith('Arată-mi două mere! Pune-le în coș'))).toBe(true)
    expect(says.some((s) => s.startsWith('Arată-mi doi pești! Pune-i în coș'))).toBe(true)
    expect(says.some((s) => /^Arată-mi un măr! Pune-l în coș/.test(s))).toBe(true)
    expect(says.some((s) => /^Arată-mi o rață! Pune-o în coș/.test(s))).toBe(true)
    expect(says).toContain('Unde sunt mai mulți pești?')
    expect(says).toContain('Unde sunt mai multe mere?')
    expect(says.some((s) => s.startsWith('Câți pești sunt?'))).toBe(true)
    expect(says.some((s) => s.startsWith('Câte mere sunt?'))).toBe(true)
    // never the wrong forms
    for (const s of says) expect(s).not.toMatch(/Câte pești|mai multe pești|doi mere|două pești|un rață|o măr/)
  })
})
