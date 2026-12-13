import { describe, expect, it } from 'vitest'
import { MAX_SAME_CATEGORY, PUZZLE_GRID, ghostFor, makeRound, say } from '@/little/games/puzzle/generator'
import { GAP, MIN_CELL_W, SNAP_FRACTION, cellPos, dropOutcome, fitLayout, overlaps, pieceView } from '@/little/games/puzzle/layout'
import { SCENES, SCENE_H, SCENE_W, getScene } from '@/little/games/puzzle/scenes'
import { getLittleGame } from '@/little/registry'
import { levelsFor } from '@/little/adaptive'
import { NEVER_SAY } from '@/little/feedback'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('puzzle')!

describe('Puzzle cu imagini: registry', () => {
  it('2 → 4 → 6 pieces for everyone, 9 pieces from 5 years', () => {
    expect(def.ready).toBe(true)
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4])
    expect(Object.values(PUZZLE_GRID).map((g) => g.cols * g.rows)).toEqual([2, 4, 6, 9])
  })
})

describe('Puzzle cu imagini: scenes', () => {
  it('unique ids, both languages, every scene has something to draw, and the three themes plus a house exist', () => {
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length)
    for (const s of SCENES) {
      expect(s.name.ro.word && s.name.ro.phrase && s.name.en.word && s.name.en.phrase, s.id).toBeTruthy()
      if (s.bg !== 'village') expect(s.items.length).toBeGreaterThan(0)
      for (const it of s.items) {
        expect(it.x).toBeGreaterThanOrEqual(0)
        expect(it.x).toBeLessThanOrEqual(SCENE_W)
        expect(it.y).toBeGreaterThanOrEqual(0)
        expect(it.y).toBeLessThanOrEqual(SCENE_H)
      }
    }
    for (const c of ['animal', 'vehicle', 'fruit', 'house']) expect(SCENES.some((s) => s.category === c)).toBe(true)
    expect(getScene('nope')).toBe(SCENES[0])
  })
})

describe('Puzzle cu imagini: generator', () => {
  it('is deterministic for a seed', () => {
    const a = makeRound({ level: 2, age: '3-4', lang: 'ro', seed: 7 })
    expect(makeRound({ level: 2, age: '3-4', lang: 'ro', seed: 7 })).toEqual(a)
    expect(makeRound({ level: 2, age: '3-4', lang: 'ro', seed: 8 })).not.toEqual(a)
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} different pictures, a real tray order`, () => {
    for (const age of AGES)
      for (const level of levelsFor(def, age))
        for (const lang of LANGS)
          for (const seed of SEEDS) {
            const tasks = makeRound({ level, age, lang, seed })
            expect(tasks).toHaveLength(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.scene)).size).toBe(ROUND_TASKS)
            const cats = new Map<string, number>()
            for (const t of tasks) {
              const s = getScene(t.scene)
              cats.set(s.category, (cats.get(s.category) ?? 0) + 1)
              const { cols, rows } = PUZZLE_GRID[level]
              expect([t.cols, t.rows]).toEqual([cols, rows])
              expect([...t.order].sort((a, b) => a - b)).toEqual(Array.from({ length: cols * rows }, (_, i) => i))
              expect(t.order.some((v, i) => v !== i)).toBe(true)
              expect(t.ghost).toBe(ghostFor(level, age))
              expect(t.instruction.say).not.toMatch(/undefined|NaN/)
              for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
              expect(t.instruction.word.length).toBeGreaterThan(1)
              expect(say.done(s, lang)).toMatch(lang === 'ro' ? /^Este (o|un) / : /^It is an? /)
            }
            for (const c of cats.values()) expect(c).toBeLessThanOrEqual(MAX_SAME_CATEGORY)
          }
  }, 60000)

  it('the outline: always for 3–4; fading for 5–6 and gone at 9 pieces', () => {
    expect(['3-4'].flatMap(() => [1, 2, 3].map((l) => ghostFor(l, '3-4')))).toEqual(['full', 'full', 'full'])
    expect([1, 2, 3, 4].map((l) => ghostFor(l, '5-6'))).toEqual(['full', 'full', 'faint', 'none'])
  })
})

/** Screens: phone portrait / landscape, tablet landscape / portrait, small phone landscape, the room left below the top bar */
const ROOMS: Array<[string, number, number]> = [
  ['phone 360×740', 336, 740 - 96],
  ['phone with the big instruction card', 336, 740 - 96 - 130],
  ['small phone 320×568', 296, 568 - 96],
  ['tablet landscape', 1000, 768 - 90],
  ['tablet portrait', 744, 1024 - 90],
  ['phone landscape', 700, 360 - 80],
]

describe('Puzzle cu imagini: layout', () => {
  for (const [name, W, H] of ROOMS) {
    for (const [level, { cols, rows }] of Object.entries(PUZZLE_GRID)) {
      const n = cols * rows
      it(`${name}, ${n} pieces: board and loose pieces all fit, none over the board or each other`, () => {
        const l = fitLayout(W, H, cols, rows, n)
        expect(l.board.x).toBeGreaterThanOrEqual(0)
        expect(l.board.x + l.board.w).toBeLessThanOrEqual(W)
        expect(l.stage.w).toBe(W)
        expect(l.stage.h).toBeLessThanOrEqual(H)
        expect(l.slots).toHaveLength(n)
        expect(l.cell.w * cols).toBe(l.board.w)
        expect(l.cell.h * rows).toBe(l.board.h)
        const boxes = l.slots.map((s) => ({ x: s.x, y: s.y, w: l.cell.w, h: l.cell.h }))
        for (const b of boxes) {
          /* the fixed ±3 px scatter of the component must not change that */
          const moved = { x: b.x - 3, y: b.y - 3, w: b.w + 6, h: b.h + 6 }
          expect(overlaps(moved, l.board), `piece over the board (level ${level})`).toBe(false)
          expect(b.x - 3).toBeGreaterThanOrEqual(0)
          expect(b.x + b.w + 3).toBeLessThanOrEqual(W)
          expect(b.y + b.h).toBeLessThanOrEqual(l.stage.h)
        }
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j]), `${i} over ${j}`).toBe(false)
        expect(l.cell.w).toBeGreaterThanOrEqual(MIN_CELL_W)
      })
    }
  }

  it('pieces stay big enough to grab on a phone (≥ 64 px wide up to 6 pieces, ≥ 56 for 9)', () => {
    for (const [cols, rows, min] of [[2, 1, 64], [2, 2, 64], [3, 2, 64], [3, 3, 56]] as const) {
      const l = fitLayout(336, 740 - 96, cols, rows)
      expect(Math.min(l.cell.w, l.cell.h), `${cols}×${rows}`).toBeGreaterThanOrEqual(min)
    }
  })

  it('a wide screen puts the pieces beside the board, a tall one below it', () => {
    expect(fitLayout(1000, 678, 2, 1).arrangement).toBe('row')
    expect(fitLayout(336, 644, 2, 2).arrangement).toBe('column')
  })

  it('cuts the scene into pieces that tile it exactly', () => {
    for (const [cols, rows] of [[2, 1], [2, 2], [3, 2], [3, 3]]) {
      let area = 0
      for (let i = 0; i < cols * rows; i++) {
        const v = pieceView({ cols, rows }, i)
        area += v.vw * v.vh
        expect(v.vx).toBeGreaterThanOrEqual(0)
        expect(v.vx + v.vw).toBeLessThanOrEqual(SCENE_W + 1e-9)
        expect(v.vy + v.vh).toBeLessThanOrEqual(SCENE_H + 1e-9)
      }
      expect(area).toBeCloseTo(SCENE_W * SCENE_H)
    }
  })
})

describe('Puzzle cu imagini: drops', () => {
  const l = fitLayout(336, 644, 2, 2, 4)
  const own = cellPos(l, 3)
  const near = Math.min(l.cell.w, l.cell.h) * SNAP_FRACTION

  it('a piece close to its own place snaps (generous), exactly on it and a bit off', () => {
    expect(dropOutcome(l, 3, own)).toBe('snap')
    expect(dropOutcome(l, 3, { x: own.x + near * 0.9, y: own.y })).toBe('snap')
    expect(dropOutcome(l, 3, { x: own.x - near * 0.5, y: own.y - near * 0.5 })).toBe('snap')
  })

  it('on the board but near another place: back with a kind line; in the tray or the open: just back', () => {
    const other = cellPos(l, 0)
    expect(dropOutcome(l, 3, other)).toBe('wrong')
    const slot = l.slots[0]
    expect(dropOutcome(l, 3, slot)).toBe('home')
    expect(dropOutcome(l, 3, { x: slot.x + 10, y: slot.y + 4 })).toBe('home')
    expect(GAP).toBeGreaterThan(6)
  })
})
