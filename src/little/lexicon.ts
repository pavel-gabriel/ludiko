/**
 * Words of the little-kids games: colours, shapes, toys and countable things, with Romanian gender and the forms the
 * agreement helper (agreement.ts) needs. Own wording (docs/LEGAL_CONTENT_POLICY.md: `licence: OWN`). Pure data.
 *
 * Romanian has three genders. A neuter noun behaves as masculine in the singular and as feminine in the plural:
 * "balonul roșu", "baloanele roșii"; "două baloane".
 */
import type { ColorId, ShapeId, ToyId } from './types'

export type Gender = 'm' | 'f' | 'n'

export interface RoNoun {
  gender: Gender
  /** indefinite singular: "minge" */
  sg: string
  /** definite singular: "mingea" */
  def: string
  /** indefinite plural: "mingi" */
  pl: string
  /** definite plural: "mingile" */
  defPl: string
}

export interface EnNoun {
  sg: string
  pl: string
}

export interface Noun {
  ro: RoNoun
  en: EnNoun
}

const n = (gender: Gender, sg: string, def: string, pl: string, defPl: string, enSg: string, enPl: string): Noun => ({
  ro: { gender, sg, def, pl, defPl },
  en: { sg: enSg, pl: enPl },
})

/* ------------------------------------------------------------------ colours */

/** Adjective forms: masculine sg, feminine sg, masculine pl, feminine pl (neuter = m sg / f pl) */
export interface RoAdjective {
  m: string
  f: string
  mPl: string
  fPl: string
}

export interface ColorDef {
  id: ColorId
  /** Fill colour of the drawings: strong and clearly different from each other */
  hex: string
  ro: RoAdjective
  en: string
}

const adj = (m: string, f: string, mPl: string, fPl: string): RoAdjective => ({ m, f, mPl, fPl })

export const COLORS: Record<ColorId, ColorDef> = {
  red: { id: 'red', hex: '#E53935', ro: adj('roșu', 'roșie', 'roșii', 'roșii'), en: 'red' },
  yellow: { id: 'yellow', hex: '#FDD835', ro: adj('galben', 'galbenă', 'galbeni', 'galbene'), en: 'yellow' },
  blue: { id: 'blue', hex: '#1E88E5', ro: adj('albastru', 'albastră', 'albaștri', 'albastre'), en: 'blue' },
  green: { id: 'green', hex: '#43A047', ro: adj('verde', 'verde', 'verzi', 'verzi'), en: 'green' },
  orange: { id: 'orange', hex: '#FB8C00', ro: adj('portocaliu', 'portocalie', 'portocalii', 'portocalii'), en: 'orange' },
  purple: { id: 'purple', hex: '#8E24AA', ro: adj('mov', 'mov', 'mov', 'mov'), en: 'purple' },
  pink: { id: 'pink', hex: '#F06292', ro: adj('roz', 'roz', 'roz', 'roz'), en: 'pink' },
  brown: { id: 'brown', hex: '#8D6E63', ro: adj('maro', 'maro', 'maro', 'maro'), en: 'brown' },
  white: { id: 'white', hex: '#FFFFFF', ro: adj('alb', 'albă', 'albi', 'albe'), en: 'white' },
  black: { id: 'black', hex: '#212121', ro: adj('negru', 'neagră', 'negri', 'negre'), en: 'black' },
}

/** The 8 colours the games play with (white and black are kept for later games) */
export const PLAY_COLORS: readonly ColorId[] = ['red', 'yellow', 'blue', 'green', 'orange', 'purple', 'pink', 'brown']
/** The first colours for the youngest: the four most different ones */
export const FIRST_COLORS: readonly ColorId[] = ['red', 'yellow', 'blue', 'green']

/* ------------------------------------------------------------------ shapes */

export const SHAPES: Record<ShapeId, Noun> = {
  circle: n('n', 'cerc', 'cercul', 'cercuri', 'cercurile', 'circle', 'circles'),
  square: n('n', 'pătrat', 'pătratul', 'pătrate', 'pătratele', 'square', 'squares'),
  triangle: n('n', 'triunghi', 'triunghiul', 'triunghiuri', 'triunghiurile', 'triangle', 'triangles'),
  rectangle: n('n', 'dreptunghi', 'dreptunghiul', 'dreptunghiuri', 'dreptunghiurile', 'rectangle', 'rectangles'),
  star: n('f', 'stea', 'steaua', 'stele', 'stelele', 'star', 'stars'),
  heart: n('f', 'inimă', 'inima', 'inimi', 'inimile', 'heart', 'hearts'),
  oval: n('n', 'oval', 'ovalul', 'ovale', 'ovalele', 'oval', 'ovals'),
  rhombus: n('n', 'romb', 'rombul', 'romburi', 'romburile', 'diamond', 'diamonds'),
}
export const SHAPE_IDS = Object.keys(SHAPES) as ShapeId[]
/** The first shapes for the youngest */
export const FIRST_SHAPES: readonly ShapeId[] = ['circle', 'square', 'triangle', 'star', 'heart']

/* ------------------------------------------------------------------ toys (drawn in any colour) */

export const TOYS: Record<ToyId, Noun> = {
  balloon: n('n', 'balon', 'balonul', 'baloane', 'baloanele', 'balloon', 'balloons'),
  ball: n('f', 'minge', 'mingea', 'mingi', 'mingile', 'ball', 'balls'),
  block: n('n', 'cub', 'cubul', 'cuburi', 'cuburile', 'block', 'blocks'),
  flower: n('f', 'floare', 'floarea', 'flori', 'florile', 'flower', 'flowers'),
  fish: n('m', 'pește', 'peștele', 'pești', 'peștii', 'fish', 'fish'),
  car: n('f', 'mașinuță', 'mașinuța', 'mașinuțe', 'mașinuțele', 'car', 'cars'),
  tshirt: n('n', 'tricou', 'tricoul', 'tricouri', 'tricourile', 'T-shirt', 'T-shirts'),
}
export const TOY_IDS = Object.keys(TOYS) as ToyId[]

/* ------------------------------------------------------------------ general words */

export const WORDS = {
  toy: n('f', 'jucărie', 'jucăria', 'jucării', 'jucăriile', 'toy', 'toys'),
  basket: n('n', 'coș', 'coșul', 'coșuri', 'coșurile', 'basket', 'baskets'),
  color: n('f', 'culoare', 'culoarea', 'culori', 'culorile', 'colour', 'colours'),
  shape: n('f', 'formă', 'forma', 'forme', 'formele', 'shape', 'shapes'),
  dot: n('n', 'punct', 'punctul', 'puncte', 'punctele', 'dot', 'dots'),
} as const

/* ------------------------------------------------------------------ things to count (emoji pictures) */

export interface Thing extends Noun {
  id: string
  emoji: string
}

const thing = (id: string, emoji: string, noun: Noun): Thing => ({ id, emoji, ...noun })

/** Emoji pictures (system font, no third-party asset) with their Romanian nouns */
export const THINGS: readonly Thing[] = [
  thing('apple', '🍎', n('n', 'măr', 'mărul', 'mere', 'merele', 'apple', 'apples')),
  thing('duck', '🦆', n('f', 'rață', 'rața', 'rațe', 'rațele', 'duck', 'ducks')),
  thing('star', '⭐', n('f', 'stea', 'steaua', 'stele', 'stelele', 'star', 'stars')),
  thing('fish', '🐟', n('m', 'pește', 'peștele', 'pești', 'peștii', 'fish', 'fish')),
  thing('balloon', '🎈', n('n', 'balon', 'balonul', 'baloane', 'baloanele', 'balloon', 'balloons')),
  thing('flower', '🌸', n('f', 'floare', 'floarea', 'flori', 'florile', 'flower', 'flowers')),
  thing('banana', '🍌', n('f', 'banană', 'banana', 'banane', 'bananele', 'banana', 'bananas')),
  thing('cookie', '🍪', n('n', 'fursec', 'fursecul', 'fursecuri', 'fursecurile', 'cookie', 'cookies')),
  thing('butterfly', '🦋', n('m', 'fluture', 'fluturele', 'fluturi', 'fluturii', 'butterfly', 'butterflies')),
  thing('puppy', '🐶', n('m', 'cățel', 'cățelul', 'căței', 'cățeii', 'puppy', 'puppies')),
  thing('cat', '🐱', n('f', 'pisică', 'pisica', 'pisici', 'pisicile', 'cat', 'cats')),
  thing('carEmoji', '🚗', n('f', 'mașină', 'mașina', 'mașini', 'mașinile', 'car', 'cars')),
  thing('strawberry', '🍓', n('f', 'căpșună', 'căpșuna', 'căpșuni', 'căpșunile', 'strawberry', 'strawberries')),
  thing('ladybird', '🐞', n('f', 'buburuză', 'buburuza', 'buburuze', 'buburuzele', 'ladybird', 'ladybirds')),
  thing('bear', '🧸', n('m', 'ursuleț', 'ursulețul', 'ursuleți', 'ursuleții', 'teddy bear', 'teddy bears')),
]
