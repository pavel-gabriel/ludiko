/**
 * "Potriviri și perechi": pure, seeded round generator (tests/littleMatching.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 "Cine face mu?" (animal ↔ sound, tap) · 2 mother ↔ baby (drag) · 3 object ↔ shadow (drag) ·
 * 4 things that go together (drag) · 5 a gentle memory game with 2, 3, then 4 face-down pairs (no timer, no counter).
 * Every drag task also works by tap-then-tap (PairBoard).
 */
import { capitalize } from '../../agreement'
import { mulberry32, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask } from '../../types'
import { ANIMALS, CARDS, FAMILIES, SHADOWS, TOGETHER, type AnimalDef, type Visual } from './data'

export interface SoundOption {
  id: string
  emoji: string
  /** "vaca": the accessible name */
  name: string
  /** "Vaca face mu, mu." said after a tap (right or wrong) */
  says: string
}

export interface SoundTask extends LittleTask {
  kind: 'sound'
  options: SoundOption[]
  /** id of the right option */
  answer: string
  sound: string
}

export type PairMode = 'baby' | 'shadow' | 'together'

export interface PairEntry {
  id: string
  /** The thing that is dragged */
  item: { visual: Visual; name: string }
  /** The thing it goes to (a shadow, the mother…) */
  target: { visual: Visual; name: string }
  /** Said when the pair is made ("Vaca și vițelul!") */
  said: string
}

export interface PairsTask extends LittleTask {
  kind: 'pairs'
  mode: PairMode
  pairs: PairEntry[]
  /** pair ids in the order the dragged things are laid out / the targets are laid out (never the same order) */
  itemOrder: string[]
  targetOrder: string[]
}

export interface MemoryCard {
  id: string
  /** The two cards of a pair share it */
  pair: string
  emoji: string
  name: string
}

export interface MemoryTask extends LittleTask {
  kind: 'memory'
  pairs: number
  cards: MemoryCard[]
}

export type MatchingTask = SoundTask | PairsTask | MemoryTask

/* ------------------------------------------------------------------ sentences (ro first, en) */

export const say = {
  /** "Cine face mu, mu?" */
  whoSays: (sound: string, lang: LittleLang) => (lang === 'ro' ? `Cine face ${sound}?` : `Who says ${sound}?`),
  /** "Vaca face mu, mu." */
  animalSays: (name: string, sound: string, lang: LittleLang) => (lang === 'ro' ? `${capitalize(name)} face ${sound}.` : `${capitalize(name)} says ${sound}.`),
  baby: (lang: LittleLang) => (lang === 'ro' ? 'Du fiecare pui la mama lui!' : 'Take each baby to its mum!'),
  shadow: (lang: LittleLang) => (lang === 'ro' ? 'Pune fiecare lucru pe umbra lui!' : 'Put each thing on its shadow!'),
  together: (lang: LittleLang) => (lang === 'ro' ? 'Trage lucrurile care merg împreună!' : 'Drag the things that go together!'),
  memory: (lang: LittleLang) => (lang === 'ro' ? 'Găsește perechile! Întoarce două cărți.' : 'Find the pairs! Turn over two cards.'),
  /** "Vaca și vițelul!" */
  and: (a: string, b: string, lang: LittleLang) => (lang === 'ro' ? `${capitalize(a)} și ${b}!` : `${capitalize(a)} and ${b}!`),
  /** "Șoseta merge cu pantoful." */
  goesWith: (a: string, b: string, lang: LittleLang) => (lang === 'ro' ? `${capitalize(a)} merge cu ${b}!` : `${capitalize(a)} goes with ${b}!`),
  /** "Elefantul!" */
  name: (a: string) => `${capitalize(a)}!`,
  shadowLabel: (lang: LittleLang) => (lang === 'ro' ? 'umbra' : 'the shadow'),
}

/* ------------------------------------------------------------------ level 1 */

const optionOf = (a: AnimalDef, lang: LittleLang): SoundOption => ({
  id: a.id,
  emoji: a.emoji,
  name: a.name[lang],
  says: say.animalSays(a.name[lang], a.sound[lang], lang),
})

function soundRound(rng: Rng, age: LittleAge, lang: LittleLang): SoundTask[] {
  const pool = age === '3-4' ? ANIMALS.filter((a) => a.early) : ANIMALS
  const answers = sample(rng, pool, ROUND_TASKS)
  return answers.map((answer, i) => {
    /* 3–4: two choices at first, then three; 5–6: three, four at the end */
    const count = age === '3-4' ? (i < 3 ? 2 : 3) : i < 3 ? 3 : 4
    const others = sample(rng, pool.filter((a) => a.id !== answer.id), count - 1)
    const options = shuffle(rng, [answer, ...others]).map((a) => optionOf(a, lang))
    return {
      id: `t${i}`,
      kind: 'sound',
      options,
      answer: answer.id,
      sound: answer.sound[lang],
      instruction: { say: say.whoSays(answer.sound[lang], lang), word: answer.sound[lang], picture: { kind: 'emoji', emoji: '🔊' } },
    }
  })
}

/* ------------------------------------------------------------------ levels 2–4 */

/** How many pairs each task has: 2 at first (3 for the older child from the second task) */
const pairCount = (age: LittleAge, i: number): number => (age === '3-4' ? (i < 4 ? 2 : 3) : i === 0 ? 2 : 3)

/** Two different orders: the dragged things never sit in the same order as their targets */
function twoOrders(rng: Rng, ids: string[]): [string[], string[]] {
  const a = shuffle(rng, ids)
  let b = shuffle(rng, ids)
  for (let tries = 0; tries < 20 && ids.length > 1 && b.every((x, k) => x === a[k]); tries++) b = shuffle(rng, ids)
  if (ids.length > 1 && b.every((x, k) => x === a[k])) b = [...a.slice(1), a[0]]
  return [a, b]
}

function pairsRound(rng: Rng, mode: PairMode, age: LittleAge, lang: LittleLang): PairsTask[] {
  const entries = (): PairEntry[] => {
    switch (mode) {
      case 'baby':
        return shuffle(rng, FAMILIES).map((f) => ({
          id: f.id,
          item: { visual: f.baby.visual, name: f.baby.name[lang] },
          target: { visual: f.mother.visual, name: f.mother.name[lang] },
          said: say.and(f.mother.name[lang], f.baby.name[lang], lang),
        }))
      case 'shadow':
        return shuffle(rng, SHADOWS).map((s) => ({
          id: s.id,
          item: { visual: { kind: 'emoji', emoji: s.emoji }, name: s.name[lang] },
          target: { visual: { kind: 'emoji', emoji: s.emoji }, name: say.shadowLabel(lang) },
          said: say.name(s.name[lang]),
        }))
      case 'together':
        return shuffle(rng, TOGETHER).map((t) => {
          /* which of the two is dragged varies, so the child looks at both */
          const flip = rng() < 0.5
          const [item, target] = flip ? [t.second, t.first] : [t.first, t.second]
          return {
            id: t.id,
            item: { visual: item.visual, name: item.name[lang] },
            target: { visual: target.visual, name: target.name[lang] },
            said: say.goesWith(item.name[lang], target.name[lang], lang),
          }
        })
    }
  }
  const pool = entries()
  let at = 0
  const instruction = {
    baby: { say: say.baby(lang), word: lang === 'ro' ? 'mama și puiul' : 'mum and baby', picture: { kind: 'emoji' as const, emoji: '🍼' } },
    shadow: { say: say.shadow(lang), word: lang === 'ro' ? 'umbra' : 'shadow', picture: { kind: 'emoji' as const, emoji: '👤' } },
    together: { say: say.together(lang), word: lang === 'ro' ? 'perechi' : 'pairs', picture: { kind: 'emoji' as const, emoji: '🔗' } },
  }[mode]
  return Array.from({ length: ROUND_TASKS }, (_, i) => {
    const k = pairCount(age, i)
    /* walk through the shuffled pool; k ≤ pool size, so the pairs of one task are always different */
    const pairs = Array.from({ length: k }, () => pool[at++ % pool.length])
    const [itemOrder, targetOrder] = twoOrders(rng, pairs.map((p) => p.id))
    return { id: `t${i}`, kind: 'pairs', mode, pairs, itemOrder, targetOrder, instruction }
  })
}

/* ------------------------------------------------------------------ level 5 */

/** Pairs per task: 2, then 3, then 4 (the younger child stays longer on the small boards) */
const memorySizes = (age: LittleAge): number[] => (age === '3-4' ? [2, 2, 2, 3, 3] : [2, 3, 3, 4, 4])

function memoryRound(rng: Rng, age: LittleAge, lang: LittleLang): MemoryTask[] {
  return memorySizes(age).map((n, i) => {
    const chosen = sample(rng, CARDS, n)
    const cards = shuffle(
      rng,
      chosen.flatMap((c) => [0, 1].map((k) => ({ id: `${c.id}-${k}`, pair: c.id, emoji: c.emoji, name: c.name[lang] }))),
    )
    return { id: `t${i}`, kind: 'memory', pairs: n, cards, instruction: { say: say.memory(lang), word: lang === 'ro' ? 'perechi' : 'pairs', picture: { kind: 'emoji', emoji: '👀' } } }
  })
}

/* ------------------------------------------------------------------ the round */

export function makeRound({ level, age, lang, seed }: LittleRoundInput): MatchingTask[] {
  const rng = mulberry32(seed + level * 7919)
  switch (level) {
    case 1:
      return soundRound(rng, age, lang)
    case 2:
      return pairsRound(rng, 'baby', age, lang)
    case 3:
      return pairsRound(rng, 'shadow', age, lang)
    case 4:
      return pairsRound(rng, 'together', age, lang)
    default:
      return memoryRound(rng, age, lang)
  }
}

