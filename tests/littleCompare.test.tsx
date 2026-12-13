import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import i18n from '@/i18n/config'
import { useProfileStore } from '@/store/profileStore'
import { useSettingsStore } from '@/store/settingsStore'

const sounds = vi.hoisted(() => ({ playCorrect: vi.fn(), playWrong: vi.fn(), playFinish: vi.fn(), playCountdownBeep: vi.fn(), playGo: vi.fn() }))
vi.mock('@/utils/sounds', () => sounds)
const tm = vi.hoisted(() => ({ track: vi.fn(), trackPage: vi.fn(), setTelemetryEnabled: vi.fn(), telemetryOn: () => true }))
vi.mock('@/telemetry/track', () => tm)
vi.mock('@/little/feedback', async (orig) => ({ ...(await orig<typeof import('@/little/feedback')>()), RIGHT_PAUSE_MS: 5 }))

import LittleGamePage from '@/little/LittleGamePage'
import { levelsFor } from '@/little/adaptive'
import { linePlace, positionPhrase, superlative, superlativeArticle, withAdjective } from '@/little/agreement'
import { NEVER_SAY } from '@/little/feedback'
import { emptyLittleProgress, loadLittleProgress, saveLittleProgress } from '@/little/progress'
import { getLittleGame } from '@/little/registry'
import { TOYS } from '@/little/lexicon'
import { ROUND_TASKS, type LittleAge, type LittleLang } from '@/little/types'
import { POSITIONS_OF } from '@/little/games/compare/art'
import {
  ADJECTIVES,
  LANDMARKS,
  LINE_ANIMALS,
  SUBJECTS,
  makeRound,
  phraseFor,
  type CompareTask,
} from '@/little/games/compare/generator'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('compare')!

/* ------------------------------------------------------------------ agreement.ts (degrees and places) */

describe('agreement: degrees, places and line positions (ro / en)', () => {
  const sub = SUBJECTS
  it('the superlative article follows the gender and number', () => {
    expect(superlativeArticle('m', false)).toBe('cel')
    expect(superlativeArticle('n', false)).toBe('cel')
    expect(superlativeArticle('f', false)).toBe('cea')
    expect(superlativeArticle('m', true)).toBe('cei')
    expect(superlativeArticle('f', true)).toBe('cele')
    expect(superlativeArticle('n', true)).toBe('cele')
  })

  it('"mingea cea mai mare", "creionul cel mai lung", "floarea cea mai înaltă", "cana cea mai plină"', () => {
    expect(superlative(sub.ball.noun, ADJECTIVES.big.max, 'ro')).toBe('mingea cea mai mare')
    expect(superlative(sub.ball.noun, ADJECTIVES.big.min, 'ro')).toBe('mingea cea mai mică')
    expect(superlative(sub.pencil.noun, ADJECTIVES.long.max, 'ro')).toBe('creionul cel mai lung')
    expect(superlative(sub.ribbon.noun, ADJECTIVES.long.min, 'ro')).toBe('panglica cea mai scurtă')
    expect(superlative(sub.tree.noun, ADJECTIVES.tall.max, 'ro')).toBe('copacul cel mai înalt')
    expect(superlative(sub.flower.noun, ADJECTIVES.tall.min, 'ro')).toBe('floarea cea mai scundă')
    expect(superlative(sub.book.noun, ADJECTIVES.thick.max, 'ro')).toBe('cartea cea mai groasă')
    expect(superlative(sub.trunk.noun, ADJECTIVES.thick.min, 'ro')).toBe('copacul cel mai subțire')
    expect(superlative(sub.mug.noun, ADJECTIVES.full.max, 'ro')).toBe('cana cea mai plină')
    expect(superlative(sub.glass.noun, ADJECTIVES.full.min, 'ro')).toBe('paharul cel mai gol')
    expect(superlative(sub.fish.noun, ADJECTIVES.big.max, 'ro')).toBe('peștele cel mai mare')
  })

  it('plural superlatives and indefinite forms agree too', () => {
    expect(superlative(TOYS.fish, ADJECTIVES.big.max, 'ro', { plural: true })).toBe('peștii cei mai mari')
    expect(superlative(TOYS.ball, ADJECTIVES.long.min, 'ro', { plural: true })).toBe('mingile cele mai scurte')
    expect(superlative(TOYS.balloon, ADJECTIVES.big.min, 'ro', { plural: true })).toBe('baloanele cele mai mici')
    expect(superlative(TOYS.ball, ADJECTIVES.big.max, 'ro', { definite: false })).toBe('minge cea mai mare')
  })

  it('the positive form ("mingea mare") for two things; English too', () => {
    expect(withAdjective(sub.ball.noun, ADJECTIVES.big.max, 'ro')).toBe('mingea mare')
    expect(withAdjective(sub.book.noun, ADJECTIVES.thick.min, 'ro')).toBe('cartea subțire')
    expect(withAdjective(sub.glass.noun, ADJECTIVES.full.max, 'ro')).toBe('paharul plin')
    expect(withAdjective(sub.mug.noun, ADJECTIVES.full.min, 'ro')).toBe('cana goală')
    expect(withAdjective(sub.tree.noun, ADJECTIVES.tall.min, 'en')).toBe('the short tree')
    expect(superlative(sub.ball.noun, ADJECTIVES.big.max, 'en')).toBe('the biggest ball')
    expect(superlative(sub.glass.noun, ADJECTIVES.full.min, 'en')).toBe('the emptiest glass')
    expect(superlative(sub.pencil.noun, ADJECTIVES.long.min, 'en')).toBe('the shortest pencil')
  })

  it('places: pe / sub / lângă / în take the plain noun, în spatele / în fața take the genitive', () => {
    const { box, table, tree } = LANDMARKS
    expect(positionPhrase('on', table, 'ro')).toBe('pe masă')
    expect(positionPhrase('under', table, 'ro')).toBe('sub masă')
    expect(positionPhrase('beside', box, 'ro')).toBe('lângă cutie')
    expect(positionPhrase('in', box, 'ro')).toBe('în cutie')
    expect(positionPhrase('behind', box, 'ro')).toBe('în spatele cutiei')
    expect(positionPhrase('front', table, 'ro')).toBe('în fața mesei')
    expect(positionPhrase('behind', tree, 'ro')).toBe('în spatele copacului')
    expect(positionPhrase('front', tree, 'ro')).toBe('în fața copacului')
  })

  it('"pisica de sub masă": after a noun the preposition changes (de pe, de sub, de lângă, din)', () => {
    const { box, table } = LANDMARKS
    expect(positionPhrase('under', table, 'ro', true)).toBe('de sub masă')
    expect(positionPhrase('on', table, 'ro', true)).toBe('de pe masă')
    expect(positionPhrase('beside', box, 'ro', true)).toBe('de lângă cutie')
    expect(positionPhrase('in', box, 'ro', true)).toBe('din cutie')
    expect(positionPhrase('behind', box, 'ro', true)).toBe('din spatele cutiei')
    expect(positionPhrase('front', box, 'ro', true)).toBe('din fața cutiei')
    expect(positionPhrase('under', table, 'en')).toBe('under the table')
    expect(positionPhrase('beside', box, 'en')).toBe('next to the box')
    expect(positionPhrase('front', box, 'en')).toBe('in front of the box')
    expect(positionPhrase('behind', box, 'en', true)).toBe('behind the box')
  })

  it('first / last / middle in a line agree with the animal', () => {
    const chick = LINE_ANIMALS.find((a) => a.id === 'chick')!.noun
    const frog = LINE_ANIMALS.find((a) => a.id === 'frog')!.noun
    expect(linePlace('first', chick, 'ro')).toBe('primul pui')
    expect(linePlace('first', frog, 'ro')).toBe('prima broască')
    expect(linePlace('last', chick, 'ro')).toBe('ultimul pui')
    expect(linePlace('last', frog, 'ro')).toBe('ultima broască')
    expect(linePlace('middle', chick, 'ro')).toBe('puiul din mijloc')
    expect(linePlace('middle', frog, 'ro')).toBe('broasca din mijloc')
    expect(linePlace('first', frog, 'en')).toBe('the first frog')
    expect(linePlace('middle', chick, 'en')).toBe('the chick in the middle')
  })
})

/* ------------------------------------------------------------------ generator */

describe('Mare și mic, sus și jos: generator', () => {
  it('is deterministic and has the planned levels', () => {
    expect(makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 9 })).toEqual(makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 9 }))
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3, 4, 5])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5, 6])
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks with agreeing words`, () => {
    for (const age of AGES)
      for (const level of levelsFor(def, age))
        for (const lang of LANGS)
          for (const seed of SEEDS) {
            const tasks = makeRound({ level, age, lang, seed })
            expect(tasks).toHaveLength(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
            for (const t of tasks) check(t, level, age, lang)
          }
  }, 60_000)

  function check(t: CompareTask, level: number, age: LittleAge, lang: LittleLang) {
    expect(t.instruction.say.length).toBeGreaterThan(6)
    expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object/)
    for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
    switch (t.kind) {
      case 'size': {
        const count = age === '3-4' ? 2 : 3
        expect(t.items).toHaveLength(count)
        const vs = t.items.map((i) => i.v)
        expect(new Set(vs).size).toBe(count)
        const gap = [...vs].sort((a, b) => a - b).map((v, i, a) => (i ? v - a[i - 1] : 1))
        for (const g of gap) expect(g).toBeGreaterThanOrEqual(0.25)
        const best = t.polarity === 'max' ? Math.max(...vs) : Math.min(...vs)
        expect(t.items.find((i) => i.id === t.answer)!.v).toBe(best)
        expect(new Set(t.items.map((i) => i.c)).size).toBe(count)
        expect(t.instruction.say).toContain(phraseFor(t.subject, t.dim, t.polarity, count, lang))
        if (count === 3 && lang === 'ro') expect(t.instruction.say).toMatch(/ (cel|cea) mai /)
        if (count === 2 && lang === 'ro') expect(t.instruction.say).not.toMatch(/ mai /)
        const dims: Record<number, string[]> = { 1: ['big'], 2: ['long', 'tall'], 3: ['thick', 'full'] }
        if (level <= 3) expect(dims[level]).toContain(t.dim)
        break
      }
      case 'where': {
        expect(level).toBeGreaterThanOrEqual(4)
        const want = Math.min(age === '3-4' ? 2 : 3, POSITIONS_OF[t.landmark].length)
        expect(t.cats.length).toBeGreaterThanOrEqual(2)
        expect(t.cats.length).toBeLessThanOrEqual(want)
        const pos = t.cats.map((c) => c.pos)
        expect(new Set(pos).size).toBe(pos.length)
        for (const p of pos) expect(POSITIONS_OF[t.landmark]).toContain(p)
        expect(pos.includes('on') && pos.includes('in')).toBe(false) // they would be drawn on top of each other
        if (level < 6) for (const p of pos) expect(['behind', 'front']).not.toContain(p)
        expect(t.cats.filter((c) => c.id === t.answer)).toHaveLength(1)
        const target = t.cats.find((c) => c.id === t.answer)!.pos
        expect(t.instruction.say).toContain(positionPhrase(target, LANDMARKS[t.landmark], lang, true))
        expect(t.instruction.say).toContain(lang === 'ro' ? 'pisica' : 'the cat')
        break
      }
      case 'line': {
        expect(level).toBeGreaterThanOrEqual(5)
        expect([3, 4]).toContain(t.n)
        if (age === '3-4') {
          expect(t.n).toBe(3)
          expect(t.place).not.toBe('middle')
        }
        if (t.place === 'middle') expect(t.n % 2).toBe(1)
        expect(t.answerIndex).toBe(t.place === 'first' ? t.n - 1 : t.place === 'last' ? 0 : (t.n - 1) / 2)
        expect(t.instruction.say).toContain(linePlace(t.place, t.animal.noun, lang))
      }
    }
  }

  it('says things like "Atinge pisica de sub masă!" and "Atinge mingea cea mai mare!"', () => {
    const where = (['box', 'table'] as const).flatMap((lm) =>
      SEEDS.slice(0, 40).flatMap((seed) => makeRound({ level: 4, age: '5-6', lang: 'ro', seed }).filter((t) => t.kind === 'where' && t.landmark === lm)),
    )
    expect(where.some((t) => t.instruction.say === 'Atinge pisica de sub masă!')).toBe(true)
    expect(where.some((t) => t.instruction.say === 'Atinge pisica din cutie!')).toBe(true)
    const sizes = SEEDS.slice(0, 40).flatMap((seed) => makeRound({ level: 1, age: '5-6', lang: 'ro', seed }))
    expect(sizes.some((t) => t.instruction.say === 'Atinge mingea cea mai mare!')).toBe(true)
    const young = SEEDS.slice(0, 40).flatMap((seed) => makeRound({ level: 1, age: '3-4', lang: 'ro', seed }))
    expect(young.some((t) => t.instruction.say === 'Atinge mingea mică!')).toBe(true)
  })
})

/* ------------------------------------------------------------------ component */

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mici/:game" element={<LittleGamePage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  )
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

beforeAll(async () => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useProfileStore.setState({ profiles: [], activeProfile: null, loaded: true })
  useSettingsStore.setState({ soundEnabled: true })
})
afterEach(() => cleanup())

const startAt = (level: number, age: LittleAge = '3-4') =>
  saveLittleProgress(null, { ...emptyLittleProgress(), age, games: { compare: { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

describe('a full round of "Mare și mic, sus și jos"', () => {
  it.each([
    [1, 'cmp-size'],
    [2, 'cmp-size'],
    [3, 'cmp-size'],
  ])('level %i: tap the biggest / longest / thickest…; a wrong tap wiggles, the second lights the hint', async (level, testId) => {
    startAt(level)
    renderAt('/mici/compare')
    await screen.findByTestId(testId)
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const choices = within(screen.getByTestId(testId)).getAllByRole('button')
      expect(choices).toHaveLength(2) // 3–4 ani compare two things
      const right = choices.find((b) => b.dataset.right === 'true')!
      const wrong = choices.find((b) => b.dataset.right !== 'true')!
      if (i === 0) {
        fireEvent.click(wrong)
        expect(screen.getByTestId(wrong.dataset.testid!).className).toContain('little-wiggle')
        fireEvent.click(screen.getByTestId(wrong.dataset.testid!))
        expect(screen.getByTestId(right.dataset.testid!).className).toContain('little-hint')
        expect(sounds.playWrong).not.toHaveBeenCalled()
      }
      fireEvent.click(screen.getByTestId(right.dataset.testid!))
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.compare).toMatchObject({ rounds: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'compare', ctx: 'little', variant: `l${level}` }))
  })

  it('5–6 ani get three things to compare ("cea mai mare")', async () => {
    startAt(1, '5-6')
    renderAt('/mici/compare')
    await screen.findByTestId('cmp-size')
    expect(within(screen.getByTestId('cmp-size')).getAllByRole('button')).toHaveLength(3)
  })

  it('level 4: "Atinge pisica de sub masă": a wrong cat tells where it is, the second wrong tap lights the right cat', async () => {
    startAt(4)
    renderAt('/mici/compare')
    await screen.findByTestId('cmp-where')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const cats = within(screen.getByTestId('cmp-where')).getAllByRole('button')
      expect(cats).toHaveLength(2)
      const right = cats.find((b) => b.dataset.right === 'true')!
      const wrong = cats.find((b) => b.dataset.right !== 'true')!
      if (i === 0) {
        fireEvent.click(wrong)
        expect(wrong.querySelector('.little-wiggle')).not.toBeNull()
        expect(right.dataset.hint).toBeUndefined()
        fireEvent.click(wrong)
        expect(screen.getByTestId(right.dataset.testid!).dataset.hint).toBe('true')
      }
      fireEvent.click(right)
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playWrong).not.toHaveBeenCalled()
  })

  it('level 5: first / last in a line', async () => {
    startAt(5)
    renderAt('/mici/compare')
    await screen.findByTestId('cmp-line')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const animals = within(screen.getByTestId('cmp-line')).getAllByRole('button')
      expect(animals).toHaveLength(3)
      const right = animals.find((b) => b.dataset.right === 'true')!
      if (i === 0) fireEvent.click(animals.find((b) => b.dataset.right !== 'true')!)
      fireEvent.click(right)
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
  })

  it('level 6 (5–6 ani): behind / in front of the box or the tree', async () => {
    startAt(6, '5-6')
    renderAt('/mici/compare')
    await screen.findByTestId('cmp-where')
    expect(within(screen.getByTestId('cmp-where')).getAllByRole('button').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByTestId('little-instruction').textContent).toMatch(/spatele|fața|sub|pe|lângă|din/)
  })
})
