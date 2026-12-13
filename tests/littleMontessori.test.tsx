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
const tones = vi.hoisted(() => ({ playShaker: vi.fn() }))
vi.mock('@/little/games/montessori/tones', () => tones)

import LittleGamePage from '@/little/LittleGamePage'
import { levelsFor } from '@/little/adaptive'
import { NEVER_SAY } from '@/little/feedback'
import { emptyLittleProgress, loadLittleProgress, saveLittleProgress } from '@/little/progress'
import { getLittleGame } from '@/little/registry'
import { ROUND_TASKS, type LittleAge, type LittleKit, type LittleLang } from '@/little/types'
import game from '@/little/games/montessori'
import {
  CUBE_EDGES,
  SHAKER_VOICES,
  SPINDLE_POOL,
  makeRound,
  pairsTask,
  rodsTask,
  shadesTask,
  soundsTask,
  spindles,
  spindlesTask,
  towerTask,
  type MontessoriTask,
} from '@/little/games/montessori/generator'
import { mulberry32 } from '@/little/rng'

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 7919 + 13)
const AGES: LittleAge[] = ['3-4', '5-6']
const LANGS: LittleLang[] = ['ro', 'en']
const def = getLittleGame('montessori')!

describe('Activități Montessori: registry', () => {
  it('is presented as "inspirate din Montessori" (a method name: no logo, no brand claim) and has the planned levels', () => {
    expect(def.title.ro).toBe('Activități inspirate din Montessori')
    expect(def.title.ro + def.title.en + def.intro.ro + def.intro.en).not.toMatch(/®|™|certificat|oficial|official/i)
    expect(def.ready).toBe(true)
    expect(levelsFor(def, '3-4')).toEqual([1, 2, 3, 4, 5, 6])
    expect(levelsFor(def, '5-6')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })
})

describe('Activități Montessori: generator', () => {
  it('is deterministic for a seed', () => {
    expect(makeRound({ level: 8, age: '5-6', lang: 'ro', seed: 5 })).toEqual(makeRound({ level: 8, age: '5-6', lang: 'ro', seed: 5 }))
  })

  it(`every level × age × language × ${SEEDS.length} seeds: ${ROUND_TASKS} valid tasks`, () => {
    for (const age of AGES)
      for (const level of levelsFor(def, age))
        for (const lang of LANGS)
          for (const seed of SEEDS) {
            const tasks = makeRound({ level, age, lang, seed })
            expect(tasks).toHaveLength(ROUND_TASKS)
            expect(new Set(tasks.map((t) => t.id)).size).toBe(ROUND_TASKS)
            for (const t of tasks) check(t, level, age, lang)
            if (level === 9) {
              const targets = tasks.map((t) => (t.kind === 'spindles' ? t.target : -1))
              expect(new Set(targets).size).toBe(ROUND_TASKS)
              expect(targets.filter((d) => d === 0)).toHaveLength(1)
            }
          }
  }, 60_000)

  function check(t: MontessoriTask, level: number, age: LittleAge, lang: LittleLang) {
    expect(t.instruction.say.length).toBeGreaterThan(10)
    expect(t.instruction.say).not.toMatch(/undefined|NaN|\[object/)
    for (const w of NEVER_SAY) expect(t.instruction.say.toLowerCase()).not.toContain(w)
    switch (t.kind) {
      case 'tower': {
        expect(Object.keys(CUBE_EDGES).map(Number)).toContain(t.n)
        expect(t.cubes.map((c) => c.rank).sort((a, b) => a - b)).toEqual(Array.from({ length: t.n }, (_, i) => i + 1))
        /* the larger the cube, the earlier it goes in; sizes strictly decrease with the rank */
        const byRank = [...t.cubes].sort((a, b) => a.rank - b.rank)
        byRank.forEach((c, i) => i && expect(c.edge).toBeLessThan(byRank[i - 1].edge))
        expect(byRank.reduce((s, c) => s + c.edge, 0)).toBeLessThanOrEqual(300)
        expect(t.cubes.every((c, i) => c.rank === i + 1)).toBe(false) // the tray is not already in order
        expect(t.tone).toBeGreaterThanOrEqual(0)
        expect({ 1: [3], 3: [5], 7: [7], 8: [10], 9: [] }[level]).toContain(t.n)
        break
      }
      case 'rods': {
        expect(t.rods.map((r) => r.len).sort((a, b) => a - b)).toEqual(Array.from({ length: t.n }, (_, i) => i + 1))
        expect(t.rods.every((r, i) => r.len === i + 1)).toBe(false)
        if (level === 5) expect(t.n).toBe(5)
        else expect(t.n).toBeGreaterThanOrEqual(8)
        break
      }
      case 'shades': {
        const byRank = [...t.tablets].sort((a, b) => a.rank - b.rank)
        byRank.forEach((s, i) => i && expect(s.l - byRank[i - 1].l).toBeGreaterThanOrEqual(10))
        expect(byRank[0].l).toBeGreaterThanOrEqual(20)
        expect(byRank[byRank.length - 1].l).toBeLessThanOrEqual(90)
        expect(t.tablets.every((s, i) => s.rank === i + 1)).toBe(false)
        expect(t.instruction.say).toContain(lang === 'ro' ? 'de la cea mai închisă la cea mai deschisă' : 'from the darkest to the lightest')
        break
      }
      case 'pairs': {
        expect(level).toBe(2)
        expect(t.pairs).toBe(age === '3-4' ? 3 : 4)
        expect(t.tablets).toHaveLength(t.pairs * 2)
        const ls = new Map<number, number[]>()
        for (const s of t.tablets) ls.set(s.pair, [...(ls.get(s.pair) ?? []), s.l])
        expect(ls.size).toBe(t.pairs)
        for (const [, v] of ls) {
          expect(v).toHaveLength(2)
          expect(v[0]).toBe(v[1])
        }
        const distinct = [...ls.values()].map((v) => v[0]).sort((a, b) => a - b)
        distinct.forEach((l, i) => i && expect(l - distinct[i - 1]).toBeGreaterThanOrEqual(14))
        break
      }
      case 'spindles': {
        expect(level).toBe(9)
        expect(age).toBe('5-6')
        expect(t.target).toBeGreaterThanOrEqual(0)
        expect(t.target).toBeLessThanOrEqual(9)
        expect(t.pool).toBe(SPINDLE_POOL)
        if (t.target === 0) expect(t.instruction.say).toMatch(lang === 'ro' ? /Zero înseamnă niciunul/ : /Zero means none/)
        else expect(t.instruction.say).toContain(spindles(t.target, lang))
        break
      }
      case 'sounds': {
        expect(level).toBe(6)
        expect(t.pairs).toBeGreaterThanOrEqual(3)
        expect(t.shakers).toHaveLength(t.pairs * 2)
        const voiceOf = new Map<number, number>()
        for (const s of t.shakers) {
          expect(voiceOf.get(s.pair) ?? s.voice).toBe(s.voice)
          voiceOf.set(s.pair, s.voice)
        }
        expect(new Set(voiceOf.values()).size).toBe(t.pairs) // different pairs sound different
        break
      }
    }
  }

  it('the spindles agree: un fus, două fuse, nouă fuse; "niciun fus" for zero', () => {
    expect(spindles(1, 'ro')).toBe('un fus')
    expect(spindles(2, 'ro')).toBe('două fuse')
    expect(spindles(9, 'ro')).toBe('nouă fuse')
    expect(spindles(3, 'en')).toBe('three spindles')
    expect(spindlesTask(0, 'ro', 0).instruction.say).toContain('niciun fus')
    expect(spindlesTask(4, 'ro', 0).instruction.say).toBe('Pune patru fuse în căsuța cu cifra 4! Apoi atinge bifa.')
  })

  it('every shaker voice is told apart by pitch AND taps', () => {
    for (const [i, a] of SHAKER_VOICES.entries())
      for (const b of SHAKER_VOICES.slice(i + 1)) expect(a.hz !== b.hz || a.pulses !== b.pulses).toBe(true)
  })
})

/* ------------------------------------------------------------------ component */

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))
const kit = (): LittleKit => ({ lang: 'ro', say: vi.fn(), sayTap: vi.fn(), voiceOn: true, reducedMotion: false, playRight: vi.fn() })

beforeAll(async () => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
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

const piece = (id: string) => screen.getByTestId(`mont-piece-${id}`)
const work = () => screen.getByTestId('mont-work')
/** tap a piece, then tap the work */
const place = (id: string) => {
  fireEvent.click(piece(id))
  fireEvent.click(work())
}

describe('Turnul (cubes, largest first)', () => {
  it('a cube that is not the largest left shows on the tower, then goes back; 2 tries light the right cube; the order solves it', async () => {
    const k = kit()
    const onDone = vi.fn()
    const t = towerTask(5, 'ro', mulberry32(3), 0)
    render(<game.TaskView task={t} age="3-4" kit={k} onDone={onDone} />)
    expect(screen.getByTestId('mont-tray').children).toHaveLength(5)
    /* the second largest first: not steady */
    place('cube2')
    expect(screen.getByTestId('mont-tower')).toHaveAttribute('data-placed', '0')
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('turnul nu stă bine'))
    expect(work().querySelector('.little-wiggle')).not.toBeNull() // the cube sits on the tower, leaning
    expect(screen.queryByTestId('mont-piece-cube2')).toBeNull() // …and is not in the tray meanwhile
    expect(k.playRight).not.toHaveBeenCalled()
    await wait(1200)
    expect(work().querySelector('.little-wiggle')).toBeNull()
    expect(piece('cube2')).toBeInTheDocument() // back in the tray
    /* second wrong try: the largest glows */
    place('cube3')
    await wait(1200)
    expect(piece('cube1').className).toContain('little-hint')
    expect(piece('cube4').className).not.toContain('little-hint')
    for (let r = 1; r <= 5; r++) place(`cube${r}`)
    expect(k.playRight).toHaveBeenCalledTimes(1)
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('Turnul stă bine'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 2 }))
  })

  it('a cube can also be dragged onto the tower', async () => {
    const k = kit()
    const onDone = vi.fn()
    const t = towerTask(3, 'ro', mulberry32(8), 0)
    render(<game.TaskView task={t} age="3-4" kit={k} onDone={onDone} />)
    for (let r = 1; r <= 3; r++) {
      fireEvent.pointerDown(piece(`cube${r}`), { pointerId: 1, clientX: 200, clientY: 200 })
      fireEvent(window, new PointerEvent('pointermove', { pointerId: 1, clientX: 100, clientY: 100 }))
      fireEvent(window, new PointerEvent('pointermove', { pointerId: 1, clientX: 0, clientY: 0 })) // jsdom: the only zone is at 0,0
      fireEvent(window, new PointerEvent('pointerup', { pointerId: 1, clientX: 0, clientY: 0 }))
    }
    expect(k.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: true, wrongTries: 0 }))
  })
})

describe('Scara de bețe (number rods)', () => {
  it('each rod says its number when placed; the shortest goes first; the stair is read at the end', async () => {
    const k = kit()
    const onDone = vi.fn()
    render(<game.TaskView task={rodsTask(5, 'ro', mulberry32(4), 0)} age="3-4" kit={k} onDone={onDone} />)
    place('rod3') // not the shortest
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('scara nu iese'))
    await wait(1200)
    place('rod1')
    expect(k.sayTap).toHaveBeenLastCalledWith('unu')
    place('rod2')
    expect(k.sayTap).toHaveBeenLastCalledWith('doi')
    for (const n of [3, 4, 5]) place(`rod${n}`)
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('Scara este gata: unu, doi, trei, patru, cinci.'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })
})

describe('Nuanțe (dark → light)', () => {
  it('the darkest goes first; a lighter shade shows in the row and goes back', async () => {
    const k = kit()
    const onDone = vi.fn()
    const t = shadesTask(3, 'ro', mulberry32(6), 0)
    render(<game.TaskView task={t} age="3-4" kit={k} onDone={onDone} />)
    place('sh3')
    expect(screen.getByTestId('mont-slot-0').querySelector('.little-wiggle')).not.toBeNull()
    await wait(1200)
    for (const n of [1, 2, 3]) place(`sh${n}`)
    expect(k.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })
})

describe('Nuanțe: perechi identice', () => {
  it('tap a tablet, then its twin; a different shade wiggles and the 2nd wrong try lights a pair', async () => {
    const k = kit()
    const onDone = vi.fn()
    const t = pairsTask(3, 'ro', mulberry32(2), 0)
    render(<game.TaskView task={t} age="3-4" kit={k} onDone={onDone} />)
    const ids = (pair: number) => t.tablets.filter((x) => x.pair === pair).map((x) => x.id)
    const tab = (id: string) => screen.getByTestId(`mont-tablet-${id}`)
    const [a0, a1] = ids(0)
    const [b0] = ids(1)
    fireEvent.click(tab(a0))
    fireEvent.click(tab(b0))
    expect(tab(b0).className).toContain('little-wiggle')
    fireEvent.click(tab(a0))
    fireEvent.click(tab(b0))
    /* the first unmatched pair now glows */
    expect(screen.getByTestId('mont-pairs').querySelectorAll('.little-hint').length).toBe(2)
    for (const p of [0, 1, 2]) {
      const [x, y] = ids(p)
      fireEvent.click(tab(x))
      fireEvent.click(tab(y))
    }
    expect(a1).toBeTruthy()
    expect(screen.getByTestId('mont-pairs')).toHaveAttribute('data-matched', '6')
    expect(k.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 2 }))
  })
})

describe('Cutia cu fuse', () => {
  it('puts N spindles into box N: the wrong box says what it is, a wrong count says how many are in; the tick finishes', async () => {
    const k = kit()
    const onDone = vi.fn()
    render(<game.TaskView task={spindlesTask(3, 'ro', 0)} age="5-6" kit={k} onDone={onDone} />)
    expect(within(screen.getByTestId('mont-box')).getAllByRole('button')).toHaveLength(10)
    /* the wrong box */
    fireEvent.click(screen.getByTestId('mont-spindle-0'))
    fireEvent.click(screen.getByTestId('mont-box-5'))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('Aici este căsuța cu cifra 5.'))
    expect(screen.getByTestId('mont-spindles')).toHaveAttribute('data-count', '0')
    expect(screen.getAllByTestId(/mont-spindle-/)).toHaveLength(SPINDLE_POOL)
    /* two spindles, then the tick: not yet */
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByTestId('mont-spindle-0'))
      fireEvent.click(screen.getByTestId('mont-box-3'))
    }
    fireEvent.click(screen.getByTestId('mont-done'))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('Acum sunt două fuse.'))
    expect(screen.getByTestId('mont-box-3').className).toContain('little-hint') // 2 tries: the box glows
    /* one more; tap the box with nothing selected takes one back; put it again */
    fireEvent.click(screen.getByTestId('mont-box-3'))
    expect(screen.getByTestId('mont-spindles')).toHaveAttribute('data-count', '1')
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getByTestId('mont-spindle-0'))
      fireEvent.click(screen.getByTestId('mont-box-3'))
    }
    fireEvent.click(screen.getByTestId('mont-done'))
    expect(k.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 2 }))
  })

  it('zero: no spindle, the tick is right and says why; a spindle put in the 0 box is gently sent back', async () => {
    const k = kit()
    const onDone = vi.fn()
    render(<game.TaskView task={spindlesTask(0, 'ro', 0)} age="5-6" kit={k} onDone={onDone} />)
    fireEvent.click(screen.getByTestId('mont-spindle-0'))
    fireEvent.click(screen.getByTestId('mont-box-0'))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('La zero nu punem niciun fus.'))
    expect(screen.getByTestId('mont-spindles')).toHaveAttribute('data-count', '0')
    fireEvent.click(screen.getByTestId('mont-done'))
    expect(k.sayTap).toHaveBeenLastCalledWith(expect.stringContaining('Zero înseamnă niciun fus.'))
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 1 }))
  })
})

describe('Sunetele', () => {
  const t = soundsTask(3, 'ro', mulberry32(9), 0)
  const shaker = (id: string) => screen.getByTestId(`mont-shaker-${id}`)
  const twin = (id: string) => t.shakers.find((s) => s.id !== id && s.pair === t.shakers.find((x) => x.id === id)!.pair)!.id
  const other = (id: string) => t.shakers.find((s) => s.pair !== t.shakers.find((x) => x.id === id)!.pair)!.id

  it('every tap plays the shaker\'s tone; two that sound the same lock together', async () => {
    const k = kit()
    const onDone = vi.fn()
    render(<game.TaskView task={t} age="5-6" kit={k} onDone={onDone} />)
    const first = t.shakers[0].id
    fireEvent.click(shaker(first))
    const v = SHAKER_VOICES[t.shakers[0].voice]
    expect(tones.playShaker).toHaveBeenLastCalledWith(v.hz, v.pulses)
    /* a different sound: wiggle, kind line, no buzzer */
    fireEvent.click(shaker(other(first)))
    expect(shaker(other(first)).className).toContain('little-wiggle')
    fireEvent.click(shaker(first))
    fireEvent.click(shaker(other(first)))
    expect(screen.getByTestId('mont-sounds').querySelectorAll('.little-hint').length).toBe(2) // a pair glows
    for (const p of [0, 1, 2]) {
      const [a, b] = t.shakers.filter((s) => s.pair === p).map((s) => s.id)
      fireEvent.click(shaker(a))
      fireEvent.click(shaker(b))
    }
    expect(twin(first)).toBeTruthy()
    expect(screen.getByTestId('mont-sounds')).toHaveAttribute('data-matched', '6')
    expect(k.playRight).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(onDone).toHaveBeenCalledWith({ firstTry: false, wrongTries: 2 }))
  })

  it('with sound off in Settings it stays quiet and shows 🔇', () => {
    useSettingsStore.setState({ soundEnabled: false })
    render(<game.TaskView task={t} age="5-6" kit={kit()} onDone={vi.fn()} />)
    expect(screen.getByTestId('mont-sound-off')).toBeInTheDocument()
    fireEvent.click(shaker(t.shakers[0].id))
    expect(tones.playShaker).not.toHaveBeenCalled()
  })
})

describe('a full round through the runner', () => {
  const renderGame = () =>
    render(
      <MemoryRouter initialEntries={['/mici/montessori']}>
        <Routes>
          <Route path="/mici/:game" element={<LittleGamePage />} />
          <Route path="*" element={<p>elsewhere</p>} />
        </Routes>
      </MemoryRouter>,
    )

  it('level 1: five towers of 3 cubes, then the celebration, a sticker and the next level', async () => {
    renderGame()
    await screen.findByTestId('mont-tower')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      for (let r = 1; r <= 3; r++) place(`cube${r}`)
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(sounds.playCorrect).toHaveBeenCalledTimes(5)
    expect(sounds.playWrong).not.toHaveBeenCalled()
    expect(loadLittleProgress(null).games.montessori).toMatchObject({ rounds: 1, stars: 5, level: 2 })
    expect(tm.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'montessori', ctx: 'little', variant: 'l1', theme: '3-4', answered: 5, pct: 100 }))
  })

  it('level 9 (5–6 ani): the spindle box, one task per digit', async () => {
    saveLittleProgress(null, { ...emptyLittleProgress(), age: '5-6', games: { montessori: { level: 9, best: 9, rounds: 1, stars: 5, lastPlayed: 1 } } })
    renderGame()
    await screen.findByTestId('mont-spindles')
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(screen.getByTestId('little-stars').getAttribute('data-done')).toBe(String(i)))
      const target = Number(screen.getByTestId('mont-spindles').dataset.target)
      for (let k = 0; k < target; k++) {
        fireEvent.click(screen.getByTestId('mont-spindle-0'))
        fireEvent.click(screen.getByTestId(`mont-box-${target}`))
      }
      fireEvent.click(screen.getByTestId('mont-done'))
      await wait(20)
    }
    await screen.findByTestId('little-celebration')
    expect(loadLittleProgress(null).games.montessori).toMatchObject({ rounds: 2 })
  })
})
