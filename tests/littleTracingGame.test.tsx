import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
import { emptyLittleProgress, loadLittleProgress, saveLittleProgress } from '@/little/progress'
import game from '@/little/games/tracing'
import { makeRound } from '@/little/games/tracing/generator'
import { glyphById, type Pt } from '@/little/games/tracing/strokes'
import { sampleAlong } from '@/little/games/tracing/core'
import type { LittleKit } from '@/little/types'

/* jsdom has no PointerEvent: a MouseEvent that also carries pointerId and pointerType */
class TestPointerEvent extends MouseEvent {
  pointerId: number
  pointerType: string
  constructor(type: string, init: MouseEventInit & { pointerId?: number; pointerType?: string } = {}) {
    super(type, init)
    this.pointerId = init.pointerId ?? 1
    this.pointerType = init.pointerType ?? 'mouse'
  }
}

/* the board is 100 × 100 px at (0,0): client coordinates are box coordinates */
beforeAll(async () => {
  ;(window as unknown as { PointerEvent: unknown }).PointerEvent ??= TestPointerEvent
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useProfileStore.setState({ profiles: [], activeProfile: null, loaded: true })
  useSettingsStore.setState({ soundEnabled: true })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect,
  )
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const stars = () => screen.getByTestId('little-stars').getAttribute('data-done')
const board = () => screen.getByTestId('trace-board')
const ptr = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', [x, y]: Pt) =>
  fireEvent[type](board(), { clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', button: 0 })

/** the finger walks along the glyph's strokes (one event per checkpoint) */
function drawGlyph(glyphId: string, only?: number[]) {
  const g = glyphById(glyphId)
  g.strokes.forEach((s, i) => {
    if (only && !only.includes(i)) return
    const pts = sampleAlong(s)
    ptr('pointerDown', pts[0])
    for (const p of pts.slice(1)) ptr('pointerMove', p)
    ptr('pointerUp', pts[pts.length - 1])
  })
}

const startAt = (level: number, age: '3-4' | '5-6') =>
  saveLittleProgress(null, { ...emptyLittleProgress(), age, games: { tracing: { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/mici/tracing']}>
      <Routes>
        <Route path="/mici/:game" element={<LittleGamePage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </MemoryRouter>,
  )

describe('a full round of "Trasăm cu degetul"', () => {
  it('level 1 (3–4 ani): off-path touches never fail (no sound, no red), two misses light the start dot, tracing finishes the line', async () => {
    renderAt()
    await screen.findByTestId('trace')
    expect(screen.getByTestId('little-task')).toHaveAttribute('data-level', '1')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      const glyph = screen.getByTestId('trace').getAttribute('data-glyph')!
      const start = glyphById(glyph).strokes[0][0]
      expect(screen.getByTestId('start-0')).toHaveAttribute('data-now', 'true')
      expect(screen.getByTestId('start-0').textContent).toBe('1') // the numbered start dot
      if (i === 0) {
        /* touching far from the line: nothing grows, nothing is said, nothing is wrong */
        expect(screen.getByTestId('start-0').querySelector('circle[stroke-width="2.6"]')).toBeNull()
        const far: Pt = [Math.abs(start[0] - 90) < 30 ? 6 : 94, 96]
        ptr('pointerDown', far)
        ptr('pointerMove', [far[0], 92])
        ptr('pointerUp', far)
        expect(board()).toHaveAttribute('data-covered', '0')
        expect(screen.queryByTestId('trail-0')).toBeNull()
        ptr('pointerDown', far)
        ptr('pointerUp', far)
        expect(screen.getByTestId('start-0').querySelector('circle[stroke-width="2.6"]')).not.toBeNull() // the hint
        expect(sounds.playWrong).not.toHaveBeenCalled()
        expect(sounds.playCorrect).not.toHaveBeenCalled()
        /* half the line: the trail grows only as far as the finger got */
        const pts = sampleAlong(glyphById(glyph).strokes[0])
        ptr('pointerDown', pts[0])
        for (const p of pts.slice(1, Math.floor(pts.length / 2))) ptr('pointerMove', p)
        ptr('pointerUp', pts[Math.floor(pts.length / 2)])
        expect(screen.getByTestId('trail-0')).toBeInTheDocument()
        expect(board()).toHaveAttribute('data-done', 'false')
      }
      drawGlyph(glyph)
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.tracing).toMatchObject({ rounds: 1, stars: 4 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'tracing', ctx: 'little', variant: 'l1', theme: '3-4', ok: true }))
  })

  it('level 5 (5–6 ani): a letter with several strokes shows the next numbered dot only after the stroke before it', async () => {
    startAt(5, '5-6')
    renderAt()
    await screen.findByTestId('trace')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      const glyph = screen.getByTestId('trace').getAttribute('data-glyph')!
      const strokes = glyphById(glyph).strokes.length
      for (let k = 0; k < strokes; k++) {
        expect(screen.getByTestId(`start-${k}`)).toHaveAttribute('data-now', 'true')
        expect(screen.getByTestId(`start-${k}`).textContent).toBe(String(k + 1))
        for (let later = k + 1; later < strokes; later++) expect(screen.getByTestId(`start-${later}`)).toHaveAttribute('data-now', 'false')
        drawGlyph(glyph, [k])
        if (k < strokes - 1) expect(screen.queryByTestId(`start-${k}`)).toBeNull()
      }
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
  })

  it('level 6 "Litere de atins": the sandpaper letter is traced, its sound is spoken, the example word appears', async () => {
    startAt(6, '5-6')
    renderAt()
    await screen.findByTestId('trace')
    expect(screen.getByTestId('trace')).toHaveAttribute('data-mode', 'sand')
    const glyph = screen.getByTestId('trace').getAttribute('data-glyph')!
    expect(board().querySelector('pattern#sand-grain')).not.toBeNull() // the sandy texture
    expect(screen.getByTestId('trace-example')).toHaveAttribute('aria-hidden', 'true')
    drawGlyph(glyph)
    await waitFor(() => expect(board()).toHaveAttribute('data-done', 'true'))
    expect(screen.getByTestId('trace-example')).toHaveAttribute('aria-hidden', 'false')
  })
})

describe('the board', () => {
  const kit = (): LittleKit => ({ lang: 'ro', say: vi.fn(), sayTap: vi.fn(), voiceOn: true, reducedMotion: false, playRight: vi.fn() })

  it('speaks the sound of a sandpaper letter when a stroke is done, and the whole line when it is finished', async () => {
    const k = kit()
    const t = makeRound({ level: 6, age: '5-6', lang: 'ro', seed: 2 }).find((x) => glyphById(x.glyph).strokes.length > 1)!
    const onDone = vi.fn()
    render(<game.TaskView task={t} age="5-6" kit={k} onDone={onDone} />)
    drawGlyph(t.glyph, [0])
    expect(k.sayTap).toHaveBeenCalledWith(t.letter!.sound)
    drawGlyph(t.glyph)
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining(t.doneSay))
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
    expect(onDone.mock.calls[0][0]).toEqual({ firstTry: true, wrongTries: 0 })
  })

  it('has no page scroll while tracing (touch-action none) and a keyboard way to finish', async () => {
    const t = makeRound({ level: 3, age: '3-4', lang: 'ro', seed: 4 })[0]
    const onDone = vi.fn()
    render(<game.TaskView task={t} age="3-4" kit={kit()} onDone={onDone} />)
    expect(board().style.touchAction).toBe('none')
    expect(board().getAttribute('class')).toContain('little-drag')
    fireEvent.click(within(screen.getByTestId('trace')).getByTestId('trace-skip'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 3 }))
  })

  it('a right-click or a missing box size starts nothing', () => {
    const t = makeRound({ level: 1, age: '5-6', lang: 'ro', seed: 4 })[0]
    render(<game.TaskView task={t} age="5-6" kit={kit()} onDone={vi.fn()} />)
    const g = glyphById(t.glyph).strokes[0]
    const ev = createEvent.pointerDown(board(), { clientX: g[0][0], clientY: g[0][1], pointerType: 'mouse', button: 2 })
    fireEvent(board(), ev)
    expect(board()).toHaveAttribute('data-covered', '0')
  })
})
