import { describe, expect, it } from 'vitest'
import ro from '../src/i18n/ro.json'
import en from '../src/i18n/en.json'

type Dict = { [k: string]: string | Dict }

/** Every leaf key path of a dictionary */
const paths = (d: Dict, prefix = ''): string[] =>
  Object.entries(d).flatMap(([k, v]) => (typeof v === 'string' ? [`${prefix}${k}`] : paths(v, `${prefix}${k}.`)))
const get = (d: Dict, path: string): string | undefined => {
  let cur: string | Dict | undefined = d
  for (const k of path.split('.')) cur = typeof cur === 'object' ? cur[k] : undefined
  return typeof cur === 'string' ? cur : undefined
}

const CLASSIC = ['mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch']

/** The strings the classic-games-as-games work added, in both languages */
const NEW_KEYS = [
  'setup.step.options',
  'setup.game.race.title',
  'setup.game.race.sub',
  'setup.chooseGame',
  ...['label', 'all', 'math', 'subjects', 'memory'].map((f) => `setup.filter.${f}`),
  ...CLASSIC.flatMap((g) => [`setup.game.${g}.title`, `setup.game.${g}.sub`, `guide.modes.${g}.small`, `guide.modes.${g}.big`]),
  'setup.summary.settings',
  'setup.options.countTitle',
  'setup.options.counts.1',
  'setup.options.counts.2',
  'setup.options.counts.3',
  'setup.options.example.math.1',
  'setup.options.example.math.2',
  'setup.options.example.math.3',
  'setup.options.example.equations.1',
  'setup.options.example.equations.2',
  'setup.options.example.equations.3',
  'setup.options.orderTip',
  'setup.options.pace',
  'game.orderHint',
]

describe('i18n of the classic games as games', () => {
  it('every new string exists in Romanian and English', () => {
    for (const k of NEW_KEYS) {
      expect(get(ro as Dict, k), `ro ${k}`).toBeTruthy()
      expect(get(en as Dict, k), `en ${k}`).toBeTruthy()
    }
  })

  it('the "Jocul clasic" strings are gone, and no key exists in only one language under the touched groups', () => {
    for (const d of [ro, en] as Dict[]) {
      expect(get(d, 'setup.practice.classic')).toBeUndefined()
      expect(get(d, 'setup.practice.classicSub')).toBeUndefined()
      expect(get(d, 'setup.practice.classicGame')).toBeUndefined()
      /* the two groups of "Ce jucăm?" are one games zone with filters now */
      expect(get(d, 'setup.group.subjects')).toBeUndefined()
      expect(get(d, 'setup.group.games')).toBeUndefined()
    }
    for (const prefix of ['setup.', 'guide.modes.']) {
      const roKeys = paths(ro as Dict).filter((k) => k.startsWith(prefix))
      const enKeys = paths(en as Dict).filter((k) => k.startsWith(prefix))
      expect(roKeys.filter((k) => !enKeys.includes(k))).toEqual([])
      expect(enKeys.filter((k) => !roKeys.includes(k))).toEqual([])
    }
  })

  it('Romanian uses the comma-below diacritics (ș ț), never the cedilla forms (ş ţ)', () => {
    for (const k of NEW_KEYS) expect(get(ro as Dict, k)!, k).not.toMatch(/[şŞţŢ]/)
    expect(JSON.stringify(ro)).not.toMatch(/[şŞţŢ]/)
  })

  it('the new Romanian names are the ones children see: Calcule, Ecuații, Numărăm, Șirul numerelor, Forme', () => {
    expect(['mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch'].map((g) => get(ro as Dict, `setup.game.${g}.title`))).toEqual([
      'Calcule', 'Ecuații', 'Numărăm', 'Șirul numerelor', 'Forme',
    ])
    expect(get(ro as Dict, 'setup.game.race.title')).toBe('Exerciții din materii')
    expect(get(ro as Dict, 'setup.game.race.sub')).toBe('Alegi materia și lecția')
    expect(['all', 'math', 'subjects', 'memory'].map((f) => get(ro as Dict, `setup.filter.${f}`))).toEqual([
      'Toate', 'Matematică', 'Toate materiile', 'Memorie și atenție',
    ])
    expect(get(ro as Dict, 'setup.options.countTitle')).toBe('Câte operații?')
    expect(get(ro as Dict, 'setup.step.options')).toBe('Setări joc')
  })

  it('the order-of-operations rule is explained in both languages (panel, tip and hint) with the real minus sign', () => {
    for (const d of [ro, en] as Dict[]) {
      for (const k of ['guide.modes.mathRace.small', 'guide.modes.equations.small', 'setup.options.orderTip', 'game.orderHint']) {
        const text = get(d, k)!
        expect(text, k).toContain('×')
        expect(text, k).toContain('÷')
        expect(text, k).toContain('−')
        expect(text, k).not.toMatch(/\s-\s/)
      }
    }
  })
})
