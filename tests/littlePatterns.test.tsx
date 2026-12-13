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
import { NEVER_SAY } from '@/little/feedback'
import { emptyLittleProgress, loadLittleProgress, saveLittleProgress } from '@/little/progress'
import { getLittleGame } from '@/little/registry'
import { ROUND_TASKS, type LittleAge, type LittleKit, type LittleLang } from '@/little/types'
import game from '@/little/games/patterns'
import { MAX_CELLS, MAX_GROW, makeRound, repeatUnit, type PatternTask } from '@/little/games/patterns/generator'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('patterns')!

describe('Ce urmează?: generator', () => {
  it('is deterministic for a seed and has the planned levels', () => {
    expect(makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 5 })).toEqual(makeRound({ level: 3, age: '5-6', lang: 'ro', seed: 5 }))
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3, 4])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5, 6])
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} clear, solvable patterns`, () => {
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

  function check(t: PatternTask, level: number, age: LittleAge, lang: LittleLang) {
    expect(t.cells.length).toBeLessThanOrEqual(MAX_CELLS)
    expect(t.cells.length).toBeGreaterThanOrEqual(4)
    expect(t.answer).toBe(t.cells[t.hole])
    /* the ❓ is last (what comes next) or in the middle (what is missing), never first or alone */
    if (t.kind === 'middle') {
      expect(level).toBe(6)
      expect(t.hole).toBeGreaterThan(0)
      expect(t.hole).toBeLessThan(t.cells.length - 1)
    } else expect(t.hole).toBe(t.cells.length - 1)
    /* options: unique, contain the answer exactly once, 2–3 big choices */
    const keys = t.options.map((o) => o.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.filter((k) => k === t.answer.key)).toHaveLength(1)
    expect(t.options.length).toBeGreaterThanOrEqual(2)
    expect(t.options.length).toBeLessThanOrEqual(3)
    if (t.kind === 'grow') {
      expect(age).toBe('5-6')
      const counts = t.cells.map((c) => (c.draw.kind === 'grow' ? c.draw.n : -1))
      const step = counts[1] - counts[0]
      expect([1, 2]).toContain(step)
      counts.forEach((n, i) => {
        expect(n).toBeGreaterThanOrEqual(1)
        expect(n).toBeLessThanOrEqual(MAX_GROW)
        if (i > 0) expect(n - counts[i - 1]).toBe(step)
      })
      for (const o of t.options) expect(o.draw.kind).toBe('grow')
    } else {
      /* the cells are the unit repeated, with distinct symbols for distinct letters */
      const n = t.unit.length
      const letters = [...new Set(t.unit)]
      expect(new Set(t.cells.map((c) => c.key)).size).toBe(letters.length)
      expect(repeatUnit(t.unit, letters.map((l) => t.cells[t.unit.indexOf(l)]), t.cells.length).map((c) => c.key)).toEqual(t.cells.map((c) => c.key))
      /* solvable: the same symbol is visible one period away from the ❓ */
      const twin = [t.hole - n, t.hole + n].filter((i) => i >= 0 && i < t.cells.length)
      expect(twin.some((i) => t.cells[i].key === t.answer.key)).toBe(true)
      const expected: Record<number, string[]> = { 1: ['AB'], 2: ['AB'], 3: ['AAB', 'ABB'], 4: ['ABC'], 6: ['AB', 'AAB', 'ABB', 'ABC'] }
      expect(expected[level]).toContain(t.unit)
      if (level === 1) for (const c of t.cells) expect(c.draw.kind).toBe('color')
    }
    /* the voice reads the cells rhythmically, then asks */
    expect(t.instruction.say).toMatch(lang === 'ro' ? /(Ce urmează\?|ce lipsește\?)/ : /(What comes next\?|what is missing\?)/)
    expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object/)
    const shown = t.cells.filter((_, i) => i !== t.hole)
    for (const c of shown.slice(0, 2)) expect(t.instruction.say.toLowerCase()).toContain(c.name[lang].toLowerCase())
    expect(t.instruction.say.split(',').length).toBeGreaterThanOrEqual(shown.length - 1)
    for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
  }

  it('reads colours rhythmically: "Roșu, albastru, roșu, albastru… Ce urmează?"', () => {
    const t = makeRound({ level: 1, age: '3-4', lang: 'ro', seed: 3 })[0]
    const names = t.cells.slice(0, t.hole).map((c) => c.name.ro)
    expect(t.instruction.say).toBe(`${names.join(', ').replace(/^./, (c) => c.toLocaleUpperCase('ro'))}… Ce urmează?`)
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
  /* jsdom has no PointerEvent: a MouseEvent that carries pointerId/pointerType */
  if (typeof window.PointerEvent === 'undefined') {
    class PointerEventPolyfill extends MouseEvent {
      pointerId: number
      pointerType: string
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
        this.pointerType = init.pointerType ?? 'touch'
      }
    }
    ;(window as unknown as { PointerEvent: unknown }).PointerEvent = PointerEventPolyfill
  }
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useProfileStore.setState({ profiles: [], activeProfile: null, loaded: true })
  useSettingsStore.setState({ soundEnabled: true })
})
afterEach(() => cleanup())

const startAt = (level: number) =>
  saveLittleProgress(null, { ...emptyLittleProgress(), games: { patterns: { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

describe('a full round of "Ce urmează?"', () => {
  it.each([1, 3, 4])('level %i: a wrong tap wiggles (no buzzer), the second one lights the hint, the round ends with a sticker', async (level) => {
    startAt(level)
    renderAt('/mici/patterns')
    await screen.findByTestId('little-task')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const options = within(screen.getByTestId('pat-options')).getAllByRole('button')
      const right = options.find((b) => b.dataset.right === 'true')!
      const wrong = options.find((b) => b.dataset.right !== 'true')!
      expect(screen.getByTestId('pat-slot').textContent).toBe('❓')
      if (i === 0) {
        fireEvent.click(wrong)
        expect(screen.getByTestId(wrong.dataset.testid!).className).toContain('little-wiggle')
        expect(screen.getByTestId(right.dataset.testid!).className).not.toContain('little-hint')
        fireEvent.click(screen.getByTestId(wrong.dataset.testid!))
        expect(screen.getByTestId(right.dataset.testid!).className).toContain('little-hint')
        expect(sounds.playWrong).not.toHaveBeenCalled()
      }
      fireEvent.click(screen.getByTestId(right.dataset.testid!))
      /* the ❓ takes the answer */
      expect(screen.getByTestId('pat-slot')).toHaveAttribute('data-solved', 'true')
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.patterns).toMatchObject({ rounds: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'patterns', ctx: 'little', variant: `l${level}`, answered: 5 }))
  })

  it('level 5 (5–6 ani) shows growing dots and level 6 hides a cell in the middle', async () => {
    saveLittleProgress(null, { ...emptyLittleProgress(), age: '5-6', games: { patterns: { level: 5, best: 5, rounds: 1, stars: 5, lastPlayed: 1 } } })
    renderAt('/mici/patterns')
    await screen.findByTestId('pat-grow')
    expect(within(screen.getByTestId('pat-row')).getAllByTestId('pat-cell')).toHaveLength(3)
    cleanup()
    saveLittleProgress(null, { ...emptyLittleProgress(), age: '5-6', games: { patterns: { level: 6, best: 6, rounds: 1, stars: 5, lastPlayed: 1 } } })
    renderAt('/mici/patterns')
    await screen.findByTestId('pat-middle')
    const row = screen.getByTestId('pat-row')
    expect(within(row).getAllByTestId('pat-cell')).toHaveLength(5)
    /* the ❓ is not the last child */
    expect(row.lastElementChild).not.toBe(screen.getByTestId('pat-slot'))
  })
})

describe('dragging the answer onto the ❓', () => {
  const kit = (): LittleKit => ({ lang: 'ro', say: vi.fn(), sayTap: vi.fn(), voiceOn: true, reducedMotion: false, playRight: vi.fn() })
  const drag = (el: HTMLElement) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent(window, new PointerEvent('pointermove', { pointerId: 1, clientX: 100, clientY: 100 }))
    /* jsdom lays nothing out: every rect is 0,0,0,0, so (0, 0) is "on" the only drop zone */
    fireEvent(window, new PointerEvent('pointermove', { pointerId: 1, clientX: 0, clientY: 0 }))
    fireEvent(window, new PointerEvent('pointerup', { pointerId: 1, clientX: 0, clientY: 0 }))
  }

  it('a wrong choice dropped on the ❓ wiggles and comes back; the right one fills it', async () => {
    const t = makeRound({ level: 1, age: '3-4', lang: 'ro', seed: 11 })[0]
    const k = kit()
    const onDone = vi.fn()
    render(<game.TaskView task={t} age="3-4" kit={k} onDone={onDone} />)
    const wrong = t.options.find((o) => o.key !== t.answer.key)!
    drag(screen.getByTestId(`choice-${wrong.key}`))
    expect(screen.getByTestId(`choice-${wrong.key}`).className).toContain('little-wiggle')
    expect(k.playRight).not.toHaveBeenCalled()
    drag(screen.getByTestId(`choice-${t.answer.key}`))
    expect(screen.getByTestId('pat-slot')).toHaveAttribute('data-solved', 'true')
    expect(k.playRight).toHaveBeenCalledTimes(1)
    /* the whole pattern is read once more as a rhythm */
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining(t.cells.map((c) => c.name.ro).slice(0, 2).join(', ')))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })
})
