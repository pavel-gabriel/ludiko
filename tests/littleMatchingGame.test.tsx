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
/* a device with a voice, so the spoken lines can be checked */
const voice = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn() }))
vi.mock('@/ui/speech/useReadAloud', () => ({ useReadAloud: () => ({ available: true, speaking: false, speak: voice.speak, stop: voice.stop }) }))
vi.mock('@/little/feedback', async (orig) => ({ ...(await orig<typeof import('@/little/feedback')>()), RIGHT_PAUSE_MS: 5 }))

import LittleGamePage from '@/little/LittleGamePage'
import { loadLittleProgress, saveLittleProgress, emptyLittleProgress } from '@/little/progress'
import { FLIP_BACK_MS } from '@/little/games/matching/MemoryBoard'

const renderGame = () =>
  render(
    <MemoryRouter initialEntries={['/mici/matching']}>
      <Routes>
        <Route path="/mici/:game" element={<LittleGamePage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  )

const atLevel = (level: number, age: '3-4' | '5-6' = '3-4') =>
  saveLittleProgress(null, { ...emptyLittleProgress(), age, games: { matching: { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const task = () => screen.getByTestId('little-task')
const stars = () => screen.getByTestId('little-stars').getAttribute('data-done')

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

describe('"Potriviri și perechi" level 1: "Cine face mu?"', () => {
  it('the sound is spoken; a wrong tap says what that animal says and wiggles (no buzzer); 2 wrong taps light the right one; a round ends with a sticker', async () => {
    renderGame()
    await screen.findByTestId('sound')
    /* the instruction is spoken with the game's intro: "Cine face … ?" */
    await waitFor(() => expect(voice.speak).toHaveBeenCalled())
    expect(voice.speak.mock.calls[0][0]).toMatch(/Hai să găsim perechile! Cine face .+\?/)
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      const buttons = within(task()).getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('choice-'))
      const right = buttons.find((b) => b.dataset.right === 'true')!
      const wrong = buttons.find((b) => b.dataset.right !== 'true')!
      if (i === 0) {
        fireEvent.click(wrong)
        expect(within(task()).getByTestId(wrong.dataset.testid!).className).toContain('little-wiggle')
        /* "Pisica face miau. Hai să mai încercăm!" */
        expect(voice.speak).toHaveBeenLastCalledWith(expect.stringMatching(/ face .+\. (Hai să mai încercăm!|Aproape! Mai încearcă o dată\.)/))
        expect(within(task()).getByTestId(right.dataset.testid!).className).not.toContain('little-hint')
        fireEvent.click(within(task()).getByTestId(wrong.dataset.testid!))
        expect(within(task()).getByTestId(right.dataset.testid!).className).toContain('little-hint')
        expect(sounds.playWrong).not.toHaveBeenCalled()
      }
      fireEvent.click(within(task()).getByTestId(right.dataset.testid!))
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.matching).toMatchObject({ rounds: 1, stars: 4, level: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'matching', ctx: 'little', variant: 'l1', theme: '3-4', answered: 5, pct: 80 }))
  })

  it('the youngest get two choices at first', async () => {
    renderGame()
    await screen.findByTestId('sound')
    expect(within(screen.getByTestId('sound-options')).getAllByRole('button')).toHaveLength(2)
  })
})

describe('"Potriviri și perechi" levels 2–4: drag or tap, then tap', () => {
  for (const [level, mode] of [[2, 'baby'], [3, 'shadow'], [4, 'together']] as const) {
    it(`level ${level} (${mode}): a wrong target wiggles, 2 wrong tries light the next thing and its target, every pair ends the task`, async () => {
      atLevel(level)
      renderGame()
      await screen.findByTestId('pairs')
      expect(screen.getByTestId('pairs')).toHaveAttribute('data-mode', mode)
      for (let i = 0; i < 5; i++) {
        await waitFor(() => expect(stars()).toBe(String(i)))
        const items = () => within(screen.getByTestId('pair-items')).queryAllByRole('button')
        if (i === 0) {
          const first = items()[0]
          const wrongTarget = screen.getAllByTestId(/^pair-target-/).find((t) => t.dataset.testid !== `pair-target-${first.dataset.target}`)!
          fireEvent.click(first)
          fireEvent.click(wrongTarget)
          expect(screen.getByTestId(first.dataset.testid!).className).toContain('little-wiggle')
          fireEvent.click(screen.getByTestId(first.dataset.testid!))
          fireEvent.click(wrongTarget)
          /* the hint: the first open thing and its target glow */
          expect(screen.getByTestId(first.dataset.testid!).querySelector('.little-hint')).not.toBeNull()
          expect(screen.getByTestId(`pair-target-${first.dataset.target}`).querySelector('.little-hint')).not.toBeNull()
          expect(sounds.playWrong).not.toHaveBeenCalled()
        }
        while (items().length > 0) {
          const it = items()[0]
          fireEvent.click(it)
          fireEvent.click(screen.getByTestId(`pair-target-${it.dataset.target}`))
        }
        await wait(20)
      }
      await screen.findByTestId('little-celebration')
      expect(loadLittleProgress(null).games.matching).toMatchObject({ rounds: 2 })
      expect(sounds.playWrong).not.toHaveBeenCalled()
    })
  }

  it('a shadow stays a dark shape until its thing is on it', async () => {
    atLevel(3)
    renderGame()
    await screen.findByTestId('pairs')
    const target = screen.getAllByTestId(/^pair-target-/)[0]
    expect(target.querySelector('[data-shadow="true"]')).not.toBeNull()
    fireEvent.click(screen.getByTestId(`pair-item-${target.dataset.testid!.replace('pair-target-', '')}`))
    fireEvent.click(target)
    expect(target.querySelector('[data-shadow="true"]')).toBeNull()
    expect(target).toHaveAttribute('data-done', 'true')
  })
})

describe('"Potriviri și perechi" level 5: gentle memory', () => {
  it('no timer and no move counter; two different cards turn back; matching cards stay up and say their name', async () => {
    atLevel(5)
    renderGame()
    await screen.findByTestId('memory')
    expect(screen.queryByText(/mutări|moves|[0-9]+:[0-9]{2}/i)).toBeNull()
    const cards = () => screen.getAllByTestId(/^card-\d+$/)
    expect(cards()).toHaveLength(4)
    const [a, b] = [cards()[0], cards().find((c) => c.dataset.pair !== cards()[0].dataset.pair)!]
    fireEvent.click(a)
    expect(a).toHaveAttribute('data-face', 'up')
    fireEvent.click(b)
    expect(b).toHaveAttribute('data-face', 'up')
    /* while two different cards are showing, a third tap does nothing */
    const c = cards().find((x) => x !== a && x !== b)!
    fireEvent.click(c)
    expect(c).toHaveAttribute('data-face', 'down')
    await wait(FLIP_BACK_MS + 100)
    expect(a).toHaveAttribute('data-face', 'down')
    expect(b).toHaveAttribute('data-face', 'down')
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(voice.speak.mock.calls.some((x) => /greșit|mai încercăm/i.test(String(x[0])))).toBe(false)

    /* a pair stays up */
    const mate = cards().find((x) => x !== a && x.dataset.pair === a.dataset.pair)!
    fireEvent.click(a)
    fireEvent.click(mate)
    expect(a).toHaveAttribute('data-face', 'up')
    expect(mate).toHaveAttribute('data-face', 'up')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(1)
  })

  it('a whole round: 2, 2, 2, 3 and 3 pairs for the youngest, then the celebration', async () => {
    atLevel(5)
    renderGame()
    await screen.findByTestId('memory')
    const sizes: string[] = []
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      sizes.push(screen.getByTestId('memory').getAttribute('data-pairs')!)
      const cards = screen.getAllByTestId(/^card-\d+$/)
      const pairs = [...new Set(cards.map((c) => c.dataset.pair))]
      for (const p of pairs) cards.filter((c) => c.dataset.pair === p).forEach((c) => fireEvent.click(c))
      await wait(30)
    }
    expect(sizes).toEqual(['2', '2', '2', '3', '3'])
    await screen.findByTestId('little-celebration')
    /* no mix-ups: all five at the first try, so the next round is a level up (the last level stays) */
    expect(loadLittleProgress(null).games.matching).toMatchObject({ rounds: 2, stars: 10, level: 5 })
  })

  it('after three mix-ups a pair whose cards were both seen glows', async () => {
    atLevel(5, '5-6')
    renderGame()
    await screen.findByTestId('memory')
    const cards = screen.getAllByTestId(/^card-\d+$/)
    const pairs = [...new Set(cards.map((c) => c.dataset.pair))]
    expect(pairs).toHaveLength(2)
    const of = (p: string) => cards.filter((c) => c.dataset.pair === p)
    /* A1 B1 (mix), A2 B2 (mix), A1 B2 (mix): every card has been seen */
    for (const [x, y] of [[of(pairs[0])[0], of(pairs[1])[0]], [of(pairs[0])[1], of(pairs[1])[1]], [of(pairs[0])[0], of(pairs[1])[1]]]) {
      fireEvent.click(x)
      fireEvent.click(y)
      await wait(FLIP_BACK_MS + 60)
    }
    expect(cards.some((c) => c.querySelector('.little-hint'))).toBe(true)
  })
})
