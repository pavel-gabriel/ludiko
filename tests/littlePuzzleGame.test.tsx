import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import i18n from '@/i18n/config'
import { useProfileStore } from '@/store/profileStore'
import { useSettingsStore } from '@/store/settingsStore'

const sounds = vi.hoisted(() => ({ playCorrect: vi.fn(), playWrong: vi.fn(), playFinish: vi.fn(), playCountdownBeep: vi.fn(), playGo: vi.fn() }))
vi.mock('@/utils/sounds', () => sounds)
const tm = vi.hoisted(() => ({ track: vi.fn(), trackPage: vi.fn(), setTelemetryEnabled: vi.fn(), telemetryOn: () => true }))
vi.mock('@/telemetry/track', () => tm)
const click = vi.hoisted(() => ({ playClick: vi.fn() }))
vi.mock('@/little/games/puzzle/click', () => click)
const voice = vi.hoisted(() => ({ speak: vi.fn(), stop: vi.fn() }))
vi.mock('@/ui/speech/useReadAloud', () => ({ useReadAloud: () => ({ available: true, speaking: false, speak: voice.speak, stop: voice.stop }) }))
vi.mock('@/little/feedback', async (orig) => ({ ...(await orig<typeof import('@/little/feedback')>()), RIGHT_PAUSE_MS: 5 }))

import LittleGamePage from '@/little/LittleGamePage'
import { loadLittleProgress, saveLittleProgress, emptyLittleProgress } from '@/little/progress'
import { getScene } from '@/little/games/puzzle/scenes'

const renderGame = () =>
  render(
    <MemoryRouter initialEntries={['/mici/puzzle']}>
      <Routes>
        <Route path="/mici/:game" element={<LittleGamePage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  )

const atLevel = (level: number, age: '3-4' | '5-6' = '3-4') =>
  saveLittleProgress(null, { ...emptyLittleProgress(), age, games: { puzzle: { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const stars = () => screen.getByTestId('little-stars').getAttribute('data-done')
const pieces = () => screen.getAllByTestId(/^piece-\d+$/)
const piece = (i: number) => screen.getByTestId(`piece-${i}`)
const cell = (i: number) => screen.getByTestId(`cell-${i}`)
const opacityOf = () => Number((screen.getByTestId('puzzle-ghost') as HTMLElement).style.opacity)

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

describe('"Puzzle cu imagini"', () => {
  it('level 1: two pieces; the picture is faintly outlined; a wrong place wiggles, 2 wrong tries light the piece and its place; the name is spoken when complete', async () => {
    renderGame()
    await screen.findByTestId('puzzle')
    expect(pieces()).toHaveLength(2)
    expect(opacityOf()).toBeGreaterThan(0.2)
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      const scene = getScene(screen.getByTestId('puzzle').dataset.scene!)
      expect(pieces()).toHaveLength(2)
      if (i === 0) {
        /* tap piece 0, then the place of piece 1 */
        fireEvent.click(piece(0))
        expect(piece(0)).toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(cell(1))
        expect(piece(0).querySelector('.little-wiggle')).not.toBeNull()
        expect(piece(0)).toHaveAttribute('data-placed', 'false')
        /* the piece stays selected after a wrong place, so the next try is one tap */
        expect(piece(0)).toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(cell(1))
        /* the hint: the first loose piece and its place glow */
        const next = pieces().find((p) => p.querySelector('.little-hint'))!
        expect(next).toBeTruthy()
        expect(cell(Number(next.dataset.testid!.replace('piece-', ''))).querySelector('.little-hint')).not.toBeNull()
        expect(click.playClick).not.toHaveBeenCalled()
        expect(sounds.playWrong).not.toHaveBeenCalled()
      }
      for (let k = 0; k < 2; k++) {
        if (piece(k).getAttribute('aria-pressed') !== 'true') fireEvent.click(piece(k))
        fireEvent.click(cell(k))
        expect(piece(k)).toHaveAttribute('data-placed', 'true')
      }
      /* the name of the picture, with the praise */
      expect(voice.speak).toHaveBeenLastCalledWith(expect.stringContaining(`Este ${scene.name.ro.phrase}!`))
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(click.playClick).toHaveBeenCalledTimes(10)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.puzzle).toMatchObject({ rounds: 1, level: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'puzzle', ctx: 'little', variant: 'l1', theme: '3-4', answered: 5 }))
  })

  it.each([
    [2, 4],
    [3, 6],
  ])('level %i has %i pieces, all of them can be placed by tapping', async (level, n) => {
    atLevel(level)
    renderGame()
    await screen.findByTestId('puzzle')
    expect(pieces()).toHaveLength(n)
    for (let k = 0; k < n; k++) {
      fireEvent.click(piece(k))
      fireEvent.click(cell(k))
    }
    await waitFor(() => expect(stars()).toBe('1'))
  })

  it('level 4 (5–6 ani): 9 pieces and no outline until two pieces went wrong', async () => {
    atLevel(4, '5-6')
    renderGame()
    await screen.findByTestId('puzzle')
    expect(pieces()).toHaveLength(9)
    expect(opacityOf()).toBe(0)
    fireEvent.click(piece(0))
    for (let k = 0; k < 2; k++) fireEvent.click(cell(1))
    expect(opacityOf()).toBeGreaterThan(0.2)
  })

  it('a piece cannot be placed twice and a placed piece cannot be picked up', async () => {
    atLevel(2)
    renderGame()
    await screen.findByTestId('puzzle')
    fireEvent.click(piece(0))
    fireEvent.click(cell(0))
    expect(piece(0)).toBeDisabled()
    expect(cell(0)).toBeDisabled()
    expect(click.playClick).toHaveBeenCalledTimes(1)
    fireEvent.click(cell(0))
    expect(click.playClick).toHaveBeenCalledTimes(1)
  })
})
