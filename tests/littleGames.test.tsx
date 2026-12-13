import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'
import { useProfileStore } from '@/store/profileStore'
import { useSettingsStore } from '@/store/settingsStore'

/* no buzzer: the wrong sound must never be played; the right one is counted */
const sounds = vi.hoisted(() => ({ playCorrect: vi.fn(), playWrong: vi.fn(), playFinish: vi.fn(), playCountdownBeep: vi.fn(), playGo: vi.fn() }))
vi.mock('@/utils/sounds', () => sounds)
const tm = vi.hoisted(() => ({ track: vi.fn(), trackPage: vi.fn(), setTelemetryEnabled: vi.fn(), telemetryOn: () => true }))
vi.mock('@/telemetry/track', () => tm)
/* shorter pauses so a whole round runs fast */
vi.mock('@/little/feedback', async (orig) => ({ ...(await orig<typeof import('@/little/feedback')>()), RIGHT_PAUSE_MS: 5 }))

import LittleGamePage from '@/little/LittleGamePage'
import LittleHomePage from '@/little/LittleHomePage'
import { visibleGames } from '@/little/registry'
import { loadLittleProgress, saveLittleProgress, emptyLittleProgress, STICKERS } from '@/little/progress'
import gameCS from '@/little/games/colors-shapes'
import { makeRound as csRound } from '@/little/games/colors-shapes/generator'
import type { LittleKit } from '@/little/types'

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}
const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mici" element={<LittleHomePage />} />
        <Route path="/mici/:game" element={<LittleGamePage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const task = () => screen.getByTestId('little-task')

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

describe('/mici home', () => {
  it('shows only the playable games as big picture cards, the stickers and the parent corner', async () => {
    saveLittleProgress(null, { ...emptyLittleProgress(), stickers: ['🦄', '🐞'] })
    renderAt('/mici')
    const games = await screen.findByTestId('little-games')
    expect(within(games).getAllByRole('button').map((b) => b.getAttribute('data-testid'))).toEqual(visibleGames().map((g) => `little-game-${g.id}`))
    expect(screen.getByTestId('little-stickers').textContent).toContain('🦄🐞')
    /* the parent picks the age band; it is remembered on this device */
    fireEvent.click(screen.getByTestId('little-age-5-6'))
    expect(loadLittleProgress(null).age).toBe('5-6')
    fireEvent.click(screen.getByTestId('little-game-counting'))
    expect(screen.getByTestId('where').textContent).toBe('/mici/counting')
  })

  it('an unknown or not-yet-built game goes back to /mici', async () => {
    renderAt('/mici/not-a-game')
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/mici'))
  })
})

describe('a full round of "Culori și forme" (level 1, 3–4 ani)', () => {
  it('5 tasks; a wrong tap wiggles (no buzzer), 2 wrong taps light the hint; the round ends with a sticker', async () => {
    renderAt('/mici/colors-shapes')
    await screen.findByTestId('little-task')
    /* no voice in jsdom: the instruction is shown as picture + word */
    expect(screen.getByTestId('little-instruction')).toHaveAttribute('data-big', 'true')
    expect(task()).toHaveAttribute('data-level', '1')

    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const buttons = within(task()).getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('choice-'))
      const right = buttons.find((b) => b.dataset.right === 'true')!
      const wrong = buttons.find((b) => b.dataset.right !== 'true')!
      if (i === 0) {
        fireEvent.click(wrong)
        expect(within(task()).getByTestId(wrong.dataset.testid!).className).toContain('little-wiggle')
        expect(right.className).not.toContain('little-hint')
        fireEvent.click(within(task()).getByTestId(wrong.dataset.testid!))
        expect(within(task()).getByTestId(right.dataset.testid!).className).toContain('little-hint')
        expect(sounds.playWrong).not.toHaveBeenCalled()
        expect(sounds.playCorrect).not.toHaveBeenCalled()
      }
      fireEvent.click(within(task()).getByTestId(right.dataset.testid!))
      await wait(20)
    }

    await screen.findByTestId('little-celebration')
    expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe('5')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playFinish).toHaveBeenCalledTimes(1)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    const p = loadLittleProgress(null)
    expect(p.games['colors-shapes']).toMatchObject({ rounds: 1, stars: 4, level: 2 })
    expect(p.stickers).toEqual([STICKERS[0]])
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'colors-shapes', ctx: 'little', variant: 'l1', theme: '3-4', players: 1, answered: 5, pct: 80, ok: true, skills: [] }))

    /* ▶ plays the next round at the new level */
    fireEvent.click(screen.getByTestId('little-round-again'))
    await waitFor(() => expect(task()).toHaveAttribute('data-level', '2'))
    expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe('0')
  })
})

describe('a full round of "Numărăm cu degețelul"', () => {
  it('level 1: tap each thing, it is counted aloud 1..N, the number appears big', async () => {
    renderAt('/mici/counting')
    await screen.findByTestId('count-tap')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const objs = within(screen.getByTestId('count-group')).getAllByRole('button')
      objs.forEach((o) => fireEvent.click(o))
      /* each counted thing wears its number */
      expect(within(screen.getByTestId('count-group')).getByLabelText(String(['unu', 'doi', 'trei', 'patru', 'cinci'][objs.length - 1]))).toBeInTheDocument()
      expect(screen.getByTestId('count-total').textContent).toBe(String(objs.length))
      await wait(760)
    }
    await screen.findByTestId('little-celebration')
    expect(loadLittleProgress(null).games.counting).toMatchObject({ rounds: 1, stars: 5, level: 2 })
    expect(sounds.playWrong).not.toHaveBeenCalled()
  })

  it('level 2 "Arată-mi 3 mere": a wrong count wiggles the tick and, the second time, shows the hint places', async () => {
    saveLittleProgress(null, { ...emptyLittleProgress(), games: { counting: { level: 2, best: 2, rounds: 1, stars: 5, lastPlayed: 1 } } })
    renderAt('/mici/counting')
    await screen.findByTestId('show-me')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      /* the big instruction (no voice in jsdom) shows the picture and the number */
      const target = Number(/(\d+)/.exec(screen.getByTestId('little-instruction').textContent ?? '')?.[1])
      expect(target).toBeGreaterThanOrEqual(1)
      const pool = () => within(screen.getByTestId('show-me-pool')).getAllByRole('button')
      if (i === 0) {
        /* one too many, then check: wrong (twice) */
        for (let k = 0; k <= target; k++) fireEvent.click(pool()[0])
        expect(screen.getByTestId('show-me-basket')).toHaveAttribute('data-count', String(target + 1))
        fireEvent.click(screen.getByTestId('show-me-done'))
        expect(screen.getByTestId('show-me-done').className).toContain('little-wiggle')
        expect(screen.getByTestId('show-me-basket').querySelector('.little-hint')).toBeNull()
        fireEvent.click(screen.getByTestId('show-me-done'))
        /* 2 wrong tries: the basket glows */
        expect(screen.getByTestId('show-me-basket').querySelector('.little-hint')).not.toBeNull()
        /* tap one in the basket to take it back out */
        fireEvent.click(within(screen.getByTestId('show-me-basket')).getAllByRole('button')[0])
        expect(screen.getByTestId('show-me-basket')).toHaveAttribute('data-count', String(target))
      } else {
        for (let k = 0; k < target; k++) fireEvent.click(pool()[0])
      }
      fireEvent.click(screen.getByTestId('show-me-done'))
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(loadLittleProgress(null).games.counting).toMatchObject({ rounds: 2, stars: 9 })
    expect(sounds.playWrong).not.toHaveBeenCalled()
  })
})

describe('sorting (drag or tap-then-tap)', () => {
  it('a thing tapped then its basket goes in; the wrong basket sends it back with a wiggle', async () => {
    const kit: LittleKit = { lang: 'ro', say: vi.fn(), sayTap: vi.fn(), voiceOn: true, reducedMotion: false, playRight: vi.fn() }
    const t = csRound({ level: 3, age: '3-4', lang: 'ro', seed: 3 })[0]
    if (t.kind !== 'sort-color') throw new Error('expected a sort task')
    const onDone = vi.fn()
    render(<gameCS.TaskView task={t} age="3-4" kit={kit} onDone={onDone} />)
    const [a, b] = t.baskets
    const first = t.items[0]
    const other = first.color === a ? b : a
    fireEvent.click(screen.getByTestId(`sort-item-${first.id}`))
    expect(kit.sayTap).toHaveBeenLastCalledWith(expect.stringMatching(/ (roșu|roșie|galben|galbenă|albastru|albastră|verde)$/))
    fireEvent.click(screen.getByTestId(`basket-${other}`))
    expect(screen.getByTestId(`sort-item-${first.id}`).className).toContain('little-wiggle')
    expect(kit.playRight).not.toHaveBeenCalled()
    for (const item of t.items) {
      fireEvent.click(screen.getByTestId(`sort-item-${item.id}`))
      fireEvent.click(screen.getByTestId(`basket-${item.color}`))
    }
    expect(screen.queryAllByTestId(/^sort-item-/)).toHaveLength(0)
    expect(kit.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })
})
