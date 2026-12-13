import { describe, expect, it } from 'vitest'
import {
  adjectiveForm,
  capitalize,
  colorWord,
  countWord,
  howMany,
  many,
  needsDe,
  numeral,
  quantity,
  themClitic,
  thereAre,
  withColor,
} from '@/little/agreement'
import { COLORS, PLAY_COLORS, SHAPES, THINGS, TOYS, WORDS } from '@/little/lexicon'
import type { ColorId } from '@/little/types'

const thing = (id: string) => THINGS.find((t) => t.id === id)!

describe('colour agreement (ro)', () => {
  it('picks the adjective form from gender and number (neuter = m sg / f pl)', () => {
    expect(adjectiveForm('m', false)).toBe('m')
    expect(adjectiveForm('f', false)).toBe('f')
    expect(adjectiveForm('n', false)).toBe('m')
    expect(adjectiveForm('m', true)).toBe('mPl')
    expect(adjectiveForm('f', true)).toBe('fPl')
    expect(adjectiveForm('n', true)).toBe('fPl')
  })

  it('the examples from the brief: "mingea roșie", "cubul roșu"', () => {
    expect(withColor(TOYS.ball, 'red', 'ro')).toBe('mingea roșie')
    expect(withColor(TOYS.block, 'red', 'ro')).toBe('cubul roșu')
  })

  it('agrees in every gender and number', () => {
    expect(withColor(TOYS.balloon, 'yellow', 'ro')).toBe('balonul galben')
    expect(withColor(TOYS.flower, 'yellow', 'ro')).toBe('floarea galbenă')
    expect(withColor(TOYS.fish, 'blue', 'ro')).toBe('peștele albastru')
    expect(withColor(TOYS.car, 'blue', 'ro')).toBe('mașinuța albastră')
    expect(withColor(TOYS.fish, 'blue', 'ro', { plural: true })).toBe('peștii albaștri')
    expect(withColor(SHAPES.triangle, 'blue', 'ro', { plural: true })).toBe('triunghiurile albastre')
    expect(withColor(SHAPES.star, 'green', 'ro', { plural: true })).toBe('stelele verzi')
    expect(withColor(SHAPES.circle, 'orange', 'ro', { definite: false })).toBe('cerc portocaliu')
    expect(withColor(SHAPES.heart, 'orange', 'ro', { definite: false })).toBe('inimă portocalie')
    expect(withColor(TOYS.ball, 'purple', 'ro')).toBe('mingea mov')
    expect(withColor(TOYS.ball, 'pink', 'ro', { plural: true })).toBe('mingile roz')
    expect(withColor(TOYS.tshirt, 'brown', 'ro')).toBe('tricoul maro')
    expect(withColor(TOYS.ball, 'white', 'ro')).toBe('mingea albă')
    expect(withColor(TOYS.ball, 'black', 'ro')).toBe('mingea neagră')
    expect(withColor(TOYS.block, 'black', 'ro', { plural: true })).toBe('cuburile negre')
    expect(withColor(TOYS.fish, 'black', 'ro', { plural: true })).toBe('peștii negri')
  })

  it('"culoarea roșie" (the colour word itself is feminine)', () => {
    expect(colorWord('red', WORDS.color, 'ro')).toBe('roșie')
    expect(colorWord('blue', WORDS.color, 'ro')).toBe('albastră')
    expect(colorWord('green', WORDS.color, 'ro')).toBe('verde')
    expect(colorWord('red', null, 'ro')).toBe('roșu')
  })

  it('every colour has the four forms and a distinct, valid hex', () => {
    const hexes = new Set<string>()
    for (const id of Object.keys(COLORS) as ColorId[]) {
      const c = COLORS[id]
      expect(c.id).toBe(id)
      for (const f of ['m', 'f', 'mPl', 'fPl'] as const) expect(c.ro[f].length, `${id}.${f}`).toBeGreaterThan(1)
      expect(c.hex).toMatch(/^#[0-9A-F]{6}$/)
      hexes.add(c.hex)
    }
    expect(hexes.size).toBe(Object.keys(COLORS).length)
    expect(PLAY_COLORS).toHaveLength(8)
  })

  it('English: colour before the noun', () => {
    expect(withColor(TOYS.ball, 'red', 'en')).toBe('the red ball')
    expect(withColor(SHAPES.triangle, 'blue', 'en', { plural: true })).toBe('the blue triangles')
    expect(colorWord('red', TOYS.ball, 'en')).toBe('red')
  })
})

describe('numbers (ro): counting vs naming a quantity', () => {
  it('plain counting is "unu, doi, trei…" (no gender)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => countWord(n, 'ro'))).toEqual([
      'unu', 'doi', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece',
    ])
    expect(countWord(10, 'en')).toBe('ten')
    expect(countWord(57, 'ro')).toBe('57')
  })

  it('"un măr, două mere" and the other genders', () => {
    const apple = thing('apple') // neuter
    const duck = thing('duck') // feminine
    const fish = thing('fish') // masculine
    expect(quantity(1, apple, 'ro')).toBe('un măr')
    expect(quantity(2, apple, 'ro')).toBe('două mere')
    expect(quantity(1, duck, 'ro')).toBe('o rață')
    expect(quantity(2, duck, 'ro')).toBe('două rațe')
    expect(quantity(1, fish, 'ro')).toBe('un pește')
    expect(quantity(2, fish, 'ro')).toBe('doi pești')
    expect(quantity(5, fish, 'ro')).toBe('cinci pești')
    expect(quantity(12, duck, 'ro')).toBe('douăsprezece rațe')
    expect(quantity(12, fish, 'ro')).toBe('doisprezece pești')
    expect(quantity(20, apple, 'ro')).toBe('douăzeci de mere')
  })

  it('numeral() and "de" from 20 on', () => {
    expect(numeral(1, 'n', 'ro')).toBe('un')
    expect(numeral(1, 'f', 'ro')).toBe('o')
    expect(numeral(2, 'n', 'ro')).toBe('două')
    expect(numeral(2, 'm', 'ro')).toBe('doi')
    expect(needsDe(19)).toBe(false)
    expect(needsDe(20)).toBe(true)
    expect(needsDe(101)).toBe(false)
    expect(needsDe(120)).toBe(true)
  })

  it('sentences: "Este un măr.", "Sunt trei rațe."; English plurals', () => {
    expect(thereAre(1, thing('apple'), 'ro')).toBe('Este un măr.')
    expect(thereAre(3, thing('duck'), 'ro')).toBe('Sunt trei rațe.')
    expect(thereAre(1, thing('apple'), 'en')).toBe('There is one apple.')
    expect(thereAre(4, thing('butterfly'), 'en')).toBe('There are four butterflies.')
    expect(quantity(3, thing('fish'), 'en')).toBe('three fish')
  })

  it('plural words that agree: câți/câte, mulți/multe, -i/-le', () => {
    expect(howMany('m')).toBe('câți')
    expect(howMany('n')).toBe('câte')
    expect(many('m')).toBe('mulți')
    expect(many('f')).toBe('multe')
    expect(themClitic('m')).toBe('i')
    expect(themClitic('n')).toBe('le')
    expect(capitalize('mingea')).toBe('Mingea')
  })

  it('every countable thing has all noun forms in both languages', () => {
    const ids = new Set<string>()
    for (const t of THINGS) {
      expect(ids.has(t.id)).toBe(false)
      ids.add(t.id)
      for (const v of [t.ro.sg, t.ro.def, t.ro.pl, t.ro.defPl, t.en.sg, t.en.pl]) expect(v.length).toBeGreaterThan(1)
      expect(['m', 'f', 'n']).toContain(t.ro.gender)
    }
  })
})
