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
import { emptyLittleProgress, loadLittleProgress, saveLittleProgress } from '@/little/progress'
import game from '@/little/games/sounds-letters'
import { makeRound } from '@/little/games/sounds-letters/generator'
import type { LittleKit } from '@/little/types'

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
const task = () => screen.getByTestId('little-task')
const stars = () => screen.getByTestId('little-stars').getAttribute('data-done')
const startAt = (level: number, age: '3-4' | '5-6' = '3-4') =>
  saveLittleProgress(null, { ...emptyLittleProgress(), age, games: { 'sounds-letters': { level, best: level, rounds: 1, stars: 5, lastPlayed: 1 } } })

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

const choices = () => within(task()).getAllByRole('button').filter((b) => b.dataset.testid?.startsWith('choice-'))

describe('a full round of "Sunete și litere"', () => {
  it('level 1 "Ce auzi?" (3–4 ani): a wrong tap wiggles (no buzzer), 2 wrong taps light the hint, the round ends with a sticker', async () => {
    renderAt('/mici/sounds-letters')
    await screen.findByTestId('sl-hear-task')
    expect(task()).toHaveAttribute('data-level', '1')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      expect(choices()).toHaveLength(i < 3 ? 2 : 3)
      const right = choices().find((b) => b.dataset.right === 'true')!
      const wrong = choices().find((b) => b.dataset.right !== 'true')!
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
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games['sounds-letters']).toMatchObject({ rounds: 1, stars: 4, level: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'sounds-letters', ctx: 'little', variant: 'l1', theme: '3-4', ok: true }))
  })

  it('level 2 (clap the syllables): drum once per syllable, ✔️, then pick how many; a wrong number gives a hint', async () => {
    startAt(2)
    renderAt('/mici/sounds-letters')
    await screen.findByTestId('sl-clap')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(stars()).toBe(String(i)))
      const n = Number(screen.getByTestId('sl-clap').getAttribute('data-syllables'))
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(3) // 3–4 ani
      expect(screen.queryByTestId('drum-done')).toBeNull() // nothing to confirm before the first clap
      for (let k = 0; k < n; k++) fireEvent.click(screen.getByTestId('drum'))
      expect(screen.getByTestId('sl-claps')).toHaveAttribute('data-taps', String(n))
      expect(within(screen.getByTestId('sl-syllables')).getAllByText(/.+/).filter((e) => e.getAttribute('data-lit') === 'true')).toHaveLength(n)
      fireEvent.click(screen.getByTestId('drum-done'))
      expect(choices()).toHaveLength(3)
      if (i === 0) {
        const wrong = choices().find((b) => b.dataset.right !== 'true')!
        fireEvent.click(wrong)
        fireEvent.click(within(task()).getByTestId(wrong.dataset.testid!))
        expect(choices().find((b) => b.dataset.right === 'true')!.className).toContain('little-hint')
      }
      fireEvent.click(choices().find((b) => b.dataset.right === 'true')!)
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(loadLittleProgress(null).games['sounds-letters']).toMatchObject({ rounds: 2 })
    expect(sounds.playWrong).not.toHaveBeenCalled()
  })

  it('levels 3–5 (5–6 ani): first sound by picture or letter, letters (Ă Â Î Ș Ț), big and small letters', async () => {
    for (const [level, testid] of [[3, /^sl-sound-(pic|letter)$/], [4, /^sl-letter$/], [5, /^sl-case$/]] as const) {
      startAt(level, '5-6')
      const { unmount } = renderAt('/mici/sounds-letters')
      await screen.findByTestId('little-task')
      expect(task()).toHaveAttribute('data-level', String(level))
      for (let i = 0; i < 5; i++) {
        await waitFor(() => expect(stars()).toBe(String(i)))
        expect(within(task()).getByTestId(testid)).toBeInTheDocument()
        if (i === 1) {
          const wrong = choices().find((b) => b.dataset.right !== 'true')!
          fireEvent.click(wrong)
          expect(within(task()).getByTestId(wrong.dataset.testid!).className).toContain('little-wiggle')
        }
        fireEvent.click(choices().find((b) => b.dataset.right === 'true')!)
        await wait(20)
      }
      await screen.findByTestId('little-celebration')
      unmount()
      localStorage.clear()
    }
    expect(sounds.playWrong).not.toHaveBeenCalled()
  })
})

describe('letters on screen', () => {
  const kit = (): LittleKit => ({ lang: 'ro', say: vi.fn(), sayTap: vi.fn(), voiceOn: true, reducedMotion: false, playRight: vi.fn() })

  it('a letter task shows big capital letters and speaks the name, sound and example word of a tapped wrong letter', async () => {
    const k = kit()
    const t = makeRound({ level: 4, age: '5-6', lang: 'ro', seed: 11 })[0]
    if (t.kind !== 'letter') throw new Error('expected a letter task')
    const onDone = vi.fn()
    render(<game.TaskView task={t} age="5-6" kit={k} onDone={onDone} />)
    const wrong = t.options.find((o) => o.id !== t.answer)!
    fireEvent.click(screen.getByTestId(`choice-${wrong.id}`))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining(`litera ${wrong.letter.name}`))
    expect(screen.getByTestId(`choice-${wrong.id}`).textContent).toBe(wrong.letter.id)
    fireEvent.click(screen.getByTestId(`choice-${t.answer}`))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining(', ca în '))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })

  it('the small-letter task shows a capital big and offers small letters (and the other way round)', () => {
    const tasks = makeRound({ level: 5, age: '5-6', lang: 'ro', seed: 5 })
    const upper = tasks[0]
    const lower = tasks[4]
    if (upper.kind !== 'case' || lower.kind !== 'case') throw new Error('expected case tasks')
    const { unmount } = render(<game.TaskView task={upper} age="5-6" kit={kit()} onDone={vi.fn()} />)
    expect(screen.getByTestId('sl-case').textContent).toContain(upper.letter.id)
    for (const o of upper.options) expect(screen.getByTestId(`choice-${o.id}`).textContent).toBe(o.letter.lower)
    unmount()
    render(<game.TaskView task={lower} age="5-6" kit={kit()} onDone={vi.fn()} />)
    expect(screen.getByTestId('sl-case').textContent).toContain(lower.letter.lower)
    for (const o of lower.options) expect(screen.getByTestId(`choice-${o.id}`).textContent).toBe(o.letter.id)
  })
})
