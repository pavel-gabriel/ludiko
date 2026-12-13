import { describe, expect, it } from 'vitest'
import { NEVER_SAY } from '@/little/feedback'
import { levelsFor } from '@/little/adaptive'
import { getLittleGame } from '@/little/registry'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'
import {
  DIACRITIC_LETTERS,
  EXTRA_NAMES_EN,
  EXTRA_NAMES_RO,
  LETTERS_EN,
  LETTERS_RO,
  WORDS_EN,
  WORDS_RO,
  confusable,
  letterName,
  lexiconFor,
  soundWords,
  wordById,
} from '@/little/games/sounds-letters/data'
import { syllabify } from '@/little/games/sounds-letters/syllables'
import { MAX_CLAPS, makeRound, type SoundsLettersTask } from '@/little/games/sounds-letters/generator'

const SEEDS = Array.from({ length: 120 }, (_, i) => i * 6007 + 5)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const CEDILLA = /[ŞşŢţ]/
const def = getLittleGame('sounds-letters')!

describe('Sunete și litere: words and syllables', () => {
  it('every Romanian word: the curated split joins back to the word and agrees with the rule-based syllabifier', () => {
    for (const w of WORDS_RO) {
      expect(w.syl.join(''), w.id).toBe(w.text)
      expect(syllabify(w.text), `${w.text}: ${w.syl.join('-')}`).toEqual(w.syl)
      expect(w.syl.length).toBeGreaterThanOrEqual(1)
      expect(w.syl.length).toBeLessThanOrEqual(4)
    }
  })

  it('the known splits (spot check against a dictionary)', () => {
    const split = (id: string) => WORDS_RO.find((w) => w.id === id)!.syl.join('-')
    expect(split('masina')).toBe('ma-și-nă')
    expect(split('pisica')).toBe('pi-si-că')
    expect(split('bicicleta')).toBe('bi-ci-cle-tă')
    expect(split('inghetata')).toBe('în-ghe-ța-tă')
    expect(split('umbrela')).toBe('um-bre-lă')
    expect(split('zebra')).toBe('ze-bră')
    expect(split('avion')).toBe('a-vi-on')
    expect(split('oaie')).toBe('oa-ie')
    expect(split('soare')).toBe('soa-re')
    expect(split('tractor')).toBe('trac-tor')
    expect(split('tantar')).toBe('țân-țar')
    expect(split('mar')).toBe('măr')
  })

  it('English words: syllables join to the word, each has a vowel, 1–4 syllables', () => {
    for (const w of WORDS_EN) {
      expect(w.syl.join(''), w.id).toBe(w.text)
      for (const s of w.syl) expect(s, w.id).toMatch(/[aeiouy]/)
      expect(w.syl.length).toBeGreaterThanOrEqual(1)
      expect(w.syl.length).toBeLessThanOrEqual(4)
    }
    expect(WORDS_EN.find((w) => w.id === 'elephant')!.syl).toEqual(['el', 'e', 'phant'])
  })

  it('both lists: unique ids, one picture per word, no cedilla letters, every length of syllables is present', () => {
    for (const lang of LANGS) {
      const { words } = lexiconFor(lang)
      expect(new Set(words.map((w) => w.id)).size).toBe(words.length)
      expect(new Set(words.map((w) => w.emoji)).size, `${lang} pictures`).toBe(words.length)
      for (const w of words) {
        expect(w.text).not.toMatch(CEDILLA)
        expect(w.first).toBe(w.text[0].toLocaleUpperCase('ro'))
      }
      for (let n = 1; n <= 4; n++) expect(words.filter((w) => w.syl.length === n).length, `${lang} ${n} syllables`).toBeGreaterThanOrEqual(3)
    }
  })

  it('a word that starts with C or G in the sound list has the hard sound (before a, ă, o, u)', () => {
    for (const w of WORDS_RO.filter((x) => x.fs && (x.first === 'C' || x.first === 'G'))) expect(w.text[1], w.id).toMatch(/[aăou]/)
  })
})

describe('Sunete și litere: letters', () => {
  it('Romanian: the letters with sounds include Ă Â Î Ș Ț, comma-below, never the cedilla', () => {
    const ids = LETTERS_RO.map((l) => l.id)
    for (const x of DIACRITIC_LETTERS) expect(ids).toContain(x)
    expect(ids.join('')).not.toMatch(CEDILLA)
    expect(ids).toContain('Ș') // Ș
    expect(ids).toContain('Ț') // Ț
    expect(new Set(ids).size).toBe(ids.length)
    for (const le of LETTERS_RO) expect(le.lower).toBe(le.id.toLocaleLowerCase('ro'))
  })

  it('all 31 letters of the Romanian alphabet have a name (26 with sound + J Q W X Y)', () => {
    expect(LETTERS_RO).toHaveLength(26)
    expect(Object.keys(EXTRA_NAMES_RO).sort()).toEqual(['J', 'Q', 'W', 'X', 'Y'])
    for (const id of [...LETTERS_RO.map((l) => l.id), ...Object.keys(EXTRA_NAMES_RO)]) expect(letterName('ro', id).length).toBeGreaterThan(0)
    for (const id of [...LETTERS_EN.map((l) => l.id), ...Object.keys(EXTRA_NAMES_EN)]) expect(letterName('en', id).length).toBeGreaterThan(0)
  })

  it('every letter has an example word that contains it (starts with it, except Ă and Â)', () => {
    for (const lang of LANGS) {
      const lex = lexiconFor(lang)
      for (const le of lex.letters) {
        const w = wordById(lex, le.wordId)
        expect(w.text, `${lang} ${le.id}`).toContain(le.lower)
        if (!['Ă', 'Â'].includes(le.id)) expect(w.first).toBe(le.id)
        expect(le.name.length).toBeGreaterThan(0)
        expect(le.sound.length).toBeGreaterThan(1)
      }
    }
  })

  it('look-alike letters are recognised (A Ă Â, I Î, S Ș, T Ț)', () => {
    expect(confusable('A', 'Ă')).toBe(true)
    expect(confusable('T', 'Ț')).toBe(true)
    expect(confusable('A', 'M')).toBe(false)
    expect(confusable('A', 'A')).toBe(false)
  })

  it('there are enough words for every first-sound task', () => {
    for (const lang of LANGS) {
      const sw = soundWords(lexiconFor(lang))
      const byFirst = new Map<string, number>()
      for (const w of sw) byFirst.set(w.first, (byFirst.get(w.first) ?? 0) + 1)
      expect([...byFirst.values()].filter((n) => n >= 2).length, lang).toBeGreaterThanOrEqual(6)
    }
  })
})

const check = (t: SoundsLettersTask, age: LittleAge, lang: LittleLang, level: number) => {
  const lex = lexiconFor(lang)
  expect(t.instruction.say.length).toBeGreaterThan(8)
  expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object/)
  expect(t.instruction.say).not.toMatch(CEDILLA)
  for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
  switch (t.kind) {
    case 'hear': {
      expect(t.options.length).toBe(age === '3-4' && Number(t.id.slice(1)) < 3 ? 2 : 3)
      expect(new Set(t.options.map((o) => o.word.first)).size).toBe(t.options.length)
      expect(new Set(t.options.map((o) => o.word.emoji)).size).toBe(t.options.length)
      expect(t.options.filter((o) => o.id === t.answer)).toHaveLength(1)
      const right = t.options.find((o) => o.id === t.answer)!
      expect(t.instruction.say).toContain(right.word.text)
      break
    }
    case 'clap': {
      expect(t.word.syl.length).toBeLessThanOrEqual(MAX_CLAPS[age])
      expect(t.options).toEqual(Array.from({ length: MAX_CLAPS[age] }, (_, k) => k + 1))
      expect(t.options).toContain(t.word.syl.length)
      expect(t.instruction.say).toContain(t.word.syl.join(', '))
      break
    }
    case 'sound-pic': {
      expect(t.options).toHaveLength(3)
      const right = t.options.find((o) => o.id === t.answer)!
      expect(right.word.first).toBe(t.word.first)
      expect(right.word.id).not.toBe(t.word.id)
      for (const o of t.options.filter((x) => x.id !== t.answer)) expect(o.word.first).not.toBe(t.word.first)
      expect(new Set(t.options.map((o) => o.word.first)).size).toBe(3)
      expect(t.letter.id).toBe(t.word.first)
      expect(t.instruction.say).toContain(t.letter.sound)
      break
    }
    case 'sound-letter': {
      expect(t.options).toHaveLength(3)
      expect(t.options.find((o) => o.id === t.answer)!.letter.id).toBe(t.word.first)
      expect(new Set(t.options.map((o) => o.letter.id)).size).toBe(3)
      for (const o of t.options) if (o.letter.id !== t.word.first) expect(confusable(o.letter.id, t.word.first)).toBe(false)
      break
    }
    case 'letter': {
      const i = Number(t.id.slice(1))
      expect(t.options).toHaveLength(i < 3 ? 3 : 4)
      expect(new Set(t.options.map((o) => o.letter.id)).size).toBe(t.options.length)
      expect(t.options.find((o) => o.id === t.answer)!.letter.id).toBe(t.letter.id)
      if (i < 3) for (const o of t.options) expect(confusable(o.letter.id, t.letter.id)).toBe(false)
      if (i < 2) expect(DIACRITIC_LETTERS).not.toContain(t.letter.id)
      expect(t.instruction.say).toContain(t.letter.name)
      expect(t.instruction.say).toContain(wordById(lex, t.letter.wordId).text)
      break
    }
    case 'case': {
      expect(t.options).toHaveLength(3)
      expect(t.options.find((o) => o.id === t.answer)!.letter.id).toBe(t.letter.id)
      expect(new Set(t.options.map((o) => o.letter.id)).size).toBe(3)
      expect(t.shown).toBe(Number(t.id.slice(1)) < 3 ? 'upper' : 'lower')
      break
    }
  }
  void level
}

describe('Sunete și litere: generator', () => {
  it('is deterministic for a seed', () => {
    const a = makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 42 })
    expect(makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 42 })).toEqual(a)
    expect(makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 43 })).not.toEqual(a)
  })

  it(`levels follow the registry: 3–4 get 1–2, 5–6 get 1–5`, () => {
    expect(levelsFor(def, '3-4')).toEqual([1, 2])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5])
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks of the right kind`, () => {
    const kinds: Record<number, string[]> = { 1: ['hear'], 2: ['clap'], 3: ['sound-pic', 'sound-letter'], 4: ['letter'], 5: ['case'] }
    for (const age of AGES)
      for (const level of levelsFor(def, age))
        for (const lang of LANGS)
          for (const seed of SEEDS) {
            const tasks = makeRound({ level, age, lang, seed })
            expect(tasks).toHaveLength(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
            for (const t of tasks) {
              expect(kinds[level]).toContain(t.kind)
              check(t, age, lang, level)
            }
          }
  })

  it('no word or letter repeats inside a round (when the list allows)', () => {
    for (const lang of LANGS)
      for (const seed of SEEDS) {
        const hear = makeRound({ level: 1, age: '5-6', lang, seed })
        const targets = hear.map((t) => (t.kind === 'hear' ? t.options.find((o) => o.id === t.answer)!.word.id : ''))
        expect(new Set(targets).size).toBe(ROUND_TASKS)
        const letters = makeRound({ level: 4, age: '5-6', lang, seed }).map((t) => (t.kind === 'letter' ? t.letter.id : ''))
        expect(new Set(letters).size).toBe(ROUND_TASKS)
      }
  })

  it('clapping: 3–4 year olds only get words of up to 3 syllables; 5–6 also meet 4; neighbours differ in length', () => {
    const lens = new Set<number>()
    for (const seed of SEEDS) {
      const young = makeRound({ level: 2, age: '3-4', lang: 'ro', seed }).map((t) => (t.kind === 'clap' ? t.word.syl.length : 0))
      expect(Math.max(...young)).toBeLessThanOrEqual(3)
      const old = makeRound({ level: 2, age: '5-6', lang: 'ro', seed }).map((t) => (t.kind === 'clap' ? t.word.syl.length : 0))
      old.forEach((n) => lens.add(n))
      for (let i = 1; i < old.length; i++) expect(old[i]).not.toBe(old[i - 1])
    }
    expect([...lens].sort()).toEqual([1, 2, 3, 4])
  })

  it('letter tasks reach the diacritic letters, and the first-sound tasks speak the sound next to the word', () => {
    const seen = new Set<string>()
    for (const seed of SEEDS) for (const t of makeRound({ level: 4, age: '5-6', lang: 'ro', seed })) if (t.kind === 'letter') seen.add(t.letter.id)
    for (const x of DIACRITIC_LETTERS) expect(seen.has(x), x).toBe(true)
    const t = makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 7 })[0]
    expect(t.instruction.say).toMatch(/Cu ce sunet începe/)
  })
})
