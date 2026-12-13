import { describe, expect, it } from 'vitest'
import { NEVER_SAY } from '@/little/feedback'
import { levelsFor } from '@/little/adaptive'
import { getLittleGame } from '@/little/registry'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'
import {
  CHECKPOINT_GAP,
  COVER_RATIO,
  LETTER_TOLERANCE,
  TOLERANCE,
  createTracer,
  dist,
  sampleAlong,
  strokeLength,
} from '@/little/games/tracing/core'
import { makeRound, soundLettersOf, spread, traceLetters } from '@/little/games/tracing/generator'
import { ALL_GLYPHS, CURVE_GLYPHS, DIGIT_GLYPHS, LETTER_GLYPHS, LINE_GLYPHS, SHAPE_GLYPHS, TRACE_LETTERS, glyphById, type Pt } from '@/little/games/tracing/strokes'
import { DIACRITIC_LETTERS } from '@/little/games/sounds-letters/data'
import { mulberry32 } from '@/little/rng'

const SEEDS = Array.from({ length: 120 }, (_, i) => i * 4421 + 9)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('tracing')!

describe('Trasăm: stroke data', () => {
  it('has lines, curves, 3 shapes, digits 0–9 and the 31 letters of the Romanian alphabet', () => {
    expect(LINE_GLYPHS.length).toBeGreaterThanOrEqual(6)
    expect(CURVE_GLYPHS.length).toBeGreaterThanOrEqual(4)
    expect(SHAPE_GLYPHS.map((g) => g.id)).toEqual(['shape-circle', 'shape-square', 'shape-triangle'])
    expect(DIGIT_GLYPHS.map((g) => g.id)).toEqual(Array.from({ length: 10 }, (_, n) => `digit-${n}`))
    expect(LETTER_GLYPHS).toHaveLength(31)
    expect(TRACE_LETTERS.join('')).toBe('AĂÂBCDEFGHIÎJKLMNOPQRSȘTȚUVWXYZ')
    expect(TRACE_LETTERS.join('')).not.toMatch(/[ŞşŢţ]/) // never the cedilla forms
    expect(new Set(ALL_GLYPHS.map((g) => g.id)).size).toBe(ALL_GLYPHS.length)
  })

  it('every glyph: strokes stay inside the box, each has a start dot and a real length, no NaN', () => {
    for (const g of ALL_GLYPHS) {
      expect(g.strokes.length, g.id).toBeGreaterThanOrEqual(1)
      g.strokes.forEach((s, i) => {
        expect(s.length, `${g.id} stroke ${i}`).toBeGreaterThanOrEqual(2)
        expect(s[0], `${g.id} stroke ${i} start dot`).toBeDefined()
        expect(strokeLength(s), `${g.id} stroke ${i}`).toBeGreaterThan(8)
        for (const [x, y] of s) {
          expect(Number.isFinite(x) && Number.isFinite(y), g.id).toBe(true)
          expect(x, `${g.id} x`).toBeGreaterThanOrEqual(1)
          expect(x, `${g.id} x`).toBeLessThanOrEqual(99)
          expect(y, `${g.id} y`).toBeGreaterThanOrEqual(1)
          expect(y, `${g.id} y`).toBeLessThanOrEqual(99)
        }
      })
    }
  })

  it('digits and letters start at the top; circles start at the top and go anticlockwise', () => {
    for (const n of [0, 1, 2, 3, 5, 7, 8]) expect(glyphById(`digit-${n}`).strokes[0][0][1], `digit ${n}`).toBeLessThan(50)
    const circle = glyphById('shape-circle').strokes[0]
    expect(circle[0][1]).toBeLessThan(20)
    expect(circle[4][0]).toBeLessThan(circle[0][0]) // moves left first = anticlockwise
    for (const id of TRACE_LETTERS.filter((x) => !['Ș', 'Ț', 'M', 'N'].includes(x))) expect(glyphById(`letter-${id}`).strokes[0][0][1], id).toBeLessThan(60)
  })

  it('Ă Â Î have their mark ABOVE the letter and Ș Ț their comma BELOW it', () => {
    const top = (id: string, k: number) => Math.min(...glyphById(`letter-${id}`).strokes[k].map((p) => p[1]))
    const bottom = (id: string, k: number) => Math.max(...glyphById(`letter-${id}`).strokes[k].map((p) => p[1]))
    for (const id of ['Ă', 'Â', 'Î']) {
      const g = glyphById(`letter-${id}`)
      const mark = g.strokes.length - 1
      expect(bottom(id, mark), id).toBeLessThan(top(id, 0) + 1)
    }
    for (const id of ['Ș', 'Ț']) {
      const g = glyphById(`letter-${id}`)
      const comma = g.strokes.length - 1
      expect(top(id, comma), id).toBeGreaterThan(Math.max(...g.strokes.slice(0, comma).flat().map((p) => p[1])) - 1)
    }
    expect(glyphById('letter-A').strokes).toHaveLength(3)
    expect(glyphById('letter-Ă').strokes).toHaveLength(4)
    expect(glyphById('letter-Ș').strokes).toHaveLength(2)
  })
})

describe('Trasăm: checkpoints', () => {
  it('sampleAlong spaces points evenly and keeps both ends', () => {
    const s = [[10, 10], [90, 10]] as const
    const pts = sampleAlong(s as unknown as Pt[])
    expect(pts[0]).toEqual([10, 10])
    expect(pts[pts.length - 1][0]).toBeCloseTo(90)
    for (let i = 1; i < pts.length; i++) expect(dist(pts[i - 1], pts[i])).toBeLessThanOrEqual(CHECKPOINT_GAP + 0.1)
    expect(sampleAlong([[0, 0], [1, 0]]).length).toBeGreaterThanOrEqual(4)
  })
})

/** a finger that walks along every checkpoint of the glyph, one pointer event per checkpoint */
function trace(glyphId: string, tol: number, opts: { offset?: number; skip?: number } = {}) {
  const g = glyphById(glyphId)
  const t = createTracer(g.strokes, tol)
  let last: Pt | null = null
  t.points.forEach((pts) => {
    last = null
    for (const p of pts) {
      const q: Pt = [p[0] + (opts.offset ?? 0), p[1]]
      t.feed(last ?? q, q)
      last = q
    }
  })
  return t
}

describe('Trasăm: the finger', () => {
  it('walking along every glyph completes it, at both tolerances', () => {
    for (const g of ALL_GLYPHS)
      for (const tol of [TOLERANCE['3-4'], TOLERANCE['5-6'], LETTER_TOLERANCE['5-6']]) {
        const t = trace(g.id, tol)
        expect(t.done(), `${g.id} tol ${tol}`).toBe(true)
        expect(t.progress()).toBeCloseTo(1)
        expect(t.finished()).toEqual(g.strokes.map((_, i) => i))
      }
  })

  it('a stroke counts as traced at ~85% of its checkpoints, in order', () => {
    const t = createTracer([[[10, 50], [90, 50]]], 8)
    const pts = t.points[0]
    for (let i = 0; i < Math.floor(pts.length * 0.6); i++) t.feed(pts[i], pts[i])
    expect(t.done()).toBe(false)
    expect(t.progress()).toBeLessThan(COVER_RATIO)
    for (let i = 0; i < pts.length; i++) t.feed(pts[i], pts[i])
    expect(t.done()).toBe(true)
    expect(COVER_RATIO).toBe(0.85)
  })

  it('a fast finger (one big jump per event) is walked along the segment: nothing is skipped', () => {
    const t = createTracer([[[14, 50], [86, 50]]], TOLERANCE['5-6'])
    const r = t.feed([14, 50], [86, 50])
    expect(r.done).toBe(true)
    expect(r.advanced).toBe(true)
  })

  it('going off the path never fails: it just does not advance, and the finger can come back', () => {
    const t = createTracer(glyphById('curve-wave').strokes, TOLERANCE['3-4'])
    const pts = t.points[0]
    for (let i = 0; i < 10; i++) t.feed(pts[i], pts[i])
    const before = t.covered()
    for (const p of [[50, 98], [2, 2], [98, 2], [50, 2]] as Pt[]) expect(t.feed(p, p).advanced).toBe(false)
    expect(t.covered()).toBe(before)
    expect(t.done()).toBe(false)
    for (let i = 10; i < pts.length; i++) t.feed(pts[i], pts[i])
    expect(t.done()).toBe(true)
  })

  it('the order matters: touching the far end first does nothing; backwards never completes', () => {
    const t = createTracer(glyphById('line-h-mid').strokes, TOLERANCE['5-6'])
    expect(t.feed([86, 50], [86, 50]).advanced).toBe(false)
    expect(t.feed([50, 50], [50, 50]).advanced).toBe(false) // the middle is beyond the look-ahead
    const back = createTracer(glyphById('line-h-mid').strokes, TOLERANCE['5-6'])
    const pts = back.points[0]
    for (let i = pts.length - 1; i >= 0; i--) back.feed(pts[i], pts[i])
    expect(back.done()).toBe(false)
    expect(back.progress()).toBeLessThan(0.5)
  })

  it('tolerance: a finger a bit beside the path still counts; one far away does not (generous 3–4, tighter 5–6)', () => {
    expect(trace('line-v-mid', TOLERANCE['3-4'], { offset: 8 }).done()).toBe(true)
    expect(trace('line-v-mid', TOLERANCE['5-6'], { offset: 8 }).done()).toBe(true)
    expect(trace('line-v-mid', TOLERANCE['5-6'], { offset: 9 }).done()).toBe(false)
    expect(trace('line-v-mid', TOLERANCE['3-4'], { offset: 12 }).done()).toBe(false)
    expect(TOLERANCE['3-4']).toBeGreaterThan(TOLERANCE['5-6'])
    expect(LETTER_TOLERANCE['3-4']).toBeGreaterThan(LETTER_TOLERANCE['5-6'])
  })

  it('lifting the finger keeps the progress; strokes are done one after the other', () => {
    const t = createTracer(glyphById('letter-H').strokes, LETTER_TOLERANCE['5-6'])
    const [s0, s1] = t.points
    for (let i = 0; i < 6; i++) t.feed(s0[i], s0[i])
    const kept = t.covered()
    expect(kept).toBeGreaterThan(0)
    for (let i = 6; i < s0.length; i++) t.feed(s0[i], s0[i]) // finger came down again further on
    expect(t.stroke()).toBe(1)
    expect(t.finished()).toEqual([0])
    expect(t.feed(s0[0], s0[0]).advanced).toBe(false) // the old stroke does not count any more
    for (const p of s1) t.feed(p, p)
    expect(t.stroke()).toBe(2)
    for (const p of t.points[2]) t.feed(p, p)
    expect(t.done()).toBe(true)
  })

  it('a finished glyph ignores more movement', () => {
    const t = trace('shape-square', TOLERANCE['5-6'])
    expect(t.feed([0, 0], [100, 100])).toEqual({ advanced: false, strokeDone: -1, done: true })
  })
})

describe('Trasăm: generator', () => {
  it('is deterministic for a seed', () => {
    const a = makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 42 })
    expect(makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 42 })).toEqual(a)
    expect(makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 43 })).not.toEqual(a)
  })

  it('levels follow the registry: 3–4 get 1–4 (generous), 5–6 get 1–6', () => {
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3, 4])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5, 6])
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks with known glyphs and the right tolerance`, () => {
    const modes: Record<number, string> = { 1: 'line', 2: 'curve', 3: 'shape', 4: 'digit', 5: 'letter', 6: 'sand' }
    for (const age of AGES)
      for (const level of levelsFor(def, age))
        for (const lang of LANGS)
          for (const seed of SEEDS) {
            const tasks = makeRound({ level, age, lang, seed })
            expect(tasks).toHaveLength(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
            for (const t of tasks) {
              expect(t.kind).toBe('trace')
              expect(t.mode).toBe(modes[level])
              expect(() => glyphById(t.glyph)).not.toThrow()
              expect(t.tol).toBe(['letter', 'sand'].includes(t.mode) ? LETTER_TOLERANCE[age] : TOLERANCE[age])
              expect(t.instruction.say.length).toBeGreaterThan(10)
              expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object|[ŞşŢţ]/)
              expect(t.instruction.word).not.toMatch(/undefined|NaN/)
              for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
              if (level >= 5) {
                expect(t.letter).toBeDefined()
                expect(t.glyph).toBe(`letter-${t.letter!.id}`)
              }
              if (level === 6) {
                expect(t.letter!.sound).toBeTruthy()
                expect(t.letter!.word).toBeTruthy()
                expect(t.instruction.say).toContain(t.letter!.sound)
                expect(t.doneSay).toContain(t.letter!.word!.text)
              }
            }
          }
  })

  it('3–4 year olds get the easier digits; 5–6 get all ten; all five tasks of a round differ', () => {
    for (const seed of SEEDS) {
      const young = makeRound({ level: 4, age: '3-4', lang: 'ro', seed }).map((t) => t.glyph)
      for (const g of young) expect(['digit-6', 'digit-8', 'digit-9']).not.toContain(g)
      const old = makeRound({ level: 4, age: '5-6', lang: 'ro', seed }).map((t) => t.glyph)
      expect(new Set(old).size).toBe(ROUND_TASKS)
    }
    const seen = new Set<string>()
    for (const seed of SEEDS) for (const t of makeRound({ level: 4, age: '5-6', lang: 'ro', seed })) seen.add(t.glyph)
    expect(seen.size).toBe(10)
  })

  it('the Romanian letter rounds always include one letter with a diacritic (Ă Â Î Ș Ț); English has none', () => {
    for (const level of [5, 6])
      for (const seed of SEEDS) {
        const ro = makeRound({ level, age: '5-6', lang: 'ro', seed }).map((t) => t.letter!.id)
        expect(ro.filter((x) => DIACRITIC_LETTERS.includes(x))).toHaveLength(1)
        expect(new Set(ro).size).toBe(ROUND_TASKS)
        const en = makeRound({ level, age: '5-6', lang: 'en', seed }).map((t) => t.letter!.id)
        for (const x of en) expect(x).toMatch(/^[A-Z]$/)
      }
    expect(traceLetters('ro')).toHaveLength(31)
    expect(traceLetters('en')).toHaveLength(26)
    expect(soundLettersOf('ro')).toHaveLength(26)
  })

  it('lines: left→right and top→bottom for the youngest; the Montessori level speaks the sound and shows the example word', () => {
    const young = new Set<string>()
    for (const seed of SEEDS) for (const t of makeRound({ level: 1, age: '3-4', lang: 'ro', seed })) young.add(t.glyph)
    expect([...young].sort()).toEqual(['line-h-high', 'line-h-low', 'line-h-mid', 'line-v-left', 'line-v-mid', 'line-v-right'])
    const sand = makeRound({ level: 6, age: '5-6', lang: 'ro', seed: 3 })[0]
    expect(sand.instruction.say).toMatch(/Ascultă sunetul/)
    expect(sand.instruction.picture.kind).toBe('emoji')
  })

  it('spread() cycles through the pool without repeating a neighbour', () => {
    for (const seed of SEEDS) {
      const out = spread(mulberry32(seed), ['a', 'b', 'c'], 9)
      for (let i = 1; i < out.length; i++) expect(out[i]).not.toBe(out[i - 1])
    }
  })
})
