/**
 * "Activități Montessori" ('montessori', shown to parents as "inspirate din Montessori": a method name, no logo, no
 * copied material, everything drawn and worded here): pure, seeded round generator (tests/littleMontessori.test.tsx).
 *
 * Levels (registry.ts): 1 Turnul (3 cubes) · 2 Nuanțe: pairs of identical shades · 3 Turnul (5) · 4 Nuanțe: 3 shades
 * dark → light · 5 Scara de bețe 1–5 (number rods, each number spoken) · 6 Sunetele (3 pairs of shakers) ·
 * 7 (5–6 ani) Turnul 7 + Nuanțe 5 · 8 (5–6) Scara 1–10, Turnul 10, Nuanțe 7 · 9 (5–6) Cutia cu fuse 0–9.
 *
 * "Control of error" is built in: nothing says "wrong", the child sees it in the shape of the tower, the stair or the
 * row of shades (the piece that does not fit shows up where it breaks the shape, then goes back); after 2 tries the
 * piece to take next glows.
 */
import { capitalize, countWord, quantity } from '../../agreement'
import { COLORS } from '../../lexicon'
import { mulberry32, pick, randInt, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type ColorId, type LittleLang, type LittleRoundInput, type LittleTask } from '../../types'

/* ------------------------------------------------------------------ calm, wood-like palette */

export const WOOD = {
  /** the work mat */
  mat: '#F5ECD9',
  matEdge: '#D9C7A3',
  ink: '#5A4632',
  /** cube / rod tones (natural wood, honey, sage, dusty rose, sky) */
  tones: ['#D9A066', '#E0B96A', '#9FBF9A', '#E2A9A9', '#A9C4DE'],
  red: '#C8553D',
  blue: '#4F7CAC',
} as const

/** Cube edges (px in the 300-high tower box) per number of cubes, smallest first: every tower fits the box */
export const CUBE_EDGES: Record<number, number[]> = {
  3: [44, 70, 96],
  5: [26, 40, 54, 68, 82],
  7: [16, 24, 32, 40, 48, 56, 64],
  10: [12, 16, 20, 24, 28, 32, 36, 40, 44, 48],
}

export interface ShadeFamily {
  color: ColorId
  h: number
  s: number
}
/** Families of shades: soft, natural colours (hue and saturation of the HSL tablet) */
export const SHADE_FAMILIES: readonly ShadeFamily[] = [
  { color: 'blue', h: 210, s: 55 },
  { color: 'green', h: 130, s: 38 },
  { color: 'pink', h: 340, s: 55 },
  { color: 'orange', h: 28, s: 70 },
  { color: 'purple', h: 275, s: 40 },
  { color: 'brown', h: 25, s: 38 },
]
export const shadeCss = (f: ShadeFamily, l: number): string => `hsl(${f.h} ${f.s}% ${l}%)`

/** The spindles of the box: 0–9 in 10 compartments; this many spindles in the pool */
export const SPINDLE_POOL = 9

/** Voices of the sound shakers: pitch (Hz) and number of taps, all clearly different from each other */
export const SHAKER_VOICES: readonly { hz: number; pulses: number }[] = [
  { hz: 262, pulses: 1 },
  { hz: 392, pulses: 2 },
  { hz: 523, pulses: 3 },
  { hz: 330, pulses: 3 },
  { hz: 659, pulses: 1 },
  { hz: 440, pulses: 2 },
]

/* ------------------------------------------------------------------ tasks */

export interface TowerTask extends LittleTask {
  kind: 'tower'
  n: number
  /** index into WOOD.tones */
  tone: number
  /** `rank` 1 = the largest (it goes in first); shuffled as lying on the tray */
  cubes: { id: string; rank: number; edge: number }[]
}

export interface RodsTask extends LittleTask {
  kind: 'rods'
  n: number
  /** `len` 1..n units; the shortest goes in first */
  rods: { id: string; len: number }[]
}

export interface ShadesTask extends LittleTask {
  kind: 'shades'
  n: number
  family: ShadeFamily
  /** `l` = lightness %; rank 1 = the darkest, goes in first */
  tablets: { id: string; l: number; rank: number }[]
}

export interface PairsTask extends LittleTask {
  kind: 'pairs'
  family: ShadeFamily
  pairs: number
  /** two tablets share a `pair` index (and the same lightness) */
  tablets: { id: string; pair: number; l: number }[]
}

export interface SpindlesTask extends LittleTask {
  kind: 'spindles'
  /** the compartment (the digit) to fill: 0–9 */
  target: number
  pool: number
}

export interface SoundsTask extends LittleTask {
  kind: 'sounds'
  pairs: number
  shakers: { id: string; pair: number; voice: number }[]
}

export type MontessoriTask = TowerTask | RodsTask | ShadesTask | PairsTask | SpindlesTask | SoundsTask

/* ------------------------------------------------------------------ sentences */

const SPINDLE = { ro: { gender: 'n' as const, sg: 'fus', def: 'fusul', pl: 'fuse', defPl: 'fusele' }, en: { sg: 'spindle', pl: 'spindles' } }

/** "un fus", "două fuse", "nouă fuse" */
export const spindles = (n: number, lang: LittleLang): string => quantity(n, SPINDLE, lang)

export const say = {
  tower: (lang: LittleLang) =>
    lang === 'ro'
      ? 'Construiește turnul: cubul cel mai mare jos, apoi tot mai mici.'
      : 'Build the tower: the biggest cube at the bottom, then smaller and smaller.',
  towerWrong: (lang: LittleLang) => (lang === 'ro' ? 'Hmm, turnul nu stă bine. Caută cubul cel mai mare.' : 'Hmm, the tower is not steady. Look for the biggest cube.'),
  towerDone: (lang: LittleLang) => (lang === 'ro' ? 'Turnul stă bine! Cuburile sunt tot mai mici.' : 'The tower is steady! The cubes get smaller and smaller.'),
  rods: (lang: LittleLang) =>
    lang === 'ro' ? 'Fă o scară din bețe: întâi cel mai scurt, apoi tot mai lungi.' : 'Make a stair of rods: the shortest first, then longer and longer.',
  rodsWrong: (lang: LittleLang) => (lang === 'ro' ? 'Hmm, scara nu iese. Caută bățul cel mai scurt.' : 'Hmm, the stair is not right. Look for the shortest rod.'),
  rodsDone: (n: number, lang: LittleLang) => {
    const list = Array.from({ length: n }, (_, i) => countWord(i + 1, lang)).join(', ')
    return lang === 'ro' ? `Scara este gata: ${list}.` : `The stair is ready: ${list}.`
  },
  shades: (f: ShadeFamily, lang: LittleLang) =>
    lang === 'ro'
      ? `Pune nuanțele de ${COLORS[f.color].ro.m} în ordine, de la cea mai închisă la cea mai deschisă.`
      : `Put the shades of ${COLORS[f.color].en} in order, from the darkest to the lightest.`,
  shadesWrong: (lang: LittleLang) => (lang === 'ro' ? 'Hmm, uită-te bine la culori. Caută cea mai închisă nuanță.' : 'Hmm, look closely at the colours. Look for the darkest shade.'),
  shadesDone: (lang: LittleLang) => (lang === 'ro' ? 'Frumos! De la închis la deschis.' : 'Lovely! From dark to light.'),
  pairs: (lang: LittleLang) => (lang === 'ro' ? 'Găsește perechile: două nuanțe la fel.' : 'Find the pairs: two shades that are the same.'),
  pairFound: (lang: LittleLang) => (lang === 'ro' ? 'O pereche!' : 'A pair!'),
  pairsDone: (lang: LittleLang) => (lang === 'ro' ? 'Toate perechile sunt găsite.' : 'All the pairs are found.'),
  spindles: (n: number, lang: LittleLang) => {
    if (n === 0) {
      return lang === 'ro'
        ? 'În căsuța cu cifra zero nu punem niciun fus. Zero înseamnă niciunul! Atinge bifa.'
        : 'In the box with the digit zero we put no spindle. Zero means none! Tap the tick.'
    }
    return lang === 'ro'
      ? `Pune ${spindles(n, 'ro')} în căsuța cu cifra ${n}! Apoi atinge bifa.`
      : `Put ${spindles(n, 'en')} in the box with the digit ${n}! Then tap the tick.`
  },
  spindlesZero: (lang: LittleLang) => (lang === 'ro' ? 'Zero înseamnă niciun fus. Căsuța rămâne goală.' : 'Zero means no spindle. The box stays empty.'),
  spindlesZeroTry: (lang: LittleLang) => (lang === 'ro' ? 'La zero nu punem niciun fus.' : 'At zero we put no spindle.'),
  spindlesHere: (d: number, lang: LittleLang) => (lang === 'ro' ? `Aici este căsuța cu cifra ${d}.` : `This is the box with the digit ${d}.`),
  spindlesNow: (k: number, lang: LittleLang) =>
    lang === 'ro' ? `Acum ${k === 1 ? 'este' : 'sunt'} ${k === 0 ? 'niciun fus' : spindles(k, 'ro')}.` : `Now there ${k === 1 ? 'is' : 'are'} ${k === 0 ? 'no spindle' : spindles(k, 'en')}.`,
  spindlesDone: (n: number, lang: LittleLang) => (lang === 'ro' ? `${capitalize(spindles(n, 'ro'))}. Foarte bine!` : `${capitalize(spindles(n, 'en'))}. Very good!`),
  sounds: (lang: LittleLang) =>
    lang === 'ro' ? 'Atinge cutiile și ascultă. Găsește două cutii care sună la fel.' : 'Tap the boxes and listen. Find two boxes that sound the same.',
  soundsDone: (lang: LittleLang) => (lang === 'ro' ? 'Toate perechile sună la fel!' : 'All the pairs sound the same!'),
}

const word = (ro: string, en: string, lang: LittleLang) => (lang === 'ro' ? ro : en)

/* ------------------------------------------------------------------ builders */

function shuffled<T>(rng: Rng, list: readonly T[], isSorted: (l: readonly T[]) => boolean): T[] {
  let out = shuffle(rng, list)
  for (let k = 0; k < 6 && list.length > 1 && isSorted(out); k++) out = shuffle(rng, list)
  return out
}

export function towerTask(n: number, lang: LittleLang, rng: Rng, i: number): TowerTask {
  const edges = CUBE_EDGES[n]
  const cubes = Array.from({ length: n }, (_, k) => ({ id: `cube${k + 1}`, rank: k + 1, edge: edges[n - 1 - k] }))
  return {
    id: `mon-${i}`,
    kind: 'tower',
    n,
    tone: randInt(rng, 0, WOOD.tones.length - 1),
    cubes: shuffled(rng, cubes, (l) => l.every((c, k) => c.rank === k + 1)),
    instruction: { say: say.tower(lang), word: word('turnul', 'the tower', lang), picture: { kind: 'emoji', emoji: '🧱' } },
  }
}

export function rodsTask(n: number, lang: LittleLang, rng: Rng, i: number): RodsTask {
  const rods = Array.from({ length: n }, (_, k) => ({ id: `rod${k + 1}`, len: k + 1 }))
  return {
    id: `mon-${i}`,
    kind: 'rods',
    n,
    rods: shuffled(rng, rods, (l) => l.every((r, k) => r.len === k + 1)),
    instruction: { say: say.rods(lang), word: word('scara', 'the stair', lang), picture: { kind: 'emoji', emoji: '📏' } },
  }
}

export function shadesTask(n: number, lang: LittleLang, rng: Rng, i: number): ShadesTask {
  const family = pick(rng, SHADE_FAMILIES)
  const lo = 26
  const hi = 86
  const tablets = Array.from({ length: n }, (_, k) => ({ id: `sh${k + 1}`, rank: k + 1, l: Math.round(lo + (k * (hi - lo)) / (n - 1)) }))
  return {
    id: `mon-${i}`,
    kind: 'shades',
    n,
    family,
    tablets: shuffled(rng, tablets, (l) => l.every((t, k) => t.rank === k + 1)),
    instruction: { say: say.shades(family, lang), word: word('nuanțele', 'the shades', lang), picture: { kind: 'color', color: family.color } },
  }
}

export function pairsTask(pairs: number, lang: LittleLang, rng: Rng, i: number): PairsTask {
  const family = pick(rng, SHADE_FAMILIES)
  const levels = pairs <= 3 ? [30, 55, 80] : [28, 44, 60, 76]
  const chosen = sample(rng, levels, pairs)
  const tablets = shuffle(
    rng,
    chosen.flatMap((l, p) => [0, 1].map((s) => ({ id: `t${p}${s}`, pair: p, l }))),
  )
  return {
    id: `mon-${i}`,
    kind: 'pairs',
    family,
    pairs,
    tablets,
    instruction: { say: say.pairs(lang), word: word('perechi', 'pairs', lang), picture: { kind: 'color', color: family.color } },
  }
}

export function spindlesTask(target: number, lang: LittleLang, i: number): SpindlesTask {
  return {
    id: `mon-${i}`,
    kind: 'spindles',
    target,
    pool: SPINDLE_POOL,
    instruction: { say: say.spindles(target, lang), word: String(target), picture: { kind: 'number', n: target } },
  }
}

export function soundsTask(pairs: number, lang: LittleLang, rng: Rng, i: number): SoundsTask {
  const voices = sample(rng, SHAKER_VOICES.map((_, k) => k), pairs)
  const shakers = shuffle(
    rng,
    voices.flatMap((v, p) => [0, 1].map((s) => ({ id: `sk${p}${s}`, pair: p, voice: v }))),
  )
  return {
    id: `mon-${i}`,
    kind: 'sounds',
    pairs,
    shakers,
    instruction: { say: say.sounds(lang), word: word('sunete', 'sounds', lang), picture: { kind: 'emoji', emoji: '🎵' } },
  }
}

export function makeRound({ level, age, lang, seed }: LittleRoundInput): MontessoriTask[] {
  const rng = mulberry32(seed)
  const old: boolean = age === '5-6'
  const build = (k: number): MontessoriTask => {
    switch (level) {
      case 1:
        return towerTask(3, lang, rng, k)
      case 2:
        return pairsTask(old ? 4 : 3, lang, rng, k)
      case 3:
        return towerTask(5, lang, rng, k)
      case 4:
        return shadesTask(3, lang, rng, k)
      case 5:
        return rodsTask(5, lang, rng, k)
      case 6:
        return soundsTask(3, lang, rng, k)
      case 7:
        return k % 2 === 0 ? towerTask(7, lang, rng, k) : shadesTask(5, lang, rng, k)
      case 8:
        /* the long ones: stair 1–10, tower of 10, 7 shades, stair 1–8, tower of 10 */
        return k === 0 ? rodsTask(10, lang, rng, k) : k === 2 ? shadesTask(7, lang, rng, k) : k === 3 ? rodsTask(8, lang, rng, k) : towerTask(10, lang, rng, k)
      default:
        return towerTask(3, lang, rng, k)
    }
  }
  if (level >= 9) {
    /* the spindle box: one zero (explained gently) and four other digits */
    const digits = shuffle(rng, [0, ...sample(rng, [1, 2, 3, 4, 5, 6, 7, 8, 9], ROUND_TASKS - 1)])
    return digits.map((d, k) => spindlesTask(d, lang, k))
  }
  return Array.from({ length: ROUND_TASKS }, (_, k) => build(k))
}


