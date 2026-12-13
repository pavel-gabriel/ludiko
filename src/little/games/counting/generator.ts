/**
 * "Numărăm cu degețelul": pure, seeded round generator (tests/littleCounting.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 tap-and-count up to 5 · 2 "Arată-mi 3 mere" up to 5 · 3 "Unde sunt mai multe?" ·
 * 4 tap-and-count up to 10 · 5 (5–6 ani) quantity → dot card · 6 (5–6 ani) quantity → digit, and "arată-mi" up to 10.
 *
 * Words: counting aloud uses the plain numerals ("unu, doi, trei"); naming a quantity agrees with the noun
 * ("Arată-mi două mere!", "Sunt trei rațe.", "doi pești"): see agreement.ts.
 */
import { capitalize, countWord, howMany, many, nounForm, quantity, themClitic } from '../../agreement'
import { THINGS, WORDS, type Thing } from '../../lexicon'
import { mulberry32, pickOther, randInt, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask } from '../../types'

export interface CountTapTask extends LittleTask {
  kind: 'count-tap'
  thing: Thing
  n: number
}

export interface ShowMeTask extends LittleTask {
  kind: 'show-me'
  thing: Thing
  /** how many to put in the basket */
  target: number
  /** how many there are to pick from (more than target) */
  pool: number
}

export interface MoreTask extends LittleTask {
  kind: 'more'
  thing: Thing
  left: number
  right: number
}

export interface DotsTask extends LittleTask {
  kind: 'dots'
  thing: Thing
  n: number
  options: number[]
}

export interface DigitTask extends LittleTask {
  kind: 'digit'
  thing: Thing
  n: number
  options: number[]
}

export type CountingTask = CountTapTask | ShowMeTask | MoreTask | DotsTask | DigitTask

/** Most things on screen at once (fits 360 px wide with 64 px targets) */
export const MAX_ON_SCREEN = 10

/* ------------------------------------------------------------------ sentences */

export const say = {
  countTap: (t: Thing, lang: LittleLang) =>
    lang === 'ro'
      ? `Hai să numărăm ${nounForm(t, 'ro', { plural: true })}! Atinge fiecare ${t.ro.sg}.`
      : `Let's count the ${t.en.pl}! Tap each ${t.en.sg}.`,
  showMe: (t: Thing, n: number, lang: LittleLang) =>
    lang === 'ro'
      ? `Arată-mi ${quantity(n, t, 'ro')}! Pune-${n === 1 ? (t.ro.gender === 'f' ? 'o' : 'l') : themClitic(t.ro.gender)} în coș, apoi atinge bifa.`
      : `Show me ${quantity(n, t, 'en')}! Put ${n === 1 ? 'it' : 'them'} in the basket, then tap the tick.`,
  more: (t: Thing, lang: LittleLang) =>
    lang === 'ro' ? `Unde sunt mai ${many(t.ro.gender)} ${t.ro.pl}?` : `Where are there more ${t.en.pl}?`,
  /** a group tapped: "Aici sunt trei mere." */
  here: (t: Thing, n: number, lang: LittleLang) =>
    lang === 'ro' ? `Aici ${n === 1 ? 'este' : 'sunt'} ${quantity(n, t, 'ro')}.` : `Here ${n === 1 ? 'is' : 'are'} ${quantity(n, t, 'en')}.`,
  dots: (t: Thing, lang: LittleLang) =>
    lang === 'ro'
      ? `${capitalize(howMany(t.ro.gender))} ${t.ro.pl} sunt? Alege cartonașul cu tot atâtea puncte.`
      : `How many ${t.en.pl} are there? Pick the card with as many dots.`,
  /** a dot card tapped: "Aici sunt patru puncte." */
  dotCard: (k: number, lang: LittleLang) =>
    lang === 'ro' ? `Aici ${k === 1 ? 'este' : 'sunt'} ${quantity(k, WORDS.dot, 'ro')}.` : `Here ${k === 1 ? 'is' : 'are'} ${quantity(k, WORDS.dot, 'en')}.`,
  digit: (t: Thing, lang: LittleLang) =>
    lang === 'ro' ? `${capitalize(howMany(t.ro.gender))} ${t.ro.pl} sunt? Alege cifra.` : `How many ${t.en.pl} are there? Pick the number.`,
  /** a digit tapped: "Aceasta e cifra cinci." */
  digitCard: (k: number, lang: LittleLang) => (lang === 'ro' ? `Aceasta e cifra ${countWord(k, 'ro')}.` : `That is the number ${countWord(k, 'en')}.`),
}

/* ------------------------------------------------------------------ tasks */

function countTap(rng: Rng, i: number, lang: LittleLang, thing: Thing, min: number, max: number): CountTapTask {
  const n = randInt(rng, min, max)
  return {
    id: `t${i}`,
    kind: 'count-tap',
    thing,
    n,
    instruction: { say: say.countTap(thing, lang), word: '1, 2, 3…', picture: { kind: 'emoji', emoji: '👆' } },
  }
}

function showMe(rng: Rng, i: number, lang: LittleLang, thing: Thing, max: number): ShowMeTask {
  const target = randInt(rng, 1, max)
  const pool = Math.min(MAX_ON_SCREEN, target + randInt(rng, 2, 3))
  return {
    id: `t${i}`,
    kind: 'show-me',
    thing,
    target,
    pool,
    instruction: { say: say.showMe(thing, target, lang), word: String(target), picture: { kind: 'emoji', emoji: thing.emoji, count: target } },
  }
}

function more(rng: Rng, i: number, age: LittleAge, lang: LittleLang, thing: Thing): MoreTask {
  const max = age === '3-4' ? 5 : 8
  const minDiff = age === '3-4' ? 2 : 1
  const a = randInt(rng, 1, max - minDiff)
  const b = randInt(rng, a + minDiff, max)
  const [left, right] = rng() < 0.5 ? [a, b] : [b, a]
  return {
    id: `t${i}`,
    kind: 'more',
    thing,
    left,
    right,
    instruction: { say: say.more(thing, lang), word: '◀ ? ▶', picture: { kind: 'emoji', emoji: thing.emoji, count: 2 } },
  }
}

/** n plus two other numbers in 1..max, near n, shuffled */
function options(rng: Rng, n: number, max: number): number[] {
  const near = [n - 2, n - 1, n + 1, n + 2].filter((k) => k >= 1 && k <= max && k !== n)
  return shuffle(rng, [n, ...shuffle(rng, near).slice(0, 2)])
}

function dots(rng: Rng, i: number, lang: LittleLang, thing: Thing): DotsTask {
  const n = randInt(rng, 1, 6)
  return {
    id: `t${i}`,
    kind: 'dots',
    thing,
    n,
    options: options(rng, n, 6),
    instruction: { say: say.dots(thing, lang), word: '⚀ ⚁ ⚂', picture: { kind: 'emoji', emoji: '🎲' } },
  }
}

function digit(rng: Rng, i: number, lang: LittleLang, thing: Thing): DigitTask {
  const n = randInt(rng, 1, 10)
  return {
    id: `t${i}`,
    kind: 'digit',
    thing,
    n,
    options: options(rng, n, 10),
    instruction: { say: say.digit(thing, lang), word: '1 2 3', picture: { kind: 'emoji', emoji: '🔢' } },
  }
}

export function makeRound({ level, age, lang, seed }: LittleRoundInput): CountingTask[] {
  const rng = mulberry32(seed)
  const tasks: CountingTask[] = []
  let prev: Thing | undefined
  for (let i = 0; i < ROUND_TASKS; i++) {
    const thing = pickOther(rng, THINGS, prev)
    prev = thing
    let t: CountingTask
    switch (level) {
      case 1:
        t = countTap(rng, i, lang, thing, age === '3-4' ? 1 : 2, age === '3-4' ? 4 : 5)
        break
      case 2:
        t = showMe(rng, i, lang, thing, age === '3-4' ? 4 : 5)
        break
      case 3:
        t = more(rng, i, age, lang, thing)
        break
      case 4:
        t = countTap(rng, i, lang, thing, 5, age === '3-4' ? 8 : 10)
        break
      case 5:
        t = dots(rng, i, lang, thing)
        break
      default:
        t = i % 2 === 0 ? digit(rng, i, lang, thing) : showMe(rng, i, lang, thing, 8)
    }
    tasks.push(t)
  }
  return tasks
}
