/**
 * "Ce urmează?" ('patterns'): pure, seeded round generator (tests/littlePatterns.test.tsx runs many seeds).
 *
 * Levels (registry.ts): 1 AB with colours · 2 AB with shapes / things · 3 AAB / ABB · 4 ABC ·
 * 5 (5–6 ani) growing patterns (1, 2, 3 dots… what comes next) · 6 (5–6 ani) "what is missing in the middle".
 *
 * A pattern is a repeating unit ("AB", "AAB"…) of symbols; the cells are the unit repeated, with one cell hidden
 * behind a ❓ (the last one, or one in the middle). The voice reads the cells rhythmically: "roșu, albastru, roșu,
 * albastru… ce urmează?".
 */
import { capitalize, quantity } from '../../agreement'
import { FIRST_COLORS, FIRST_SHAPES, PLAY_COLORS, COLORS, SHAPES, SHAPE_IDS, THINGS, WORDS } from '../../lexicon'
import { mulberry32, pick, randInt, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type ColorId, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask, type ShapeId } from '../../types'

export type SymDraw =
  | { kind: 'color'; color: ColorId }
  | { kind: 'shape'; shape: ShapeId; color: ColorId }
  | { kind: 'thing'; emoji: string }
  /** n dots in a small grid (growing patterns) */
  | { kind: 'grow'; n: number }

export interface Sym {
  /** unique per pattern (React key, answer check) */
  key: string
  draw: SymDraw
  /** how the voice names it: "roșu", "cerc", "măr", "două puncte" */
  name: { ro: string; en: string }
}

export type PatternKind = 'next' | 'middle' | 'grow'

export interface PatternTask extends LittleTask {
  kind: PatternKind
  /** the repeating unit as letters ("AB", "AAB", "ABC"); growing patterns: "+1" / "+2" */
  unit: string
  /** the whole row, the answer included */
  cells: Sym[]
  /** index in `cells` hidden behind the ❓ */
  hole: number
  answer: Sym
  /** what the child picks from (the answer is one of them) */
  options: Sym[]
}

/** Most cells in a row, the ❓ included (fits 360 px wide) */
export const MAX_CELLS = 6
/** Most dots in a growing cell (3 × 3 grid) */
export const MAX_GROW = 9

/* ------------------------------------------------------------------ symbols */

type Family = 'colors' | 'shapes' | 'things'

function colorSym(c: ColorId): Sym {
  return { key: `c-${c}`, draw: { kind: 'color', color: c }, name: { ro: COLORS[c].ro.m, en: COLORS[c].en } }
}
function shapeSym(s: ShapeId, color: ColorId): Sym {
  return { key: `s-${s}`, draw: { kind: 'shape', shape: s, color }, name: { ro: SHAPES[s].ro.sg, en: SHAPES[s].en.sg } }
}
function thingSym(id: string): Sym {
  const t = THINGS.find((x) => x.id === id)!
  return { key: `t-${id}`, draw: { kind: 'thing', emoji: t.emoji }, name: { ro: t.ro.sg, en: t.en.sg } }
}
export function growSym(n: number): Sym {
  return {
    key: `g-${n}`,
    draw: { kind: 'grow', n },
    name: { ro: quantity(n, WORDS.dot, 'ro'), en: quantity(n, WORDS.dot, 'en') },
  }
}

const YOUNG_THINGS = ['apple', 'duck', 'star', 'fish', 'balloon', 'flower', 'butterfly', 'cat']
const ALL_THINGS = THINGS.map((t) => t.id)

/** A pool of `Sym`s of one family for the age (the youngest get the most different ones) */
function pool(family: Family, age: LittleAge, rng: Rng): Sym[] {
  const young = age === '3-4'
  if (family === 'colors') return (young ? FIRST_COLORS : PLAY_COLORS).map(colorSym)
  if (family === 'shapes') {
    const color = pick(rng, ['blue', 'red', 'green', 'orange', 'purple'] as ColorId[])
    return (young ? FIRST_SHAPES : SHAPE_IDS).map((s) => shapeSym(s, color))
  }
  return (young ? YOUNG_THINGS : ALL_THINGS).map(thingSym)
}

/* ------------------------------------------------------------------ sentences */

export const nameOf = (s: Sym, lang: LittleLang): string => s.name[lang]

/** "roșu, albastru, roșu" (the voice pauses on the commas) */
export const readCells = (cells: readonly Sym[], lang: LittleLang): string => cells.map((c) => nameOf(c, lang)).join(', ')

export const say = {
  next: (shown: readonly Sym[], lang: LittleLang) =>
    `${capitalize(readCells(shown, lang))}… ${lang === 'ro' ? 'Ce urmează?' : 'What comes next?'}`,
  middle: (cells: readonly Sym[], hole: number, lang: LittleLang) =>
    `${capitalize(readCells(cells.slice(0, hole), lang))}… ${lang === 'ro' ? 'ce lipsește?' : 'what is missing?'}… ${readCells(cells.slice(hole + 1), lang)}.`,
  /** after the right answer: the whole pattern once more, as a rhythm */
  whole: (cells: readonly Sym[], lang: LittleLang) => `${capitalize(readCells(cells, lang))}.`,
  /** a wrong option tapped: just its name */
  option: (s: Sym, lang: LittleLang) => `${capitalize(nameOf(s, lang))}.`,
}

/* ------------------------------------------------------------------ patterns */

const UNITS = {
  ab: ['AB'],
  threes: ['AAB', 'ABB'],
  abc: ['ABC'],
} as const

/** The cells of a pattern: the unit repeated up to `len` */
export function repeatUnit(unit: string, syms: readonly Sym[], len: number): Sym[] {
  const letters = [...new Set(unit)]
  return Array.from({ length: len }, (_, i) => syms[letters.indexOf(unit[i % unit.length])])
}

function families(level: number, age: LittleAge, rng: Rng, i: number): Family {
  const young = age === '3-4'
  switch (level) {
    case 1:
      return 'colors'
    case 2:
      return i % 2 === 0 ? 'shapes' : 'things'
    case 3:
      return young ? pick(rng, ['colors', 'shapes', 'things'] as Family[]) : pick(rng, ['shapes', 'things', 'colors'] as Family[])
    default:
      return pick(rng, ['colors', 'shapes', 'things'] as Family[])
  }
}

function optionsFor(unitSyms: readonly Sym[], answer: Sym, extra: readonly Sym[], age: LittleAge, rng: Rng): Sym[] {
  const count = age === '3-4' ? Math.max(2, unitSyms.length) : Math.max(3, unitSyms.length)
  const opts = [...unitSyms]
  for (const e of shuffle(rng, extra)) {
    if (opts.length >= count) break
    if (!opts.some((o) => o.key === e.key)) opts.push(e)
  }
  if (!opts.some((o) => o.key === answer.key)) opts.push(answer)
  return shuffle(rng, opts)
}

function linePattern(level: number, age: LittleAge, lang: LittleLang, rng: Rng, i: number): PatternTask {
  const middle = level === 6
  const unit = pick(
    rng,
    level === 1 || level === 2 ? UNITS.ab : level === 3 ? UNITS.threes : level === 4 ? UNITS.abc : [...UNITS.ab, ...UNITS.threes, ...UNITS.abc],
  )
  const family = families(level, age, rng, i)
  const letters = [...new Set(unit)]
  const all = shuffle(rng, pool(family, age, rng))
  const unitSyms = all.slice(0, letters.length)
  const extra = all.slice(letters.length)
  const n = unit.length
  /* the cells: 2 units give a clear rhythm; always at most MAX_CELLS with the ❓ */
  const total = middle ? MAX_CELLS : n === 2 ? randInt(rng, MAX_CELLS - 1, MAX_CELLS) : MAX_CELLS
  const cells = repeatUnit(unit, unitSyms, total)
  const hole = middle ? randInt(rng, 1, total - 2) : total - 1
  const answer = cells[hole]
  const options = optionsFor(unitSyms, answer, extra, age, rng)
  const sentence = middle ? say.middle(cells, hole, lang) : say.next(cells.slice(0, hole), lang)
  return {
    id: `pat-${i}`,
    kind: middle ? 'middle' : 'next',
    unit,
    cells,
    hole,
    answer,
    options,
    instruction: {
      say: sentence,
      word: lang === 'ro' ? (middle ? 'Ce lipsește?' : 'Ce urmează?') : middle ? 'What is missing?' : 'What comes next?',
      picture: { kind: 'emoji', emoji: '❓' },
    },
  }
}

function growPattern(lang: LittleLang, rng: Rng, i: number): PatternTask {
  const step = pick(rng, [1, 1, 2])
  const start = randInt(rng, 1, MAX_GROW - 3 * step)
  const counts = [0, 1, 2, 3].map((k) => start + k * step)
  const cells = counts.map(growSym)
  const hole = 3
  const answer = cells[hole]
  /* wrong choices: the neighbours first (they make the child count), then any other number that fits */
  const ok = (n: number) => n >= 1 && n <= MAX_GROW && n !== counts[3] && n !== counts[2]
  const near = [...new Set([counts[3] - 1, counts[3] + 1, counts[3] - step, counts[3] + step, counts[3] + 2])].filter(ok)
  const far = Array.from({ length: MAX_GROW }, (_, k) => k + 1).filter((n) => ok(n) && !near.includes(n))
  const wrong = [...shuffle(rng, near), ...shuffle(rng, far)].slice(0, 2).map(growSym)
  return {
    id: `pat-${i}`,
    kind: 'grow',
    unit: `+${step}`,
    cells,
    hole,
    answer,
    options: shuffle(rng, [answer, ...wrong]),
    instruction: {
      say: say.next(cells.slice(0, hole), lang),
      word: lang === 'ro' ? 'Ce urmează?' : 'What comes next?',
      picture: { kind: 'emoji', emoji: '❓' },
    },
  }
}

export function makeRound({ level, age, lang, seed }: LittleRoundInput): PatternTask[] {
  const rng = mulberry32(seed)
  return Array.from({ length: ROUND_TASKS }, (_, i) => (level === 5 ? growPattern(lang, rng, i) : linePattern(level, age, lang, rng, i)))
}
