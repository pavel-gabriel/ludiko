/**
 * "Trasăm cu degetul": pure, seeded round generator (tests/littleTracing.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 straight lines · 2 zigzag, waves, curves · 3 circle, square, triangle · 4 digits ·
 * 5 (5–6 ani) uppercase letters, with Ă Â Î Ș Ț · 6 (5–6) "Litere de atins": a big sandpaper-style letter that is
 * traced and sounded (the Montessori idea; own drawing, no copied material).
 */
import { roNumber } from '@/ui/speech/speechText'
import { capitalize, countWord, nounForm } from '../../agreement'
import { SHAPES } from '../../lexicon'
import { mulberry32, pick, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask, type ShapeId } from '../../types'
import { DIACRITIC_LETTERS, lexiconFor, letterName, wordById, type LetterDef, type WordDef } from '../sounds-letters/data'
import { LETTER_TOLERANCE, TOLERANCE } from './core'
import { TRACE_LETTERS, glyphById } from './strokes'

export type TraceMode = 'line' | 'curve' | 'shape' | 'digit' | 'letter' | 'sand'

export interface TraceTask extends LittleTask {
  kind: 'trace'
  mode: TraceMode
  /** id in strokes.ts */
  glyph: string
  /** how far (box units) the finger may be from the path */
  tol: number
  /** said when the glyph is finished, after the praise ("Ai desenat un cerc.") */
  doneSay: string
  /** the letter being traced (modes 'letter' and 'sand'): its name, sound and example word */
  letter?: { id: string; name: string; sound: string | null; word: WordDef | null; vowel: boolean }
}

/* ------------------------------------------------------------------ pools */

const LINES_YOUNG = ['line-h-mid', 'line-v-mid', 'line-h-high', 'line-v-left', 'line-h-low', 'line-v-right']
const LINES_OLD = [...LINES_YOUNG, 'line-d-down', 'line-d-up']
const CURVES_YOUNG = ['curve-wave', 'curve-arc', 'curve-zigzag', 'curve-hills']
const CURVES_OLD = [...CURVES_YOUNG, 'curve-spiral']
const SHAPES_ALL: ShapeId[] = ['circle', 'square', 'triangle']
const DIGITS_YOUNG = [1, 0, 7, 4, 2, 3, 5]
const DIGITS_OLD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

/** `n` items from `pool`, as different as the pool allows (cycled shuffles, no neighbour repeated) */
export function spread<T>(rng: Rng, pool: readonly T[], n: number): T[] {
  const out: T[] = []
  while (out.length < n) {
    const round = shuffle(rng, pool)
    if (out.length > 0 && round.length > 1 && round[0] === out[out.length - 1]) round.push(round.shift() as T)
    out.push(...round)
  }
  return out.slice(0, n)
}

/* ------------------------------------------------------------------ sentences (ro first, en) */

const start = (strokes: number, lang: LittleLang) =>
  lang === 'ro'
    ? strokes > 1
      ? 'Urmează punctele cu numere și săgețile.'
      : 'Începe de la punctul cu numărul unu.'
    : strokes > 1
      ? 'Follow the numbered dots and the arrows.'
      : 'Start at the dot with the number one.'

const LINE_SAY: Record<string, { ro: string; en: string; word: string; emoji: string }> = {
  'line-h-mid': { ro: 'Trage o linie de la stânga la dreapta!', en: 'Draw a line from left to right!', word: '→', emoji: '➡️' },
  'line-h-high': { ro: 'Trage o linie de la stânga la dreapta, sus!', en: 'Draw a line from left to right, at the top!', word: '→', emoji: '➡️' },
  'line-h-low': { ro: 'Trage o linie de la stânga la dreapta, jos!', en: 'Draw a line from left to right, at the bottom!', word: '→', emoji: '➡️' },
  'line-v-mid': { ro: 'Trage o linie de sus în jos!', en: 'Draw a line from top to bottom!', word: '↓', emoji: '⬇️' },
  'line-v-left': { ro: 'Trage o linie de sus în jos, în stânga!', en: 'Draw a line from top to bottom, on the left!', word: '↓', emoji: '⬇️' },
  'line-v-right': { ro: 'Trage o linie de sus în jos, în dreapta!', en: 'Draw a line from top to bottom, on the right!', word: '↓', emoji: '⬇️' },
  'line-d-down': { ro: 'Trage o linie oblică, din colțul de sus în colțul de jos!', en: 'Draw a slanted line, from the top corner to the bottom corner!', word: '↘', emoji: '↘️' },
  'line-d-up': { ro: 'Trage o linie oblică, din colțul de jos în colțul de sus!', en: 'Draw a slanted line, from the bottom corner to the top corner!', word: '↗', emoji: '↗️' },
}

const CURVE_SAY: Record<string, { ro: string; en: string; done: { ro: string; en: string }; word: string; emoji: string }> = {
  'curve-zigzag': { ro: 'Desenează un zigzag!', en: 'Draw a zigzag!', done: { ro: 'Ai desenat un zigzag.', en: 'You drew a zigzag.' }, word: 'zigzag', emoji: '⚡' },
  'curve-wave': { ro: 'Desenează o undă, ca marea!', en: 'Draw a wave, like the sea!', done: { ro: 'Ai desenat o undă.', en: 'You drew a wave.' }, word: '~', emoji: '🌊' },
  'curve-arc': { ro: 'Desenează un curcubeu!', en: 'Draw a rainbow!', done: { ro: 'Ai desenat un curcubeu.', en: 'You drew a rainbow.' }, word: '⌒', emoji: '🌈' },
  'curve-hills': { ro: 'Desenează doi munți!', en: 'Draw two hills!', done: { ro: 'Ai desenat doi munți.', en: 'You drew two hills.' }, word: '⌒⌒', emoji: '⛰️' },
  'curve-spiral': { ro: 'Desenează o spirală, începe de afară!', en: 'Draw a spiral, start on the outside!', done: { ro: 'Ai desenat o spirală.', en: 'You drew a spiral.' }, word: '@', emoji: '🐌' },
}

const shapeSay = (shape: ShapeId, lang: LittleLang) => {
  const noun = SHAPES[shape]
  if (lang === 'en') return { say: `Draw a ${noun.en.sg}!`, done: `You drew a ${noun.en.sg}.` }
  const a = noun.ro.gender === 'f' ? 'o' : 'un'
  return { say: `Desenează ${a} ${noun.ro.sg}!`, done: `Ai desenat ${a} ${noun.ro.sg}.` }
}

/** The sentence that hands a sandpaper letter to the child: the sound first, then the work */
export const sandSay = (sound: string, word: WordDef, lang: LittleLang) =>
  lang === 'ro'
    ? `Ascultă sunetul: ${sound}, ca în ${word.text}. Trasează litera cu degetul și spune sunetul!`
    : `Listen to the sound: ${sound}, like in ${word.text}. Trace the letter with your finger and say the sound!`

/** What is said when a sandpaper letter is done: name, sound, example */
export const sandDone = (name: string, sound: string, word: WordDef, lang: LittleLang) =>
  lang === 'ro' ? `Litera ${name}, ${sound}, ca în ${word.text}.` : `The letter ${name}, ${sound}, like in ${word.text}.`

/* ------------------------------------------------------------------ tasks */

const tolFor = (mode: TraceMode, age: LittleAge) => (mode === 'letter' || mode === 'sand' ? LETTER_TOLERANCE[age] : TOLERANCE[age])

const strokesOf = (glyph: string): number => glyphById(glyph).strokes.length

function lineTask(i: number, glyph: string, age: LittleAge, lang: LittleLang): TraceTask {
  const s = LINE_SAY[glyph]
  return {
    id: `t${i}`,
    kind: 'trace',
    mode: 'line',
    glyph,
    tol: tolFor('line', age),
    doneSay: '',
    instruction: { say: `${s[lang]} ${start(strokesOf(glyph), lang)}`, word: s.word, picture: { kind: 'emoji', emoji: s.emoji } },
  }
}

function curveTask(i: number, glyph: string, age: LittleAge, lang: LittleLang): TraceTask {
  const s = CURVE_SAY[glyph]
  return {
    id: `t${i}`,
    kind: 'trace',
    mode: 'curve',
    glyph,
    tol: tolFor('curve', age),
    doneSay: s.done[lang],
    instruction: { say: `${s[lang]} ${start(strokesOf(glyph), lang)}`, word: s.word, picture: { kind: 'emoji', emoji: s.emoji } },
  }
}

function shapeTask(i: number, shape: ShapeId, age: LittleAge, lang: LittleLang): TraceTask {
  const s = shapeSay(shape, lang)
  return {
    id: `t${i}`,
    kind: 'trace',
    mode: 'shape',
    glyph: `shape-${shape}`,
    tol: tolFor('shape', age),
    doneSay: s.done,
    instruction: {
      say: `${s.say} ${start(strokesOf(`shape-${shape}`), lang)}`,
      word: capitalize(nounForm(SHAPES[shape], lang, { definite: false })),
      picture: { kind: 'shape', shape, color: 'white' },
    },
  }
}

function digitTask(i: number, n: number, age: LittleAge, lang: LittleLang): TraceTask {
  const word = lang === 'ro' ? roNumber(n) : countWord(n, 'en')
  return {
    id: `t${i}`,
    kind: 'trace',
    mode: 'digit',
    glyph: `digit-${n}`,
    tol: tolFor('digit', age),
    doneSay: lang === 'ro' ? `Ai desenat cifra ${word}.` : `You drew the number ${word}.`,
    instruction: {
      say: `${lang === 'ro' ? `Desenează cifra ${word}!` : `Draw the number ${word}!`} ${start(strokesOf(`digit-${n}`), lang)}`,
      word: String(n),
      picture: { kind: 'number', n },
    },
  }
}

function letterInfo(lang: LittleLang, id: string): NonNullable<TraceTask['letter']> {
  const lex = lexiconFor(lang)
  const def: LetterDef | undefined = lex.letters.find((x) => x.id === id)
  return {
    id,
    name: letterName(lang, id),
    sound: def?.sound ?? null,
    word: def ? wordById(lex, def.wordId) : null,
    vowel: def?.vowel ?? false,
  }
}

function letterTask(i: number, id: string, age: LittleAge, lang: LittleLang, sand: boolean): TraceTask {
  const info = letterInfo(lang, id)
  const ex = info.word
  const strokes = strokesOf(`letter-${id}`)
  const say = sand && ex && info.sound
    ? sandSay(info.sound, ex, lang)
    : lang === 'ro'
      ? `Desenează litera ${info.name}${ex ? `, ca în ${ex.text}` : ''}! ${start(strokes, lang)}`
      : `Draw the letter ${info.name}${ex ? `, like in ${ex.text}` : ''}! ${start(strokes, lang)}`
  return {
    id: `t${i}`,
    kind: 'trace',
    mode: sand ? 'sand' : 'letter',
    glyph: `letter-${id}`,
    tol: tolFor(sand ? 'sand' : 'letter', age),
    doneSay: sand && ex && info.sound ? sandDone(info.name, info.sound, ex, lang) : lang === 'ro' ? `Ai desenat litera ${info.name}.` : `You drew the letter ${info.name}.`,
    letter: info,
    instruction: { say, word: id, picture: ex ? { kind: 'emoji', emoji: ex.emoji } : { kind: 'emoji', emoji: '✏️' } },
  }
}

/** The 5 letters of a round: 4 plain ones and 1 with a diacritic (Romanian), different from each other */
function pickLetters(rng: Rng, ids: readonly string[], lang: LittleLang): string[] {
  if (lang !== 'ro') return sample(rng, ids, ROUND_TASKS)
  const marked = ids.filter((x) => DIACRITIC_LETTERS.includes(x))
  const plain = ids.filter((x) => !DIACRITIC_LETTERS.includes(x))
  return shuffle(rng, [pick(rng, marked), ...sample(rng, plain, ROUND_TASKS - 1)])
}

/** letters that can be traced: Romanian alphabet (31), English alphabet (26, no diacritics) */
export const traceLetters = (lang: LittleLang): string[] => (lang === 'ro' ? TRACE_LETTERS : TRACE_LETTERS.filter((x) => /^[A-Z]$/.test(x)))

/** letters that have a sound and an example word (the sandpaper level) */
export const soundLettersOf = (lang: LittleLang): string[] => lexiconFor(lang).letters.map((x) => x.id)

/** The round for `level`: ROUND_TASKS tasks */
export function makeRound({ level, age, lang, seed }: LittleRoundInput): TraceTask[] {
  const rng = mulberry32(seed)
  switch (level) {
    case 1:
      return spread(rng, age === '3-4' ? LINES_YOUNG : LINES_OLD, ROUND_TASKS).map((g, i) => lineTask(i, g, age, lang))
    case 2:
      return spread(rng, age === '3-4' ? CURVES_YOUNG : CURVES_OLD, ROUND_TASKS).map((g, i) => curveTask(i, g, age, lang))
    case 3:
      return spread(rng, SHAPES_ALL, ROUND_TASKS).map((s, i) => shapeTask(i, s, age, lang))
    case 4:
      return spread(rng, age === '3-4' ? DIGITS_YOUNG : DIGITS_OLD, ROUND_TASKS).map((n, i) => digitTask(i, n, age, lang))
    case 5:
      return pickLetters(rng, traceLetters(lang), lang).map((id, i) => letterTask(i, id, age, lang, false))
    default:
      return pickLetters(rng, soundLettersOf(lang), lang).map((id, i) => letterTask(i, id, age, lang, true))
  }
}

