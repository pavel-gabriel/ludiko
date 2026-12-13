/**
 * "Culori și forme": pure, seeded round generator (tests/littleColorsShapes.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 tap the colour you hear · 2 "Ce culoare are?" · 3 sort by colour into 2 baskets ·
 * 4 tap the shape you hear · 5 sort by shape · 6 (5–6 ani) colour AND shape into one basket.
 */
import { capitalize, colorWord, nounForm, withColor } from '../../agreement'
import { FIRST_COLORS, FIRST_SHAPES, PLAY_COLORS, SHAPES, SHAPE_IDS, TOYS, TOY_IDS, WORDS } from '../../lexicon'
import { mulberry32, pick, pickOther, randInt, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type ColorId, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask, type ShapeId, type ToyId } from '../../types'

export interface ToyThing {
  id: string
  toy: ToyId
  color: ColorId
}

export interface ShapeThing {
  id: string
  shape: ShapeId
  color: ColorId
}

export interface TapColorTask extends LittleTask {
  kind: 'tap-color'
  toy: ToyId
  options: ToyThing[]
  answer: string
}

export interface WhatColorTask extends LittleTask {
  kind: 'what-color'
  thing: ToyThing
  options: ColorId[]
}

export interface SortColorTask extends LittleTask {
  kind: 'sort-color'
  baskets: [ColorId, ColorId]
  items: ToyThing[]
}

export interface TapShapeTask extends LittleTask {
  kind: 'tap-shape'
  options: ShapeThing[]
  answer: string
}

export interface SortShapeTask extends LittleTask {
  kind: 'sort-shape'
  baskets: [ShapeId, ShapeId]
  items: ShapeThing[]
}

export interface ColorShapeTask extends LittleTask {
  kind: 'color-shape'
  target: { shape: ShapeId; color: ColorId }
  items: ShapeThing[]
}

export type ColorsShapesTask = TapColorTask | WhatColorTask | SortColorTask | TapShapeTask | SortShapeTask | ColorShapeTask

const colorsFor = (age: LittleAge) => (age === '3-4' ? FIRST_COLORS : PLAY_COLORS)
const shapesFor = (age: LittleAge) => (age === '3-4' ? FIRST_SHAPES : SHAPE_IDS)

/* ------------------------------------------------------------------ sentences (ro first, en) */

export const say = {
  tapColor: (toy: ToyId, color: ColorId, lang: LittleLang) =>
    lang === 'ro' ? `Arată-mi ${withColor(TOYS[toy], color, 'ro')}!` : `Show me ${withColor(TOYS[toy], color, 'en')}!`,
  whatColor: (toy: ToyId, lang: LittleLang) =>
    lang === 'ro' ? `Ce culoare are ${nounForm(TOYS[toy], 'ro')}?` : `What colour is ${nounForm(TOYS[toy], 'en')}?`,
  /** "Mingea este roșie." */
  isColor: (toy: ToyId, color: ColorId, lang: LittleLang) =>
    lang === 'ro'
      ? `${capitalize(nounForm(TOYS[toy], 'ro'))} este ${colorWord(color, TOYS[toy], 'ro')}.`
      : `${capitalize(nounForm(TOYS[toy], 'en'))} is ${colorWord(color, null, 'en')}.`,
  /** a colour swatch tapped: "Aceasta e culoarea verde." */
  thisColor: (color: ColorId, lang: LittleLang) =>
    lang === 'ro' ? `Aceasta e culoarea ${colorWord(color, WORDS.color, 'ro')}.` : `That is ${colorWord(color, null, 'en')}.`,
  sortColor: (lang: LittleLang) =>
    lang === 'ro' ? 'Pune fiecare jucărie în coșul cu aceeași culoare!' : 'Put each toy in the basket of the same colour!',
  tapShape: (shape: ShapeId, lang: LittleLang) =>
    lang === 'ro' ? `Arată-mi ${nounForm(SHAPES[shape], 'ro')}!` : `Show me ${nounForm(SHAPES[shape], 'en')}!`,
  /** "Acesta e un cerc." / "Aceasta e o stea." */
  thisShape: (shape: ShapeId, lang: LittleLang) => {
    if (lang === 'en') return `That is ${/^[aeiou]/.test(SHAPES[shape].en.sg) ? 'an' : 'a'} ${SHAPES[shape].en.sg}.`
    const f = SHAPES[shape].ro.gender === 'f'
    return `${f ? 'Aceasta e o' : 'Acesta e un'} ${SHAPES[shape].ro.sg}.`
  },
  sortShape: (lang: LittleLang) => (lang === 'ro' ? 'Pune fiecare formă în coșul ei!' : 'Put each shape in its basket!'),
  colorShape: (shape: ShapeId, color: ColorId, lang: LittleLang) =>
    lang === 'ro'
      ? `Pune ${withColor(SHAPES[shape], color, 'ro', { plural: true })} în coș!`
      : `Put ${withColor(SHAPES[shape], color, 'en', { plural: true })} in the basket!`,
  /** a shape with its colour: "un cerc albastru" / "a blue circle" */
  shapeWithColor: (shape: ShapeId, color: ColorId, lang: LittleLang) =>
    lang === 'ro'
      ? `${capitalize(withColor(SHAPES[shape], color, 'ro', { definite: false }))}.`
      : `${capitalize(`${/^[aeiou]/.test(color) ? 'an' : 'a'} ${withColor(SHAPES[shape], color, 'en', { definite: false })}`)}.`,
}

/* ------------------------------------------------------------------ tasks */

function tapColor(rng: Rng, i: number, age: LittleAge, lang: LittleLang, prevToy?: ToyId): TapColorTask {
  const count = age === '3-4' && i < 3 ? 2 : 3
  const toy = pickOther(rng, TOY_IDS, prevToy)
  const colors = sample(rng, colorsFor(age), count)
  const options = colors.map((color, k) => ({ id: `t${i}-${k}`, toy, color }))
  const answer = pick(rng, options)
  return {
    id: `t${i}`,
    kind: 'tap-color',
    toy,
    options,
    answer: answer.id,
    instruction: { say: say.tapColor(toy, answer.color, lang), word: colorWord(answer.color, TOYS[toy], lang), picture: { kind: 'color', color: answer.color } },
  }
}

function whatColor(rng: Rng, i: number, age: LittleAge, lang: LittleLang, prevToy?: ToyId): WhatColorTask {
  const toy = pickOther(rng, TOY_IDS, prevToy)
  const options = sample(rng, colorsFor(age), 3)
  const color = pick(rng, options)
  return {
    id: `t${i}`,
    kind: 'what-color',
    thing: { id: `t${i}-toy`, toy, color },
    options,
    instruction: { say: say.whatColor(toy, lang), word: '?', picture: { kind: 'toy', toy, color } },
  }
}

/** `n` items split between two groups, each group at least one, shuffled */
function split<T>(rng: Rng, n: number, a: T, b: T): T[] {
  const na = randInt(rng, 1, n - 1)
  return shuffle(rng, [...Array(na).fill(a), ...Array(n - na).fill(b)])
}

function sortColor(rng: Rng, i: number, age: LittleAge, lang: LittleLang): SortColorTask {
  const [a, b] = sample(rng, colorsFor(age), 2)
  const n = age === '3-4' ? 4 : 6
  const items = split(rng, n, a, b).map((color, k) => ({ id: `t${i}-${k}`, toy: pick(rng, TOY_IDS), color }))
  return {
    id: `t${i}`,
    kind: 'sort-color',
    baskets: [a, b],
    items,
    instruction: { say: say.sortColor(lang), word: `${colorWord(a, null, lang)} · ${colorWord(b, null, lang)}`, picture: { kind: 'emoji', emoji: '🧺' } },
  }
}

function tapShape(rng: Rng, i: number, age: LittleAge, lang: LittleLang, prevShape?: ShapeId): TapShapeTask {
  const count = age === '3-4' && i < 3 ? 2 : 3
  const pool = shapesFor(age)
  const target = pickOther(rng, pool, prevShape)
  const shapes = shuffle(rng, [target, ...sample(rng, pool.filter((s) => s !== target), count - 1)])
  /* one colour for all, so only the shape tells them apart */
  const color = pick(rng, colorsFor(age))
  const options = shapes.map((shape, k) => ({ id: `t${i}-${k}`, shape, color }))
  return {
    id: `t${i}`,
    kind: 'tap-shape',
    options,
    answer: options[shapes.indexOf(target)].id,
    instruction: { say: say.tapShape(target, lang), word: nounForm(SHAPES[target], lang, { definite: lang === 'ro' }).replace(/^the /, ''), picture: { kind: 'shape', shape: target, color: 'white' } },
  }
}

function sortShape(rng: Rng, i: number, age: LittleAge, lang: LittleLang): SortShapeTask {
  const [a, b] = sample(rng, shapesFor(age), 2)
  const n = age === '3-4' ? 4 : 6
  const items = split(rng, n, a, b).map((shape, k) => ({ id: `t${i}-${k}`, shape, color: pick(rng, colorsFor(age)) }))
  return {
    id: `t${i}`,
    kind: 'sort-shape',
    baskets: [a, b],
    items,
    instruction: { say: say.sortShape(lang), word: `${SHAPES[a][lang].sg} · ${SHAPES[b][lang].sg}`, picture: { kind: 'emoji', emoji: '🧺' } },
  }
}

function colorShape(rng: Rng, i: number, age: LittleAge, lang: LittleLang): ColorShapeTask {
  const colors = colorsFor(age)
  const shapes = shapesFor(age)
  const shape = pick(rng, shapes)
  const color = pick(rng, colors)
  const targets = randInt(rng, 2, 3)
  const otherColor = () => pickOther(rng, colors, color)
  const otherShape = () => pickOther(rng, shapes, shape)
  /* distractors: same shape in another colour, same colour in another shape, and one that differs in both */
  const distractors: { shape: ShapeId; color: ColorId }[] = [
    { shape, color: otherColor() },
    { shape: otherShape(), color },
    { shape: otherShape(), color: otherColor() },
  ]
  if (age === '5-6') distractors.push({ shape, color: otherColor() })
  const all = shuffle(rng, [...Array.from({ length: targets }, () => ({ shape, color })), ...distractors])
  return {
    id: `t${i}`,
    kind: 'color-shape',
    target: { shape, color },
    items: all.map((x, k) => ({ id: `t${i}-${k}`, ...x })),
    instruction: { say: say.colorShape(shape, color, lang), word: withColor(SHAPES[shape], color, lang, { plural: true, definite: false }), picture: { kind: 'shape', shape, color } },
  }
}

/** The round for `level`: ROUND_TASKS tasks (level 1 and 2 mix in one task of the other kind for variety) */
export function makeRound({ level, age, lang, seed }: LittleRoundInput): ColorsShapesTask[] {
  const rng = mulberry32(seed)
  const tasks: ColorsShapesTask[] = []
  let prevToy: ToyId | undefined
  let prevShape: ShapeId | undefined
  for (let i = 0; i < ROUND_TASKS; i++) {
    let t: ColorsShapesTask
    switch (level) {
      case 1:
        t = i === 3 ? whatColor(rng, i, age, lang, prevToy) : tapColor(rng, i, age, lang, prevToy)
        break
      case 2:
        t = i === 2 ? tapColor(rng, i, age, lang, prevToy) : whatColor(rng, i, age, lang, prevToy)
        break
      case 3:
        t = sortColor(rng, i, age, lang)
        break
      case 4:
        t = tapShape(rng, i, age, lang, prevShape)
        break
      case 5:
        t = sortShape(rng, i, age, lang)
        break
      default:
        t = colorShape(rng, i, age, lang)
    }
    if (t.kind === 'tap-color') prevToy = t.toy
    if (t.kind === 'what-color') prevToy = t.thing.toy
    if (t.kind === 'tap-shape') prevShape = t.options.find((o) => o.id === t.answer)?.shape
    tasks.push(t)
  }
  return tasks
}
