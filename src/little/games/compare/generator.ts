/**
 * "Mare și mic, sus și jos" ('compare'): pure, seeded round generator (tests/littleCompare.test.tsx runs many seeds).
 *
 * Levels (registry.ts): 1 mare–mic (toys of different sizes) · 2 lung–scurt, înalt–scund · 3 gros–subțire, plin–gol ·
 * 4 positions pe / sub / lângă / în (a cat and a box or table) · 5 first / last in a line (5–6: also the middle) ·
 * 6 (5–6 ani) în spatele / în fața (and everything mixed).
 *
 * Words: the adjective, the superlative ("mingea cea mai mare", "creionul cel mai lung", "floarea cea mai înaltă") and the
 * place ("pisica de sub masă", "din spatele cutiei") agree with the noun through agreement.ts. The youngest get TWO
 * things to compare ("mingea mare"), the older ones THREE ("mingea cea mai mare").
 */
import {
  capitalize,
  linePlace,
  positionPhrase,
  superlative,
  withAdjective,
  type DegreeAdjective,
  type Landmark,
  type PositionId,
} from '../../agreement'
import { TOYS, type Noun, type RoAdjective } from '../../lexicon'
import { mulberry32, pick, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask, type ToyId } from '../../types'
import { CLASHES, POSITIONS_OF, type LandmarkId } from './art'

/* ------------------------------------------------------------------ words */

const noun = (gender: 'm' | 'f' | 'n', sg: string, def: string, pl: string, defPl: string, enSg: string, enPl: string): Noun => ({
  ro: { gender, sg, def, pl, defPl },
  en: { sg: enSg, pl: enPl },
})
const adj = (m: string, f: string, mPl: string, fPl: string): RoAdjective => ({ m, f, mPl, fPl })
const deg = (ro: RoAdjective, pos: string, sup: string): DegreeAdjective => ({ ro, en: { pos, sup } })

export type Dim = 'big' | 'long' | 'tall' | 'thick' | 'full'
export type Polarity = 'max' | 'min'

export const ADJECTIVES: Record<Dim, Record<Polarity, DegreeAdjective>> = {
  big: { max: deg(adj('mare', 'mare', 'mari', 'mari'), 'big', 'biggest'), min: deg(adj('mic', 'mică', 'mici', 'mici'), 'small', 'smallest') },
  long: { max: deg(adj('lung', 'lungă', 'lungi', 'lungi'), 'long', 'longest'), min: deg(adj('scurt', 'scurtă', 'scurți', 'scurte'), 'short', 'shortest') },
  tall: { max: deg(adj('înalt', 'înaltă', 'înalți', 'înalte'), 'tall', 'tallest'), min: deg(adj('scund', 'scundă', 'scunzi', 'scunde'), 'short', 'shortest') },
  thick: { max: deg(adj('gros', 'groasă', 'groși', 'groase'), 'thick', 'thickest'), min: deg(adj('subțire', 'subțire', 'subțiri', 'subțiri'), 'thin', 'thinnest') },
  full: { max: deg(adj('plin', 'plină', 'plini', 'pline'), 'full', 'fullest'), min: deg(adj('gol', 'goală', 'goi', 'goale'), 'empty', 'emptiest') },
}

export type SubjectId = 'ball' | 'balloon' | 'fish' | 'flower-toy' | 'car' | 'block' | 'pencil' | 'ribbon' | 'tree' | 'flower' | 'book' | 'trunk' | 'glass' | 'mug'

export interface Subject {
  id: SubjectId
  noun: Noun
  /** Toys of src/little/art.tsx (the "big" dimension draws them at different sizes) */
  toy?: ToyId
}

const tree = noun('m', 'copac', 'copacul', 'copaci', 'copacii', 'tree', 'trees')

export const SUBJECTS: Record<SubjectId, Subject> = {
  ball: { id: 'ball', noun: TOYS.ball, toy: 'ball' },
  balloon: { id: 'balloon', noun: TOYS.balloon, toy: 'balloon' },
  fish: { id: 'fish', noun: TOYS.fish, toy: 'fish' },
  'flower-toy': { id: 'flower-toy', noun: TOYS.flower, toy: 'flower' },
  car: { id: 'car', noun: TOYS.car, toy: 'car' },
  block: { id: 'block', noun: TOYS.block, toy: 'block' },
  pencil: { id: 'pencil', noun: noun('n', 'creion', 'creionul', 'creioane', 'creioanele', 'pencil', 'pencils') },
  ribbon: { id: 'ribbon', noun: noun('f', 'panglică', 'panglica', 'panglici', 'panglicile', 'ribbon', 'ribbons') },
  tree: { id: 'tree', noun: tree },
  flower: { id: 'flower', noun: noun('f', 'floare', 'floarea', 'flori', 'florile', 'flower', 'flowers') },
  book: { id: 'book', noun: noun('f', 'carte', 'cartea', 'cărți', 'cărțile', 'book', 'books') },
  trunk: { id: 'trunk', noun: tree },
  glass: { id: 'glass', noun: noun('n', 'pahar', 'paharul', 'pahare', 'paharele', 'glass', 'glasses') },
  mug: { id: 'mug', noun: noun('f', 'cană', 'cana', 'căni', 'cănile', 'mug', 'mugs') },
}

const SUBJECTS_OF: Record<Dim, SubjectId[]> = {
  big: ['ball', 'balloon', 'fish', 'flower-toy', 'car', 'block'],
  long: ['pencil', 'ribbon'],
  tall: ['tree', 'flower'],
  thick: ['book', 'trunk'],
  full: ['glass', 'mug'],
}

/** Cats' place, the things a cat can be near (Romanian genitive for "în spatele cutiei") */
export const LANDMARKS: Record<LandmarkId, Landmark> = {
  box: { ro: { gender: 'f', sg: 'cutie', def: 'cutia', pl: 'cutii', defPl: 'cutiile', genDef: 'cutiei' }, en: { sg: 'box', pl: 'boxes' } },
  table: { ro: { gender: 'f', sg: 'masă', def: 'masa', pl: 'mese', defPl: 'mesele', genDef: 'mesei' }, en: { sg: 'table', pl: 'tables' } },
  tree: { ro: { gender: 'm', sg: 'copac', def: 'copacul', pl: 'copaci', defPl: 'copacii', genDef: 'copacului' }, en: { sg: 'tree', pl: 'trees' } },
}

export const CAT: Noun = noun('f', 'pisică', 'pisica', 'pisici', 'pisicile', 'cat', 'cats')

/** Animals walking in a line (front-facing emoji, no third-party asset) */
export interface LineAnimal {
  id: string
  emoji: string
  noun: Noun
}
export const LINE_ANIMALS: readonly LineAnimal[] = [
  { id: 'chick', emoji: '🐥', noun: noun('m', 'pui', 'puiul', 'pui', 'puii', 'chick', 'chicks') },
  { id: 'frog', emoji: '🐸', noun: noun('f', 'broască', 'broasca', 'broaște', 'broaștele', 'frog', 'frogs') },
  { id: 'rabbit', emoji: '🐰', noun: noun('m', 'iepure', 'iepurele', 'iepuri', 'iepurii', 'rabbit', 'rabbits') },
  { id: 'bear', emoji: '🐻', noun: noun('m', 'urs', 'ursul', 'urși', 'ursii', 'bear', 'bears') },
]

/* ------------------------------------------------------------------ tasks */

export interface SizeItem {
  id: string
  /** how much of the quality it has, 0–1 (size, length, height, thickness, fullness) */
  v: number
  /** index into a small colour list (art.tsx `itemColor`) */
  c: number
}

export interface SizeTask extends LittleTask {
  kind: 'size'
  dim: Dim
  polarity: Polarity
  subject: SubjectId
  items: SizeItem[]
  answer: string
}

export interface CatSpot {
  id: string
  pos: PositionId
}

export interface WhereTask extends LittleTask {
  kind: 'where'
  landmark: LandmarkId
  cats: CatSpot[]
  answer: string
}

export interface LineTask extends LittleTask {
  kind: 'line'
  animal: LineAnimal
  n: number
  place: 'first' | 'last' | 'middle'
  /** index in the row, left to right: the house is on the right, so the FIRST in line is the last index */
  answerIndex: number
}

export type CompareTask = SizeTask | WhereTask | LineTask

const TRIPLES: readonly (readonly [number, number, number])[] = [
  [0.3, 0.65, 1],
  [0.35, 0.65, 0.95],
  [0.3, 0.6, 0.9],
]
const PAIRS: readonly (readonly [number, number])[] = [
  [0.3, 1],
  [0.35, 0.95],
  [0.3, 0.9],
]

export const say = {
  /** "Atinge mingea cea mai mare!" */
  tap: (phrase: string, lang: LittleLang) => (lang === 'ro' ? `Atinge ${phrase}!` : `Tap ${phrase}!`),
  tapCat: (pos: PositionId, lm: LandmarkId, lang: LittleLang) =>
    lang === 'ro'
      ? `Atinge ${CAT.ro.def} ${positionPhrase(pos, LANDMARKS[lm], 'ro', true)}!`
      : `Tap the cat ${positionPhrase(pos, LANDMARKS[lm], 'en')}!`,
  catIs: (pos: PositionId, lm: LandmarkId, lang: LittleLang) =>
    lang === 'ro' ? `${capitalize(CAT.ro.def)} este ${positionPhrase(pos, LANDMARKS[lm], 'ro')}.` : `The cat is ${positionPhrase(pos, LANDMARKS[lm], 'en')}.`,
  catHere: (pos: PositionId, lm: LandmarkId, lang: LittleLang) =>
    lang === 'ro' ? `Aici ${CAT.ro.def} este ${positionPhrase(pos, LANDMARKS[lm], 'ro')}.` : `Here the cat is ${positionPhrase(pos, LANDMARKS[lm], 'en')}.`,
  /** the right one tapped: "Acesta este primul pui." */
  lineIs: (a: LineAnimal, place: 'first' | 'last' | 'middle', lang: LittleLang) =>
    lang === 'ro' ? `${a.noun.ro.gender === 'f' ? 'Aceasta' : 'Acesta'} este ${linePlace(place, a.noun, 'ro')}.` : `This is ${linePlace(place, a.noun, 'en')}.`,
  line: (a: LineAnimal, place: 'first' | 'last' | 'middle', lang: LittleLang) =>
    lang === 'ro' ? `Ei merg spre casă. Atinge ${linePlace(place, a.noun, 'ro')}!` : `They are walking home. Tap ${linePlace(place, a.noun, 'en')}!`,
}

/** How a thing is named: "mingea mare" with two to compare, "mingea cea mai mare" with three */
export function phraseFor(subject: SubjectId, dim: Dim, polarity: Polarity, count: number, lang: LittleLang): string {
  const n = SUBJECTS[subject].noun
  const a = ADJECTIVES[dim][polarity]
  return count <= 2 ? withAdjective(n, a, lang) : superlative(n, a, lang)
}

const DIM_EMOJI: Record<Dim, string> = { big: '🐘', long: '📏', tall: '🌲', thick: '📚', full: '🥛' }
const DIM_WORD: Record<Dim, Record<Polarity, { ro: string; en: string }>> = {
  big: { max: { ro: 'mare', en: 'big' }, min: { ro: 'mic', en: 'small' } },
  long: { max: { ro: 'lung', en: 'long' }, min: { ro: 'scurt', en: 'short' } },
  tall: { max: { ro: 'înalt', en: 'tall' }, min: { ro: 'scund', en: 'short' } },
  thick: { max: { ro: 'gros', en: 'thick' }, min: { ro: 'subțire', en: 'thin' } },
  full: { max: { ro: 'plin', en: 'full' }, min: { ro: 'gol', en: 'empty' } },
}

function sizeTask(dim: Dim, age: LittleAge, lang: LittleLang, rng: Rng, i: number, prev?: SubjectId): SizeTask {
  const count = age === '3-4' ? 2 : 3
  const polarity: Polarity = rng() < 0.5 ? 'max' : 'min'
  const options = SUBJECTS_OF[dim].filter((s) => s !== prev)
  const subject = pick(rng, options.length > 0 ? options : SUBJECTS_OF[dim])
  const values = [...(count === 2 ? pick(rng, PAIRS) : pick(rng, TRIPLES))]
  const colors = sample(rng, [0, 1, 2, 3, 4, 5], count)
  const items: SizeItem[] = shuffle(rng, values).map((v, k) => ({ id: `it${k}`, v, c: colors[k] }))
  const target = polarity === 'max' ? Math.max(...values) : Math.min(...values)
  const answer = items.find((x) => x.v === target)!.id
  return {
    id: `cmp-${i}`,
    kind: 'size',
    dim,
    polarity,
    subject,
    items,
    answer,
    instruction: {
      say: say.tap(phraseFor(subject, dim, polarity, count, lang), lang),
      word: DIM_WORD[dim][polarity][lang],
      picture: { kind: 'emoji', emoji: DIM_EMOJI[dim] },
    },
  }
}

function whereTask(age: LittleAge, lang: LittleLang, rng: Rng, i: number, level: number, focus?: PositionId[]): WhereTask {
  const advanced = level >= 6
  const landmarks: LandmarkId[] = advanced ? ['box', 'tree', 'table'] : ['box', 'table']
  const landmark = pick(rng, landmarks)
  const allowed = POSITIONS_OF[landmark].filter((p) => advanced || (p !== 'behind' && p !== 'front'))
  const wanted = focus?.filter((p) => allowed.includes(p)) ?? []
  const target = pick(rng, wanted.length > 0 ? wanted : allowed)
  const count = Math.min(age === '3-4' ? 2 : 3, allowed.length)
  const others = shuffle(rng, allowed.filter((p) => p !== target && !CLASHES.some(([a, b]) => (a === target && b === p) || (b === target && a === p))))
  const chosen: PositionId[] = [target]
  for (const p of others) {
    if (chosen.length >= count) break
    if (CLASHES.some(([a, b]) => (chosen.includes(a) && p === b) || (chosen.includes(b) && p === a))) continue
    chosen.push(p)
  }
  const cats: CatSpot[] = shuffle(rng, chosen).map((pos, k) => ({ id: `cat${k}`, pos }))
  return {
    id: `cmp-${i}`,
    kind: 'where',
    landmark,
    cats,
    answer: cats.find((c) => c.pos === target)!.id,
    instruction: { say: say.tapCat(target, landmark, lang), word: positionPhrase(target, LANDMARKS[landmark], lang), picture: { kind: 'emoji', emoji: '🐱' } },
  }
}

function lineTask(age: LittleAge, lang: LittleLang, rng: Rng, i: number, level: number): LineTask {
  const animal = pick(rng, LINE_ANIMALS)
  const older = age === '5-6'
  const n = older && level >= 5 && rng() < 0.5 ? 4 : 3
  const places: ('first' | 'last' | 'middle')[] = n === 3 && older ? ['first', 'last', 'middle'] : ['first', 'last']
  const place = places[Math.floor(rng() * places.length)]
  const answerIndex = place === 'first' ? n - 1 : place === 'last' ? 0 : (n - 1) / 2
  return {
    id: `cmp-${i}`,
    kind: 'line',
    animal,
    n,
    place,
    answerIndex,
    instruction: {
      say: say.line(animal, place, lang),
      word: place === 'first' ? (lang === 'ro' ? 'primul' : 'first') : place === 'last' ? (lang === 'ro' ? 'ultimul' : 'last') : lang === 'ro' ? 'la mijloc' : 'middle',
      picture: { kind: 'emoji', emoji: animal.emoji },
    },
  }
}

export function makeRound({ level, age, lang, seed }: LittleRoundInput): CompareTask[] {
  const rng = mulberry32(seed)
  const tasks: CompareTask[] = []
  let prev: SubjectId | undefined
  for (let i = 0; i < ROUND_TASKS; i++) {
    let t: CompareTask
    switch (level) {
      case 1:
        t = sizeTask('big', age, lang, rng, i, prev)
        break
      case 2:
        t = sizeTask(i % 2 === 0 ? 'long' : 'tall', age, lang, rng, i, prev)
        break
      case 3:
        t = sizeTask(i % 2 === 0 ? 'thick' : 'full', age, lang, rng, i, prev)
        break
      case 4:
        t = whereTask(age, lang, rng, i, level)
        break
      case 5:
        t = lineTask(age, lang, rng, i, level)
        break
      default: {
        /* level 6: behind / in front of, the line with a middle, and one size task of each kind */
        if (i < 3) t = whereTask(age, lang, rng, i, level, ['behind', 'front'])
        else if (i === 3) t = lineTask(age, lang, rng, i, level)
        else t = sizeTask(pick(rng, ['big', 'long', 'tall', 'thick', 'full'] as Dim[]), age, lang, rng, i, prev)
      }
    }
    if (t.kind === 'size') prev = t.subject
    tasks.push(t)
  }
  return tasks
}
