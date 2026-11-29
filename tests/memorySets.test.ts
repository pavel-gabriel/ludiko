import { describe, expect, it } from 'vitest'
import {
  ANIMAL_FOOD_PAIRS,
  PICTURE_NAMES,
  SHADOW_PICTURES,
  THEME_PICTURES,
  pictureName,
} from '../src/memory/pictures'
import {
  MEMORY_SET_IDS,
  MISSING_PICTURES,
  MISSING_ROUNDS,
  PARTNER_IDS,
  SET_PREVIEW,
  THEME_IDS,
  isMemorySetId,
  isPartnerSet,
  memoryTimeFor,
  memoryTimeLimit,
  variantUsesTimer,
} from '../src/memory/catalog'
import {
  buildDeck,
  buildMissingRounds,
  cardsMatch,
  maxPairs,
  missingPictureLimits,
  pairsFor,
  resolveSet,
  seededRandom,
  shuffled,
} from '../src/memory/deck'
import { buildMemoryPlan } from '../src/memory/plan'
import { MEMORY_EMOJIS } from '../src/utils/constants'
import en from '../src/i18n/en.json'
import ro from '../src/i18n/ro.json'

const strip = (e: string) => e.replace(/️/g, '')
const codePoints = (e: string) => [...strip(e)].map((c) => c.codePointAt(0)!)

/** Unicode <= 13 emoji in the 1FA70-1FAFF block (everything else there is newer than the owner allows) */
const OLD_ENOUGH = [[0x1fa70, 0x1fa74], [0x1fa78, 0x1fa7a], [0x1fa80, 0x1fa86], [0x1fa90, 0x1faa8], [0x1fab0, 0x1fab6], [0x1fac0, 0x1fac2], [0x1fad0, 0x1fad6]]
const supported = (cp: number) => cp < 0x1fa70 || cp > 0x1faff || OLD_ENOUGH.some(([a, b]) => cp >= a && cp <= b)

const allPictures = new Set<string>([
  ...Object.values(THEME_PICTURES).flat(),
  ...ANIMAL_FOOD_PAIRS.flat(),
  ...SHADOW_PICTURES,
])

describe('memory sets: the pictures', () => {
  it('has the 12 themes the owner asked for plus Amestecat, and the partner sets', () => {
    expect([...THEME_IDS]).toEqual(['mixed', 'animals', 'fruits', 'vehicles', 'space', 'sea', 'sport', 'food', 'weather', 'music', 'clothes', 'insects', 'nature'])
    expect([...PARTNER_IDS]).toEqual(['animalfood', 'shadows'])
    expect(MEMORY_SET_IDS).toHaveLength(15)
    for (const id of MEMORY_SET_IDS) expect(isMemorySetId(id)).toBe(true)
    expect(isMemorySetId('cheat')).toBe(false)
    expect(isPartnerSet('shadows')).toBe(true)
    expect(isPartnerSet('animals')).toBe(false)
  })

  it('every theme has at least 12 distinct pictures; "Amestecat" is the classic pool', () => {
    for (const id of THEME_IDS) {
      const list = THEME_PICTURES[id]
      expect(list.length, id).toBeGreaterThanOrEqual(12)
      expect(new Set(list).size, `${id} has duplicates`).toBe(list.length)
    }
    expect(THEME_PICTURES.mixed).toBe(MEMORY_EMOJIS)
  })

  it('every picture has a Romanian and an English name, and the names are not empty', () => {
    for (const e of allPictures) {
      const n = PICTURE_NAMES[e]
      expect(n, `no name for ${e}`).toBeDefined()
      expect(n.ro.trim().length).toBeGreaterThan(0)
      expect(n.en.trim().length).toBeGreaterThan(0)
      expect(pictureName(e, 'ro')).toBe(n.ro)
      expect(pictureName(e, 'en')).toBe(n.en)
      expect(pictureName(e, 'en-GB')).toBe(n.en)
    }
    expect(pictureName('🧿', 'ro')).toBe('🧿')
  })

  it('names have the Romanian diacritics (comma-below ș ț, never cedilla ş ţ)', () => {
    for (const { ro: name } of Object.values(PICTURE_NAMES)) expect(name).not.toMatch(/[şţŞŢ]/)
    expect(PICTURE_NAMES['🍓'].ro).toBe('căpșună')
    expect(PICTURE_NAMES['🐔'].ro).toBe('găină')
    expect(PICTURE_NAMES['🌍'].ro).toBe('Pământ')
  })

  it('only widely supported emoji: nothing newer than Unicode 13, no flags, skin tones or ZWJ sequences', () => {
    for (const e of allPictures) {
      const cps = codePoints(e)
      expect(cps, `${e} is one glyph`).toHaveLength(1)
      const [cp] = cps
      expect(cp, `${e} is not a ZWJ sequence`).not.toBe(0x200d)
      expect(cp >= 0x1f3fb && cp <= 0x1f3ff, `${e} is a skin tone`).toBe(false)
      expect(cp >= 0x1f1e6 && cp <= 0x1f1ff, `${e} is a flag`).toBe(false)
      expect(supported(cp), `${e} (U+${cp.toString(16)}) is too new`).toBe(true)
      expect(e, `${e} must not contain a ZWJ`).not.toContain('‍')
    }
  })

  it('has a three-picture preview for every tile', () => {
    for (const id of MEMORY_SET_IDS) expect(SET_PREVIEW[id], id).toHaveLength(3)
  })

  it('has i18n for every set and variant in ro and en (namespace memory.*)', () => {
    for (const lang of [ro, en] as const) {
      for (const id of MEMORY_SET_IDS) expect((lang.memory.theme as Record<string, string>)[id], id).toBeTruthy()
      for (const id of PARTNER_IDS) expect((lang.memory.themeSub as Record<string, string>)[id], id).toBeTruthy()
      for (const v of ['classic', 'timer', 'moves', 'missing'] as const) {
        expect(lang.memory.variant[v].title).toBeTruthy()
        expect(lang.guide.modes[v === 'classic' ? 'memory' : (`memory${v[0].toUpperCase()}${v.slice(1)}` as 'memoryTimer')].small).toBeTruthy()
        expect(lang.guide.modes[v === 'classic' ? 'memory' : (`memory${v[0].toUpperCase()}${v.slice(1)}` as 'memoryTimer')].big).toBeTruthy()
      }
      expect(lang.guide.modes.memoryPartners.small).toBeTruthy()
    }
  })
})

describe('memory sets: partner sets', () => {
  it('"Mâncarea animalelor" has at least 6 pairs, every pair is unique and every emoji appears once', () => {
    expect(ANIMAL_FOOD_PAIRS.length).toBeGreaterThanOrEqual(6)
    const flat = ANIMAL_FOOD_PAIRS.flat()
    expect(new Set(flat).size).toBe(flat.length)
    for (const [animal, food] of ANIMAL_FOOD_PAIRS) expect(animal).not.toBe(food)
    expect(new Set(ANIMAL_FOOD_PAIRS.map((p) => p.join('|'))).size).toBe(ANIMAL_FOOD_PAIRS.length)
    expect(ANIMAL_FOOD_PAIRS).toContainEqual(['🐰', '🥕'])
    expect(ANIMAL_FOOD_PAIRS).toContainEqual(['🐶', '🦴'])
    expect(ANIMAL_FOOD_PAIRS).toContainEqual(['🐱', '🐟'])
  })

  it('"Umbre" has at least 12 distinct pictures to pair with their silhouette', () => {
    expect(SHADOW_PICTURES.length).toBeGreaterThanOrEqual(12)
    expect(new Set(SHADOW_PICTURES).size).toBe(SHADOW_PICTURES.length)
  })

  it('maxPairs / pairsFor clamp to what a set has (3 at least)', () => {
    expect(maxPairs('animalfood')).toBe(ANIMAL_FOOD_PAIRS.length)
    expect(maxPairs('mixed')).toBe(MEMORY_EMOJIS.length)
    expect(pairsFor('animals', 1)).toBe(3)
    expect(pairsFor('animals', 500)).toBe(THEME_PICTURES.animals.length)
    expect(pairsFor('animalfood', 50)).toBe(ANIMAL_FOOD_PAIRS.length)
    expect(resolveSet('nope')).toBe('mixed')
    expect(resolveSet(undefined)).toBe('mixed')
  })
})

describe('memory decks', () => {
  it.each(THEME_IDS)('theme %s: two identical cards per picture, every picture from the theme, once', (id) => {
    const cards = buildDeck(id, 8)
    expect(cards).toHaveLength(16)
    const byPair = new Map<string, string[]>()
    for (const c of cards) byPair.set(c.pairId, [...(byPair.get(c.pairId) ?? []), c.emoji])
    expect(byPair.size).toBe(8)
    const faces = new Set<string>()
    for (const emojis of byPair.values()) {
      expect(emojis).toHaveLength(2)
      expect(emojis[0]).toBe(emojis[1])
      expect(THEME_PICTURES[id]).toContain(emojis[0])
      faces.add(emojis[0])
    }
    expect(faces.size).toBe(8)
    expect(new Set(cards.map((c) => c.id)).size).toBe(16)
    expect(cards.every((c) => !c.shadow && !c.flipped && !c.matched)).toBe(true)
  })

  it('"Mâncarea animalelor": the two cards of a pair are an animal and its food (different pictures), never two animals', () => {
    const cards = buildDeck('animalfood', 8)
    expect(cards).toHaveLength(16)
    const byPair = new Map<string, string[]>()
    for (const c of cards) byPair.set(c.pairId, [...(byPair.get(c.pairId) ?? []), c.emoji])
    const table = new Map(ANIMAL_FOOD_PAIRS.map(([a, f]) => [a, f]))
    for (const emojis of byPair.values()) {
      expect(emojis).toHaveLength(2)
      expect(emojis[0]).not.toBe(emojis[1])
      const animal = emojis.find((e) => table.has(e))!
      const food = emojis.find((e) => e !== animal)!
      expect(table.get(animal)).toBe(food)
    }
    /* every emoji on the board appears once */
    const all = cards.map((c) => c.emoji)
    expect(new Set(all).size).toBe(all.length)
  })

  it('"Umbre": every picture comes with exactly one silhouette card of the same emoji', () => {
    const cards = buildDeck('shadows', 6)
    expect(cards).toHaveLength(12)
    const byPair = new Map<string, typeof cards>()
    for (const c of cards) byPair.set(c.pairId, [...(byPair.get(c.pairId) ?? []), c])
    expect(byPair.size).toBe(6)
    const pictures = new Set<string>()
    for (const pair of byPair.values()) {
      expect(pair).toHaveLength(2)
      expect(pair[0].emoji).toBe(pair[1].emoji)
      expect(pair.filter((c) => c.shadow).length).toBe(1)
      expect(SHADOW_PICTURES).toContain(pair[0].emoji)
      pictures.add(pair[0].emoji)
    }
    expect(pictures.size).toBe(6)
  })

  it('a board never has more pairs than its set (caps) and at least 3', () => {
    expect(buildDeck('animalfood', 50)).toHaveLength(ANIMAL_FOOD_PAIRS.length * 2)
    expect(buildDeck('music', 50)).toHaveLength(THEME_PICTURES.music.length * 2)
    expect(buildDeck('mixed', 50)).toHaveLength(100)
    expect(buildDeck('sea', 0)).toHaveLength(6)
  })

  it('is deterministic for a seed (every phone of a room can rebuild the same board) and different for other seeds', () => {
    for (const id of MEMORY_SET_IDS) {
      const a = buildDeck(id, 6, seededRandom(42))
      const b = buildDeck(id, 6, seededRandom(42))
      expect(a).toEqual(b)
    }
    const x = buildDeck('animals', 10, seededRandom(1)).map((c) => c.emoji).join('')
    const y = buildDeck('animals', 10, seededRandom(2)).map((c) => c.emoji).join('')
    expect(x).not.toBe(y)
  })

  it('cards are RTDB-safe: no undefined fields', () => {
    for (const id of MEMORY_SET_IDS) {
      for (const c of buildDeck(id, 4)) for (const v of Object.values(c)) expect(v).not.toBeUndefined()
    }
  })

  it('shuffled keeps the items and does not touch the input', () => {
    const src = [1, 2, 3, 4, 5, 6]
    const out = shuffled(src, seededRandom(7))
    expect([...out].sort()).toEqual(src)
    expect(src).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('matching partner cards', () => {
  it('two different cards of one pair match; a card never matches itself; other pairs do not match', () => {
    for (const id of ['animals', 'animalfood', 'shadows'] as const) {
      const cards = buildDeck(id, 5, seededRandom(3))
      const pairs = new Map<string, typeof cards>()
      for (const c of cards) pairs.set(c.pairId, [...(pairs.get(c.pairId) ?? []), c])
      const lists = [...pairs.values()]
      for (const [a, b] of lists) {
        expect(cardsMatch(a, b)).toBe(true)
        expect(cardsMatch(b, a)).toBe(true)
        expect(cardsMatch(a, a)).toBe(false)
      }
      expect(cardsMatch(lists[0][0], lists[1][0])).toBe(false)
      expect(cardsMatch(lists[0][0], lists[1][1])).toBe(false)
    }
  })

  it('a partner pair matches although the pictures differ; two animals of different pairs do not', () => {
    const cards = buildDeck('animalfood', 12, seededRandom(9))
    const rabbit = cards.find((c) => c.emoji === '🐰')!
    const carrot = cards.find((c) => c.emoji === '🥕')!
    const monkey = cards.find((c) => c.emoji === '🐒')!
    expect(cardsMatch(rabbit, carrot)).toBe(true)
    expect(rabbit.emoji).not.toBe(carrot.emoji)
    expect(cardsMatch(rabbit, monkey)).toBe(false)
  })
})

describe('memory time and variants', () => {
  it('"Contra cronometru" scales with the pairs, within 30-300 s', () => {
    expect(memoryTimeFor(6)).toBe(60)
    expect(memoryTimeFor(10)).toBe(92)
    expect(memoryTimeFor(3)).toBeLessThan(memoryTimeFor(4))
    expect(memoryTimeFor(20)).toBeGreaterThan(memoryTimeFor(10))
    expect(memoryTimeFor(1)).toBe(30)
    expect(memoryTimeFor(500)).toBe(300)
  })

  it('only the timer variant derives its time; the others keep the setting', () => {
    expect(memoryTimeLimit('timer', 8, 90)).toBe(memoryTimeFor(8))
    expect(memoryTimeLimit('classic', 8, 90)).toBe(90)
    expect(memoryTimeLimit(undefined, 8, 90)).toBe(90)
    expect(memoryTimeLimit('moves', 8, 300)).toBe(300)
    expect(variantUsesTimer('classic')).toBe(true)
    expect(variantUsesTimer(undefined)).toBe(true)
    expect(variantUsesTimer('timer')).toBe(true)
    expect(variantUsesTimer('moves')).toBe(false)
    expect(variantUsesTimer('missing')).toBe(false)
  })
})

describe('"Ce lipsește?" rounds', () => {
  it('every round: unique pictures shown, one of them missing, four choices (the missing one and three never shown)', () => {
    for (const id of THEME_IDS) {
      const rounds = buildMissingRounds(id, 5)
      expect(rounds).toHaveLength(MISSING_ROUNDS)
      for (const r of rounds) {
        expect(r.shown).toHaveLength(5)
        expect(new Set(r.shown).size).toBe(5)
        for (const e of r.shown) expect(THEME_PICTURES[id]).toContain(e)
        expect(r.shown).toContain(r.missing)
        expect(r.options).toHaveLength(4)
        expect(new Set(r.options).size).toBe(4)
        expect(r.options).toContain(r.missing)
        const wrong = r.options.filter((o) => o !== r.missing)
        for (const w of wrong) {
          expect(r.shown).not.toContain(w)
          expect(THEME_PICTURES[id]).toContain(w)
        }
      }
    }
  })

  it('does not repeat the missing picture twice in a row', () => {
    const rounds = buildMissingRounds('animals', 3, 30, seededRandom(5))
    for (let i = 1; i < rounds.length; i++) expect(rounds[i].missing).not.toBe(rounds[i - 1].missing)
  })

  it('clamps the pictures per round so there are always three wrong choices (even for a 12-picture theme)', () => {
    expect(missingPictureLimits('music')).toEqual({ min: MISSING_PICTURES.min, max: 9 })
    expect(missingPictureLimits('mixed').max).toBe(MISSING_PICTURES.max)
    const big = buildMissingRounds('music', 50)
    expect(big[0].shown).toHaveLength(9)
    expect(big[0].options).toHaveLength(4)
    expect(buildMissingRounds('animals', 0)[0].shown).toHaveLength(MISSING_PICTURES.min)
  })

  it('is deterministic for a seed, and partner sets fall back to the mixed pool', () => {
    expect(buildMissingRounds('sea', 4, 6, seededRandom(11))).toEqual(buildMissingRounds('sea', 4, 6, seededRandom(11)))
    for (const r of buildMissingRounds('shadows', 4)) for (const e of r.shown) expect(MEMORY_EMOJIS).toContain(e)
  })
})

describe('memory plan from room settings', () => {
  const base = { gameType: 'memoryGame' as const, gameMode: 'raceToFinish' as const, difficulty: 'easy' as const, operations: ['+' as const], rounds: 6, timePerRound: 90 }

  it('a board for every variant but "Ce lipsește?", which has rounds instead', () => {
    expect(buildMemoryPlan({ ...base, memoryTheme: 'fruits' }).cards).toHaveLength(12)
    expect(buildMemoryPlan({ ...base, memoryTheme: 'shadows', memoryVariant: 'moves' }).cards.some((c) => c.shadow)).toBe(true)
    const missing = buildMemoryPlan({ ...base, memoryTheme: 'sea', memoryVariant: 'missing', rounds: 4 })
    expect(missing.cards).toEqual([])
    expect(missing.missingRounds).toHaveLength(MISSING_ROUNDS)
    expect(missing.missingRounds![0].shown).toHaveLength(4)
  })
})
