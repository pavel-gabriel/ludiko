/**
 * "Sunete și litere": pure, seeded round generator (tests/littleSoundsLetters.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 "Ce auzi?" (hear a word, tap its picture) · 2 clap the syllables · 3 (5–6 ani) first sound ·
 * 4 (5–6) hear a letter, tap it · 5 (5–6) match big and small letters. English runs the same tasks with English words
 * and the English alphabet (no diacritic letters).
 */
import { roNumber } from '@/ui/speech/speechText'
import { capitalize } from '../../agreement'
import { mulberry32, pick, sample, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask } from '../../types'
import { DIACRITIC_LETTERS, confusable, lexiconFor, soundWords, wordById, type LetterDef, type Lexicon, type WordDef } from './data'

/** Longest word (in syllables) per age for the clapping task */
export const MAX_CLAPS: Record<LittleAge, number> = { '3-4': 3, '5-6': 4 }

export interface WordOption {
  id: string
  word: WordDef
}
export interface LetterOption {
  id: string
  letter: LetterDef
}

/** hear a word, tap its picture */
export interface HearTask extends LittleTask {
  kind: 'hear'
  options: WordOption[]
  answer: string
}

/** clap once per syllable, then choose how many claps */
export interface ClapTask extends LittleTask {
  kind: 'clap'
  word: WordDef
  /** the numbers offered (1..max) */
  options: number[]
}

/** which picture starts with the same sound as the shown word */
export interface SoundPicTask extends LittleTask {
  kind: 'sound-pic'
  word: WordDef
  letter: LetterDef
  options: WordOption[]
  answer: string
}

/** which letter does the shown word start with */
export interface SoundLetterTask extends LittleTask {
  kind: 'sound-letter'
  word: WordDef
  letter: LetterDef
  options: LetterOption[]
  answer: string
}

/** hear a letter, tap the big letter */
export interface LetterTask extends LittleTask {
  kind: 'letter'
  letter: LetterDef
  options: LetterOption[]
  answer: string
}

/** big ↔ small letter */
export interface CaseTask extends LittleTask {
  kind: 'case'
  letter: LetterDef
  /** what is shown big on top ('upper' = a capital, answer is the small one) */
  shown: 'upper' | 'lower'
  options: LetterOption[]
  answer: string
}

export type SoundsLettersTask = HearTask | ClapTask | SoundPicTask | SoundLetterTask | LetterTask | CaseTask

/* ------------------------------------------------------------------ sentences (ro first, en) */


export const say = {
  hear: (w: WordDef, lang: LittleLang) => (lang === 'ro' ? `Ascultă: ${w.text}. Atinge poza!` : `Listen: ${w.text}. Tap the picture!`),
  /** a picture tapped by mistake / the right one: its word, said again */
  named: (w: WordDef) => `${capitalize(w.text)}.`,
  clap: (w: WordDef, lang: LittleLang) =>
    lang === 'ro'
      ? `Ascultă: ${w.syl.join(', ')}. Bate toba o dată la fiecare silabă!`
      : `Listen: ${w.syl.join(', ')}. Tap the drum once for every syllable!`,
  howMany: (lang: LittleLang) => (lang === 'ro' ? 'Câte bătăi ai dat?' : 'How many claps?'),
  /** "Mașină are trei silabe." */
  syllables: (w: WordDef, lang: LittleLang) => {
    const n = w.syl.length
    if (lang === 'en') return `${capitalize(w.text)} has ${roEn(n)} ${n === 1 ? 'syllable' : 'syllables'}.`
    return `${capitalize(w.text)} are ${roNumber(n, true)} ${n === 1 ? 'silabă' : 'silabe'}.`
  },
  firstSoundPic: (w: WordDef, le: LetterDef, options: WordDef[], lang: LittleLang) => {
    const list = options.map((o) => o.text)
    const listed = lang === 'ro' ? `${list.slice(0, -1).join(', ')} sau ${list[list.length - 1]}` : `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}`
    return lang === 'ro'
      ? `Cu ce sunet începe ${w.text}? ${le.sound}, ${w.text}! Care începe tot cu ${le.sound}: ${listed}?`
      : `Which sound does ${w.text} start with? ${le.sound}, ${w.text}! Which one starts with ${le.sound} too: ${listed}?`
  },
  firstSoundLetter: (w: WordDef, le: LetterDef, lang: LittleLang) =>
    lang === 'ro'
      ? `Cu ce sunet începe ${w.text}? ${le.sound}, ${w.text}! Atinge litera care face sunetul ${le.sound}.`
      : `Which sound does ${w.text} start with? ${le.sound}, ${w.text}! Tap the letter that says ${le.sound}.`,
  /** said after the right first-sound answer */
  startsWith: (w: WordDef, le: LetterDef, lang: LittleLang) =>
    lang === 'ro' ? `${capitalize(w.text)} începe cu ${le.sound}.` : `${capitalize(w.text)} starts with ${le.sound}.`,
  /** "A, aaa, ca în albină." */
  letterExample: (le: LetterDef, ex: WordDef, lang: LittleLang) =>
    lang === 'ro' ? `${le.name}, ${le.sound}, ca în ${ex.text}.` : `${le.name}, ${le.sound}, like in ${ex.text}.`,
  letter: (le: LetterDef, ex: WordDef, lang: LittleLang) =>
    lang === 'ro'
      ? `Ascultă: litera ${le.name}, ${le.sound}, ca în ${ex.text}. Unde este litera ${le.name}?`
      : `Listen: the letter ${le.name}, ${le.sound}, like in ${ex.text}. Where is the letter ${le.name}?`,
  /** a letter tapped by mistake: its own name and sound */
  thisLetter: (le: LetterDef, lang: LittleLang) => (lang === 'ro' ? `Aceasta este litera ${le.name}, ${le.sound}.` : `That is the letter ${le.name}, ${le.sound}.`),
  caseUpper: (le: LetterDef, lang: LittleLang) =>
    lang === 'ro'
      ? `Aceasta este litera ${le.name} mare. Unde este litera ${le.name} mică?`
      : `This is the big letter ${le.name}. Where is the small letter ${le.name}?`,
  caseLower: (le: LetterDef, lang: LittleLang) =>
    lang === 'ro'
      ? `Aceasta este litera ${le.name} mică. Unde este litera ${le.name} mare?`
      : `This is the small letter ${le.name}. Where is the big letter ${le.name}?`,
}

const EN_NUM = ['zero', 'one', 'two', 'three', 'four']
const roEn = (n: number) => EN_NUM[n] ?? String(n)

/* ------------------------------------------------------------------ tasks */

function hear(rng: Rng, i: number, age: LittleAge, lang: LittleLang, lex: Lexicon, used: Set<string>): HearTask {
  const count = age === '3-4' && i < 3 ? 2 : 3
  const target = pickFresh(rng, lex.words, used)
  /* distractors start with other letters, so the sound of the word tells them apart */
  const others = lex.words.filter((x) => x.first !== target.first)
  const picks = sample(rng, uniqueByFirst(others), count - 1)
  const words = shuffle(rng, [target, ...picks])
  const options = words.map((word, k) => ({ id: `t${i}-${k}`, word }))
  return {
    id: `t${i}`,
    kind: 'hear',
    options,
    answer: options[words.indexOf(target)].id,
    instruction: { say: say.hear(target, lang), word: target.text, picture: { kind: 'emoji', emoji: '👂' } },
  }
}

function clap(rng: Rng, i: number, age: LittleAge, lang: LittleLang, lex: Lexicon, used: Set<string>, counts: number[]): ClapTask {
  const max = MAX_CLAPS[age]
  /* a different number of syllables from the one before, when possible */
  const want = counts.length > 0 ? counts[counts.length - 1] : -1
  const pool = lex.words.filter((x) => x.syl.length <= max && x.syl.length !== want)
  const target = pickFresh(rng, pool, used)
  counts.push(target.syl.length)
  return {
    id: `t${i}`,
    kind: 'clap',
    word: target,
    options: Array.from({ length: max }, (_, k) => k + 1),
    instruction: { say: say.clap(target, lang), word: target.syl.join(' · '), picture: { kind: 'emoji', emoji: target.emoji } },
  }
}

function soundPic(rng: Rng, i: number, lang: LittleLang, lex: Lexicon, used: Set<string>): SoundPicTask {
  const sw = soundWords(lex)
  /* a target needs a partner that starts with the same letter */
  const pairable = sw.filter((x) => sw.some((y) => y.first === x.first && y.id !== x.id))
  const target = pickFresh(rng, pairable, used)
  const partner = pick(rng, sw.filter((y) => y.first === target.first && y.id !== target.id))
  const others = uniqueByFirst(sw.filter((y) => y.first !== target.first))
  const words = shuffle(rng, [partner, ...sample(rng, others, 2)])
  const options = words.map((word, k) => ({ id: `t${i}-${k}`, word }))
  const letter = lex.letters.find((x) => x.id === target.first) as LetterDef
  return {
    id: `t${i}`,
    kind: 'sound-pic',
    word: target,
    letter,
    options,
    answer: options[words.indexOf(partner)].id,
    instruction: { say: say.firstSoundPic(target, letter, words, lang), word: target.text, picture: { kind: 'emoji', emoji: target.emoji } },
  }
}

function soundLetter(rng: Rng, i: number, lang: LittleLang, lex: Lexicon, used: Set<string>): SoundLetterTask {
  const target = pickFresh(rng, soundWords(lex), used)
  const letter = lex.letters.find((x) => x.id === target.first) as LetterDef
  const others = sample(rng, lex.letters.filter((x) => x.id !== letter.id && !confusable(x.id, letter.id)), 2)
  const letters = shuffle(rng, [letter, ...others])
  const options = letters.map((le, k) => ({ id: `t${i}-${k}`, letter: le }))
  return {
    id: `t${i}`,
    kind: 'sound-letter',
    word: target,
    letter,
    options,
    answer: options[letters.indexOf(letter)].id,
    instruction: { say: say.firstSoundLetter(target, letter, lang), word: target.text, picture: { kind: 'emoji', emoji: target.emoji } },
  }
}

/** a letter to practise: the first tasks use plain letters, the later ones any (the diacritic ones appear too) */
function pickLetter(rng: Rng, i: number, lex: Lexicon, used: Set<string>): LetterDef {
  const plain = lex.letters.filter((x) => !DIACRITIC_LETTERS.includes(x.id))
  const pool = i < 2 ? plain : lex.letters
  const fresh = pool.filter((x) => !used.has(x.id))
  const le = pick(rng, fresh.length > 0 ? fresh : pool)
  used.add(le.id)
  return le
}

function letterOptions(rng: Rng, lex: Lexicon, letter: LetterDef, count: number, keepApart: boolean): LetterDef[] {
  const pool = lex.letters.filter((x) => x.id !== letter.id && !(keepApart && confusable(x.id, letter.id)))
  return shuffle(rng, [letter, ...sample(rng, pool, count - 1)])
}

function letterTask(rng: Rng, i: number, lang: LittleLang, lex: Lexicon, used: Set<string>): LetterTask {
  const letter = pickLetter(rng, i, lex, used)
  const ex = wordById(lex, letter.wordId)
  const letters = letterOptions(rng, lex, letter, i < 3 ? 3 : 4, i < 3)
  const options = letters.map((le, k) => ({ id: `t${i}-${k}`, letter: le }))
  return {
    id: `t${i}`,
    kind: 'letter',
    letter,
    options,
    answer: options[letters.indexOf(letter)].id,
    instruction: { say: say.letter(letter, ex, lang), word: letter.id, picture: { kind: 'emoji', emoji: ex.emoji } },
  }
}

function caseTask(rng: Rng, i: number, lang: LittleLang, lex: Lexicon, used: Set<string>): CaseTask {
  const letter = pickLetter(rng, i, lex, used)
  const shown = i < 3 ? 'upper' : 'lower'
  const letters = letterOptions(rng, lex, letter, 3, i < 2)
  const options = letters.map((le, k) => ({ id: `t${i}-${k}`, letter: le }))
  const ex = wordById(lex, letter.wordId)
  return {
    id: `t${i}`,
    kind: 'case',
    letter,
    shown,
    options,
    answer: options[letters.indexOf(letter)].id,
    instruction: {
      say: shown === 'upper' ? say.caseUpper(letter, lang) : say.caseLower(letter, lang),
      word: shown === 'upper' ? letter.id : letter.lower,
      picture: { kind: 'emoji', emoji: ex.emoji },
    },
  }
}

/* ------------------------------------------------------------------ helpers */

/** A word not used yet in this round (when the list allows) */
function pickFresh(rng: Rng, pool: readonly WordDef[], used: Set<string>): WordDef {
  const fresh = pool.filter((x) => !used.has(x.id))
  const w = pick(rng, fresh.length > 0 ? fresh : pool)
  used.add(w.id)
  return w
}

/** One word per first letter (so two distractors never share a first sound) */
function uniqueByFirst(words: readonly WordDef[]): WordDef[] {
  const seen = new Set<string>()
  return words.filter((x) => (seen.has(x.first) ? false : (seen.add(x.first), true)))
}

/** The round for `level`: ROUND_TASKS tasks */
export function makeRound({ level, age, lang, seed }: LittleRoundInput): SoundsLettersTask[] {
  const rng = mulberry32(seed)
  const lex = lexiconFor(lang)
  const used = new Set<string>()
  const counts: number[] = []
  const tasks: SoundsLettersTask[] = []
  for (let i = 0; i < ROUND_TASKS; i++) {
    switch (level) {
      case 1:
        tasks.push(hear(rng, i, age, lang, lex, used))
        break
      case 2:
        tasks.push(clap(rng, i, age, lang, lex, used, counts))
        break
      case 3:
        tasks.push(i === 2 || i === 4 ? soundLetter(rng, i, lang, lex, used) : soundPic(rng, i, lang, lex, used))
        break
      case 4:
        tasks.push(letterTask(rng, i, lang, lex, used))
        break
      default:
        tasks.push(caseTask(rng, i, lang, lex, used))
    }
  }
  return tasks
}

