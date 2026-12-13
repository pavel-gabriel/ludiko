/**
 * Romanian (and English) agreement for the little-kids games: colour adjectives that agree with the noun
 * ("mingea roșie", "cubul roșu", "triunghiurile albastre"), numerals with the right gender ("un măr, două mere",
 * "doi pești") and plain counting ("unu, doi, trei"). Pure, unit-tested (tests/littleAgreement.test.ts).
 *
 * Counting decision (docs/LITTLE.md): when the child taps objects one by one we count the way kindergartens do,
 * with the plain numerals "unu, doi, trei…" (no noun); when we NAME a quantity we use the numeral that agrees with
 * the noun: "un măr", "o rață", "două mere", "doi pești", "cinci rațe".
 */
import { COLORS, type Gender, type Noun, type RoAdjective } from './lexicon'
import type { ColorId, LittleLang } from './types'

/** Which adjective form a noun takes (neuter = masculine in the singular, feminine in the plural) */
export function adjectiveForm(gender: Gender, plural: boolean): keyof RoAdjective {
  if (!plural) return gender === 'f' ? 'f' : 'm'
  return gender === 'm' ? 'mPl' : 'fPl'
}

/** The colour adjective that agrees with `noun`: colorWord('red', ball) = "roșie" */
export function colorWord(color: ColorId, noun: Noun | null, lang: LittleLang, plural = false): string {
  const c = COLORS[color]
  if (lang === 'en') return c.en
  if (!noun) return c.ro.m
  return c.ro[adjectiveForm(noun.ro.gender, plural)]
}

export interface NounOptions {
  plural?: boolean
  /** "mingea roșie" (default) vs "o minge roșie" / "mingi roșii" */
  definite?: boolean
}

/** The bare noun form */
export function nounForm(noun: Noun, lang: LittleLang, { plural = false, definite = true }: NounOptions = {}): string {
  if (lang === 'en') return (definite ? 'the ' : '') + (plural ? noun.en.pl : noun.en.sg)
  if (plural) return definite ? noun.ro.defPl : noun.ro.pl
  return definite ? noun.ro.def : noun.ro.sg
}

/** Noun + colour: "mingea roșie", "cubul roșu", "triunghiurile albastre"; "the red ball", "the blue triangles" */
export function withColor(noun: Noun, color: ColorId, lang: LittleLang, opts: NounOptions = {}): string {
  const plural = opts.plural ?? false
  const definite = opts.definite ?? true
  if (lang === 'en') return `${definite ? 'the ' : ''}${COLORS[color].en} ${plural ? noun.en.pl : noun.en.sg}`
  return `${nounForm(noun, lang, { plural, definite })} ${colorWord(color, noun, lang, plural)}`
}

/* ------------------------------------------------------------------ numbers */

const RO_COUNT = ['zero', 'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece',
  'unsprezece', 'doisprezece', 'treisprezece', 'paisprezece', 'cincisprezece', 'șaisprezece', 'șaptesprezece',
  'optsprezece', 'nouăsprezece', 'douăzeci']
const EN_COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']

/** Plain counting word ("unu", "doi"…; "one", "two"…), 0–20; larger numbers stay as digits */
export function countWord(n: number, lang: LittleLang): string {
  const list = lang === 'en' ? EN_COUNT : RO_COUNT
  return Number.isInteger(n) && n >= 0 && n < list.length ? list[n] : String(n)
}

/** The numeral before a noun of `gender`: 1 → un/o, 2 → doi/două, 12 → doisprezece/douăsprezece, else as counted */
export function numeral(n: number, gender: Gender, lang: LittleLang): string {
  if (lang === 'en') return countWord(n, 'en')
  const fem = gender !== 'm' // a neuter plural takes the feminine numeral: "două mere"
  if (n === 1) return gender === 'f' ? 'o' : 'un'
  if (n === 2) return fem ? 'două' : 'doi'
  if (n === 12) return fem ? 'douăsprezece' : 'doisprezece'
  return countWord(n, 'ro')
}

/** Romanian puts "de" between a numeral and its noun from 20 on (except 1–19 at the end: 101, 112…) */
export function needsDe(n: number): boolean {
  const rest = n % 100
  return n >= 20 && (rest === 0 || rest >= 20)
}

/** A quantity of a noun: "un măr", "o rață", "două mere", "doi pești", "douăzeci de mere"; "one apple", "two apples" */
export function quantity(n: number, noun: Noun, lang: LittleLang): string {
  if (lang === 'en') return `${countWord(n, 'en')} ${n === 1 ? noun.en.sg : noun.en.pl}`
  const word = n === 1 ? noun.ro.sg : noun.ro.pl
  return `${numeral(n, noun.ro.gender, 'ro')} ${needsDe(n) ? 'de ' : ''}${word}`
}

/** "Este un măr." / "Sunt trei mere." ("There is one apple." / "There are three apples.") */
export function thereAre(n: number, noun: Noun, lang: LittleLang): string {
  if (lang === 'en') return `${n === 1 ? 'There is' : 'There are'} ${quantity(n, noun, 'en')}.`
  return `${n === 1 ? 'Este' : 'Sunt'} ${quantity(n, noun, 'ro')}.`
}

/* ------------------------------------------------------------------ plural words that agree (ro) */

/** "Câți pești?" / "Câte mere?" (a neuter plural is feminine) */
export const howMany = (gender: Gender): string => (gender === 'm' ? 'câți' : 'câte')
/** "mai mulți pești" / "mai multe mere" */
export const many = (gender: Gender): string => (gender === 'm' ? 'mulți' : 'multe')
/** "Pune-i" (pești) / "Pune-le" (mere): the plural object pronoun */
export const themClitic = (gender: Gender): string => (gender === 'm' ? 'i' : 'le')

/** Capitalise the first letter (sentences built from parts) */
export const capitalize = (s: string): string => (s ? s[0].toLocaleUpperCase('ro') + s.slice(1) : s)

/* ------------------------------------------------------------------ degrees and positions ("Mare și mic, sus și jos") */

/** A size/amount adjective with its Romanian forms and the English positive and superlative */
export interface DegreeAdjective {
  ro: RoAdjective
  en: { pos: string; sup: string }
}

/** "mingea mare" / "the big ball" (the adjective agrees with the noun in gender and number) */
export function withAdjective(noun: Noun, adj: DegreeAdjective, lang: LittleLang, opts: NounOptions = {}): string {
  const plural = opts.plural ?? false
  const definite = opts.definite ?? true
  if (lang === 'en') return `${definite ? 'the ' : ''}${adj.en.pos} ${plural ? noun.en.pl : noun.en.sg}`
  return `${nounForm(noun, lang, { plural, definite })} ${adj.ro[adjectiveForm(noun.ro.gender, plural)]}`
}

/** The Romanian article of the superlative: cel / cea / cei / cele (neuter plural = feminine) */
export function superlativeArticle(gender: Gender, plural: boolean): string {
  if (!plural) return gender === 'f' ? 'cea' : 'cel'
  return gender === 'm' ? 'cei' : 'cele'
}

/** "mingea cea mai mare", "creionul cel mai lung", "copacii cei mai înalți"; "the biggest ball" */
export function superlative(noun: Noun, adj: DegreeAdjective, lang: LittleLang, opts: NounOptions = {}): string {
  const plural = opts.plural ?? false
  const definite = opts.definite ?? true
  if (lang === 'en') return `${definite ? 'the ' : ''}${adj.en.sup} ${plural ? noun.en.pl : noun.en.sg}`
  const g = noun.ro.gender
  return `${nounForm(noun, lang, { plural, definite })} ${superlativeArticle(g, plural)} mai ${adj.ro[adjectiveForm(g, plural)]}`
}

/** A landmark noun: besides the usual forms it needs the genitive-dative with the article ("masa" → "mesei") */
export interface Landmark extends Noun {
  ro: Noun['ro'] & { genDef: string }
}

export type PositionId = 'on' | 'under' | 'beside' | 'in' | 'behind' | 'front'

/**
 * Where something is: "pe masă", "sub masă", "lângă cutie", "în cutie", "în spatele cutiei", "în fața cutiei"
 * (on/under/next to/in/behind/in front of; "în spatele"/"în fața" take the genitive: cutia → cutiei).
 * With `attributive` it follows a noun: "pisica de pe masă", "de sub masă", "de lângă cutie", "din cutie",
 * "din spatele cutiei", "din fața cutiei" (the English phrase is the same either way).
 */
export function positionPhrase(pos: PositionId, landmark: Landmark, lang: LittleLang, attributive = false): string {
  if (lang === 'en') {
    const the = `the ${landmark.en.sg}`
    switch (pos) {
      case 'on': return `on ${the}`
      case 'under': return `under ${the}`
      case 'beside': return `next to ${the}`
      case 'in': return `in ${the}`
      case 'behind': return `behind ${the}`
      case 'front': return `in front of ${the}`
    }
  }
  const sg = landmark.ro.sg
  const gen = landmark.ro.genDef
  switch (pos) {
    case 'on': return `${attributive ? 'de pe' : 'pe'} ${sg}`
    case 'under': return `${attributive ? 'de sub' : 'sub'} ${sg}`
    case 'beside': return `${attributive ? 'de lângă' : 'lângă'} ${sg}`
    case 'in': return `${attributive ? 'din' : 'în'} ${sg}`
    case 'behind': return `${attributive ? 'din spatele' : 'în spatele'} ${gen}`
    case 'front': return `${attributive ? 'din fața' : 'în fața'} ${gen}`
  }
}

/** Ordinal position in a line: "primul pui", "prima broască", "ultimul pui", "puiul din mijloc" */
export function linePlace(place: 'first' | 'last' | 'middle', noun: Noun, lang: LittleLang): string {
  if (lang === 'en') {
    return place === 'middle' ? `the ${noun.en.sg} in the middle` : `the ${place} ${noun.en.sg}`
  }
  const fem = noun.ro.gender === 'f'
  if (place === 'middle') return `${noun.ro.def} din mijloc`
  const word = place === 'first' ? (fem ? 'prima' : 'primul') : fem ? 'ultima' : 'ultimul'
  // "primul pui", "prima broască": the ordinal replaces the article
  return `${word} ${noun.ro.sg}`
}
