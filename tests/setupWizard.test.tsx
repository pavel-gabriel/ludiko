import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import i18n from '@/i18n/config'
import type { ChildProfile } from '@/profiles/types'
import type { Grade } from '@/engine/types'
import { useProfileStore } from '@/store/profileStore'
import { PLAY_PRESETS } from '@/components/play/presets'
import { ANIMALS } from '@/utils/animalNames'

const rm = vi.hoisted(() => ({
  buildRoom: vi.fn((name: string, settings: object, avatar: string) => ({
    id: 'room1', code: 'ABC234', hostId: 'u1', status: 'waiting', createdAt: Date.now(), settings,
    players: [{ id: 'u1', name, avatar, score: 0, isHost: true, isReady: true }],
  })),
  buildPlayer: vi.fn((name: string, _n: number, avatar: string, id: string) => ({ id, name, avatar, score: 0, isHost: false, isReady: false })),
  coPlayerId: (id: string) => `${id}_2`,
  createRoomInDB: vi.fn(async () => {}),
  registerDisconnectCleanup: vi.fn(),
  lookupRoomByCode: vi.fn(),
  joinRoomByCode: vi.fn(),
}))
vi.mock('@/services/roomManager', () => rm)
vi.mock('@/services/authService', () => ({ ensureAnonymousAuth: vi.fn(async () => null), getCurrentUid: () => 'u1' }))

import { useRoomStore } from '@/store/roomStore'
import CreateRoom from '@/components/lobby/CreateRoom'
import SinglePlayerPage from '@/components/lobby/SinglePlayerPage'
import InteractiveSetupPage from '@/components/lobby/InteractiveSetupPage'
import MultiplayerPage from '@/components/lobby/MultiplayerPage'
import HomePage from '@/components/lobby/HomePage'
import {
  GAME_FILTERS,
  GAME_TILES,
  chosenGame,
  classicOptions,
  defaultChoices,
  firstBlockedStep,
  hasOptionsStep,
  loadChoices,
  modesFor,
  stepsFor,
  practiceIssue,
  presetGrades,
  presetsForGrade,
  saveChoices,
  toRoomSettings,
  tilesFor,
  whoIssue,
  withFilter,
  withGame,
  type SetupChoices,
} from '@/components/setup/setupModel'

const profile = (grade: Grade): ChildProfile => ({
  id: 'p1', nickname: 'Matei', avatar: '🦊', grade, language: 'ro', createdAt: 1, updatedAt: 1, recoveryCode: 'AAAA-BBBB',
})

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>
}

/** The room a solo / duel start put in the store (it is local: no RTDB room is created) */
const startedRoom = async () => {
  await waitFor(() => expect(useRoomStore.getState().room).not.toBeNull())
  return useRoomStore.getState().room!
}

const renderPage = (ui: ReactElement, path = '/setup') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/setup" element={ui} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )

const heading = () => screen.getByRole('heading', { level: 2 }).textContent
const next = () => fireEvent.click(screen.getByTestId('setup-next'))
const back = () => fireEvent.click(screen.getByRole('button', { name: /Înapoi/ }))
const nextBtn = () => screen.getByTestId('setup-next') as HTMLButtonElement
const preset = (name: RegExp) => screen.getByRole('button', { name })
const pickPreset = (name: RegExp) => {
  const b = preset(name)
  if (b.getAttribute('aria-pressed') !== 'true') fireEvent.click(b)
}

beforeAll(async () => {
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  useProfileStore.setState({ profiles: [], activeProfile: null, loaded: true })
  useRoomStore.setState({ room: null, currentPlayer: null })
})
afterEach(() => cleanup())

/* ------------------------------------------------------------------ */
/*  Pure model                                                        */
/* ------------------------------------------------------------------ */

const id1 = { animal: 0, adjective: 0 }
const id2 = { animal: 1, adjective: 1 }
const base = (over: Partial<SetupChoices> = {}): SetupChoices => ({ ...defaultChoices(id1, id2), ...over })

describe('setup model', () => {
  it('offers the sprint only for online rooms; the games zone is one list of tiles on every screen', () => {
    expect(modesFor('room')).toEqual(['race', 'sprint'])
    expect(modesFor('single')).toEqual(['race'])
    expect(modesFor('duel')).toEqual(['race'])
    expect(GAME_TILES).toEqual(['race', 'memory', 'mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch', 'little'])
  })

  it('filters: "Toate" shows every tile, the others the right subsets, and every tile is in at least one filter', () => {
    expect(GAME_FILTERS).toEqual(['all', 'math', 'subjects', 'memory', 'little'])
    expect(tilesFor('all')).toEqual([...GAME_TILES])
    expect(tilesFor('little')).toEqual(['little'])
    expect(tilesFor('math')).toEqual(['race', 'mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch'])
    expect(tilesFor('subjects')).toEqual(['race'])
    expect(tilesFor('memory')).toEqual(['memory', 'shapeMatch'])
    for (const g of GAME_TILES) expect(GAME_FILTERS.filter((f) => f !== 'all' && tilesFor(f).includes(g)).length, g).toBeGreaterThan(0)
  })

  it('a filter that hides the chosen game un-chooses it (and blocks step 1); one that shows it keeps it', () => {
    const calc = withGame('single', base(), 'mathRace')
    expect(withFilter(calc, 'math')).toBe(calc)
    expect(withFilter(calc, 'all')).toBe(calc)
    const cleared = withFilter(calc, 'memory')
    expect(chosenGame(cleared)).toBeNull()
    expect(firstBlockedStep('single', cleared)).toBe('mode')
    expect(chosenGame(withGame('single', cleared, 'shapeMatch'))).toBe('shapeMatch')
    expect(firstBlockedStep('single', withGame('single', cleared, 'shapeMatch'))).toBeNull()
  })

  it('memory has the same four steps (the second is "Ce imagini?") and never blocks on it', () => {
    expect(stepsFor('single', base())).toEqual(['mode', 'practice', 'who', 'ready'])
    expect(stepsFor('room', base({ mode: 'sprint' }))).toEqual(['mode', 'practice', 'who', 'ready'])
    expect(stepsFor('single', base({ mode: 'memory' }))).toEqual(['mode', 'practice', 'who', 'ready'])
    expect(practiceIssue(base({ mode: 'memory' }))).toBeNull()
    expect(firstBlockedStep('single', base({ mode: 'memory' }))).toBeNull()
  })

  it('tapping a game tile picks it: classic games start as a race and drop skills, the subject exercises / Memorie leave them', () => {
    const c0 = base({ skillIds: ['mat.add.nocarry.20'], mode: 'sprint' })
    expect(chosenGame(c0)).toBe('race') /* Cursă and Sprint are both the subject exercises */
    const calc = withGame('room', c0, 'mathRace')
    expect(calc).toMatchObject({ mode: 'race', classic: true, classicType: 'mathRace', skillIds: [] })
    expect(chosenGame(calc)).toBe('mathRace')
    expect(withGame('room', calc, 'shapeMatch')).toMatchObject({ classic: true, classicType: 'shapeMatch' })
    expect(chosenGame(withGame('room', calc, 'memory'))).toBe('memory')
    expect(withGame('room', calc, 'memory').classic).toBe(false)
    const back = withGame('room', calc, 'race')
    expect(back).toMatchObject({ mode: 'race', classic: false })
    expect(chosenGame(back)).toBe('race')
    expect(chosenGame(base())).toBe('race')
  })

  it('a classic game has a "Setări joc" step only when it has something to ask; rooms always have Cursă / Sprint', () => {
    const g = (game: Parameters<typeof withGame>[2]) => withGame('single', base(), game)
    expect(classicOptions('single', g('mathRace'))).toEqual({ pace: false, operations: true, shapeMode: false })
    expect(classicOptions('single', g('equations'))).toEqual({ pace: false, operations: true, shapeMode: false })
    expect(classicOptions('single', g('shapeMatch'))).toEqual({ pace: false, operations: false, shapeMode: true })
    expect(hasOptionsStep('single', g('countingGame'))).toBe(false)
    expect(hasOptionsStep('duel', g('numberSequence'))).toBe(false)
    expect(stepsFor('single', g('countingGame'))).toEqual(['mode', 'who', 'ready'])
    expect(stepsFor('single', g('mathRace'))).toEqual(['mode', 'practice', 'who', 'ready'])
    expect(classicOptions('room', withGame('room', base(), 'countingGame'))).toEqual({ pace: true, operations: false, shapeMode: false })
    expect(stepsFor('room', withGame('room', base(), 'numberSequence'))).toEqual(['mode', 'practice', 'who', 'ready'])
    /* Cursă / Sprint / Memorie are no classic games */
    expect(hasOptionsStep('room', base())).toBe(false)
    expect(classicOptions('room', base({ mode: 'memory', classic: true }))).toEqual({ pace: false, operations: false, shapeMode: false })
  })

  it('operationCount is stored only for 2 and 3 on the math games (1 = absent = the game as it was)', () => {
    const calc = (over: Partial<SetupChoices>) => base({ classic: true, ...over })
    expect(toRoomSettings('single', calc({ operationCount: 1 }))).not.toHaveProperty('operationCount')
    expect(toRoomSettings('single', calc({ operationCount: 2 }))).toMatchObject({ gameType: 'mathRace', operationCount: 2 })
    expect(toRoomSettings('single', calc({ operationCount: 3, classicType: 'equations', operations: ['+', '-', '×'] }))).toMatchObject({
      gameType: 'equations', operationCount: 3, operations: ['+', '-', '×'],
    })
    /* not for games without operations, skills or memory */
    expect(toRoomSettings('single', calc({ operationCount: 3, classicType: 'shapeMatch' }))).not.toHaveProperty('operationCount')
    expect(toRoomSettings('single', calc({ operationCount: 3, classicType: 'countingGame' }))).not.toHaveProperty('operationCount')
    expect(toRoomSettings('single', base({ operationCount: 3, skillIds: ['mat.add.nocarry.20'] }))).not.toHaveProperty('operationCount')
    expect(toRoomSettings('single', calc({ operationCount: 3, mode: 'memory' }))).not.toHaveProperty('operationCount')
    expect(toRoomSettings('single', calc({ operationCount: 7 as never }))).not.toHaveProperty('operationCount')
    /* remembered choices keep a valid count only */
    saveChoices('single', calc({ operationCount: 2 }))
    expect(loadChoices('single', base()).operationCount).toBe(2)
    localStorage.setItem('ludiko.setup.v1.single', JSON.stringify({ operationCount: 9 }))
    expect(loadChoices('single', base()).operationCount).toBe(1)
  })

  it('presets are filtered to the grade +-1, closest first, and fall back to all', () => {
    const ids = (g: Grade | null) => presetsForGrade(g).map((p) => p.id)
    expect(ids(null)).toHaveLength(PLAY_PRESETS.length)
    const g4 = ids(4)
    expect(g4).toContain('mulTable') /* grade 3 */
    expect(g4).toContain('mulBig') /* grade 4 */
    expect(g4).not.toContain('addTo20') /* grade 1 */
    expect(g4).not.toContain('syllables')
    expect(ids(1)).toContain('addTo20')
    expect(ids(1)).not.toContain('mulBig')
    /* a preset covering the grade comes before one that is only next to it */
    const g2 = ids(2)
    expect(g2.indexOf('addTo100')).toBeLessThan(g2.indexOf('addTo1000'))
    /* nothing for this grade: all presets, so there is always something to tap */
    expect(ids(8)).toHaveLength(PLAY_PRESETS.length)
    for (const p of presetsForGrade(3)) {
      const g = presetGrades(p)!
      expect(g.min).toBeLessThanOrEqual(4)
      expect(g.max).toBeGreaterThanOrEqual(2)
    }
  })

  it('needs skills or the classic game, and an operation for classic math', () => {
    expect(practiceIssue(base())).toBe('none')
    expect(practiceIssue(base({ skillIds: ['mat.add.nocarry.20'] }))).toBeNull()
    expect(practiceIssue(base({ classic: true }))).toBeNull()
    expect(practiceIssue(base({ classic: true, operations: [] }))).toBe('operations')
    expect(practiceIssue(base({ classic: true, classicType: 'countingGame', operations: [] }))).toBeNull()
    expect(practiceIssue(base({ classic: true, mode: 'memory', operations: [] }))).toBeNull()
    /* text comprehension cannot be raced */
    expect(practiceIssue(base({ skillIds: ['rom.text.literal.1'] }))).toBe('unplayable')
  })

  it('a duel needs two different animals', () => {
    expect(whoIssue('duel', { identity: id1, identity2: id1 })).toBe('sameAvatar')
    expect(whoIssue('duel', { identity: id1, identity2: id2 })).toBeNull()
    expect(whoIssue('single', { identity: id1, identity2: id1 })).toBeNull()
    expect(firstBlockedStep('duel', base({ classic: true, identity2: id1 }))).toBe('who')
    expect(firstBlockedStep('duel', base())).toBe('practice')
    expect(firstBlockedStep('single', base({ classic: true }))).toBeNull()
  })

  it('builds the same room settings the old forms did', () => {
    expect(toRoomSettings('single', base({ classic: true }))).toEqual({
      gameType: 'mathRace', gameMode: 'raceToFinish', difficulty: 'easy', operations: ['+', '-'], rounds: 10, timePerRound: 15,
    })
    expect(toRoomSettings('room', base({ classic: true, mode: 'sprint', classicType: 'equations', operations: ['×'] }))).toMatchObject({
      gameType: 'equations', gameMode: 'timedSprint', operations: ['×'],
    })
    expect(toRoomSettings('single', base({ classic: true, classicType: 'shapeMatch', shapeMode: 'word' }))).toMatchObject({
      gameType: 'shapeMatch', shapeMode: 'word', operations: ['+'],
    })
    expect(toRoomSettings('single', base({ classic: true, classicType: 'countingGame' }))).not.toHaveProperty('shapeMode')
    const skills = toRoomSettings('single', base({ skillIds: ['rom.syll.count.0', 'rom.syll.split.1'], classicType: 'equations' }))
    expect(skills).toMatchObject({ gameType: 'mathRace', skillIds: ['rom.syll.count.0', 'rom.syll.split.1'], subject: 'rom', operations: ['+'] })
    /* memory = pictures: skills never reach the room settings */
    const mem = toRoomSettings('single', base({ skillIds: ['mat.add.nocarry.20'], mode: 'memory' }))
    expect(mem.gameType).toBe('memoryGame')
    expect(mem).not.toHaveProperty('skillIds')
    expect(mem).not.toHaveProperty('subject')
    for (const ctx of ['room', 'duel'] as const) {
      const m = toRoomSettings(ctx, base({ skillIds: ['mat.add.nocarry.20'], mode: 'memory' }))
      expect(m.gameType).toBe('memoryGame')
      expect(m).not.toHaveProperty('skillIds')
    }
    expect(toRoomSettings('single', base({ classic: true })).skillIds).toBeUndefined()
  })

  it('clamps rounds and time like the old inputs (memory pairs differ for rooms)', () => {
    expect(toRoomSettings('single', base({ classic: true, rounds: 0, timePerRound: 999 }))).toMatchObject({ rounds: 5, timePerRound: 60 })
    expect(toRoomSettings('single', base({ classic: true, mode: 'memory', rounds: 1, timePerRound: 999 }))).toMatchObject({ rounds: 3, timePerRound: 300 })
    expect(toRoomSettings('room', base({ classic: true, mode: 'memory', rounds: 1 })).rounds).toBe(2)
    expect(toRoomSettings('room', base({ classic: true, mode: 'sprint', timePerRound: 200 })).timePerRound).toBe(200)
  })

  it('remembers choices, checks them on load, and survives broken storage', () => {
    const mine = base({ mode: 'memory', rounds: 8 })
    saveChoices('single', mine)
    expect(loadChoices('single', base())).toMatchObject({ mode: 'memory', skillIds: [], rounds: 8 })
    /* skills remembered from before memory became pictures-only are dropped */
    localStorage.setItem('ludiko.setup.v1.single', JSON.stringify({ mode: 'memory', skillIds: ['mat.add.nocarry.20'] }))
    expect(loadChoices('single', base()).skillIds).toEqual([])
    /* per screen */
    expect(loadChoices('room', base()).mode).toBe('race')
    /* sprint is not allowed for single player; unknown skills and wild numbers are dropped */
    localStorage.setItem('ludiko.setup.v1.single', JSON.stringify({ mode: 'sprint', skillIds: ['nope.x', 'mat.add.nocarry.20'], rounds: 9999, identity: { animal: 99, adjective: 0 } }))
    const l = loadChoices('single', base())
    expect(l.mode).toBe('race')
    expect(l.skillIds).toEqual(['mat.add.nocarry.20'])
    expect(l.rounds).toBe(30)
    expect(l.identity).toEqual(id1)
    localStorage.setItem('ludiko.setup.v1.single', '{not json')
    expect(loadChoices('single', base())).toEqual(base())
    /* storage that throws */
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => saveChoices('single', mine)).not.toThrow()
    spy.mockRestore()
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(loadChoices('single', base())).toEqual(base())
    get.mockRestore()
  })
})

/* ------------------------------------------------------------------ */
/*  Wizard UI                                                         */
/* ------------------------------------------------------------------ */

describe('setup wizard navigation', () => {
  it('goes through the four steps with progress dots, and Back returns', () => {
    renderPage(<SinglePlayerPage />)
    expect(heading()).toBe('Ce jucăm?')
    expect(screen.getAllByTestId('step-dot')).toHaveLength(4)
    expect(screen.getByText('Pasul 1 din 4')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Înapoi/ })).toBeNull() /* nothing to go back to on the first step */

    next()
    expect(heading()).toBe('Ce exersăm?')
    expect(screen.getByText('Pasul 2 din 4')).toBeInTheDocument()
    pickPreset(/Adunare până la 20/)
    next()
    expect(heading()).toBe('Cine ești?')
    next()
    expect(heading()).toBe('Gata?')
    expect(screen.getByText('Pasul 4 din 4')).toBeInTheDocument()
    expect(screen.getAllByTestId('step-dot').map((d) => d.getAttribute('data-state'))).toEqual(['done', 'done', 'done', 'current'])
    expect(screen.queryByTestId('setup-next')).toBeNull()
    expect(screen.getByTestId('setup-start')).toBeEnabled()

    back()
    expect(heading()).toBe('Cine ești?')
    back(); back()
    expect(heading()).toBe('Ce jucăm?')
  })

  it('Sprint is never a tile of the first step; rooms ask Cursă / Sprint on "Ce exersăm?" (solo and duel have no Sprint)', () => {
    const single = renderPage(<SinglePlayerPage />)
    expect(screen.getByTestId('game-race')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('game-memory')).toBeInTheDocument()
    expect(screen.queryByTestId('game-sprint')).toBeNull()
    next()
    expect(heading()).toBe('Ce exersăm?')
    expect(screen.queryByTestId('pace-sprint')).toBeNull()
    expect(screen.queryByTestId('pace-race')).toBeNull()
    single.unmount()
    renderPage(<CreateRoom />)
    expect(screen.queryByTestId('game-sprint')).toBeNull()
    expect(screen.queryByRole('button', { name: /Sprint/ })).toBeNull()
    next()
    expect(heading()).toBe('Ce exersăm?')
    expect(screen.getByTestId('pace-race')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('pace-sprint')).toHaveAttribute('aria-pressed', 'false')
  })

  it('rooms: Sprint chosen at the top of "Ce exersăm?" keeps the preset choice and makes a timed sprint', async () => {
    renderPage(<CreateRoom />)
    next()
    fireEvent.click(screen.getByTestId('pace-sprint'))
    expect(screen.getByTestId('pace-sprint')).toHaveAttribute('aria-pressed', 'true')
    expect(nextBtn()).toBeDisabled() /* still has to pick what to practise */
    pickPreset(/Silabe/)
    expect(nextBtn()).toBeEnabled()
    next(); next()
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText('Exerciții din materii')).toBeInTheDocument()
    expect(within(summary).getByText('Sprint')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Creează/ }))
    await waitFor(() => expect(rm.createRoomInDB).toHaveBeenCalled())
    const settings = rm.buildRoom.mock.calls[0][1]
    expect(settings).toMatchObject({ gameMode: 'timedSprint', timePerRound: 60 })
    expect(settings.skillIds?.length).toBeGreaterThan(0)
  })

  it('the Ready step summarises the choices and each row jumps back to its step', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-race'))
    next()
    pickPreset(/Silabe/)
    next(); next()
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText('Exerciții din materii')).toBeInTheDocument()
    expect(within(summary).getByText('Silabe')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Schimbă: Exersăm/ }))
    expect(heading()).toBe('Ce exersăm?')
  })

  it('memory goes mode -> "Ce imagini?" -> who -> ready: pictures only, no skills, no skill picker', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-memory'))
    next()
    expect(heading()).toBe('Ce imagini?')
    expect(screen.getAllByTestId('step-dot')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: /Alege singur/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Jocul clasic/ })).toBeNull()
    expect(screen.getByTestId('memory-set-mixed')).toHaveAttribute('aria-pressed', 'true')
    expect(nextBtn()).toBeEnabled()
    next()
    expect(heading()).toBe('Cine ești?')
    next()
    expect(heading()).toBe('Gata?')
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText(/Memorie/)).toBeInTheDocument()
    expect(within(summary).getByText('Amestecat')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Schimbă: Exersăm/ })).toBeNull()
    expect(screen.getByTestId('setup-start')).toBeEnabled()
    /* advanced: pairs + total time only (no difficulty) */
    fireEvent.click(screen.getByRole('button', { name: /Setări avansate/ }))
    expect(screen.getByText('Perechi')).toBeInTheDocument()
    expect(screen.queryByText('Dificultate')).toBeNull()
    back(); back(); back()
    expect(heading()).toBe('Ce jucăm?')
  })

  it('memory single player starts a picture room (no skillIds), classic and mixed by default', async () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-memory'))
    next(); next(); next()
    fireEvent.click(screen.getByTestId('setup-start'))
    const settings = (await startedRoom()).settings as unknown as Record<string, unknown>
    expect(settings.gameType).toBe('memoryGame')
    expect(settings).not.toHaveProperty('skillIds')
    expect(settings).toMatchObject({ memoryTheme: 'mixed', memoryVariant: 'classic', memoryNames: false })
  })

  it('memory: the variant row is on the mode step and the pictures are picked on "Ce imagini?"', async () => {
    renderPage(<SinglePlayerPage />)
    expect(screen.queryByTestId('memory-variants')).toBeNull()
    fireEvent.click(screen.getByTestId('game-memory'))
    for (const v of ['classic', 'timer', 'moves', 'missing']) expect(screen.getByTestId(`memory-variant-${v}`)).toBeInTheDocument()
    expect(screen.getByTestId('memory-variant-classic')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByTestId('memory-variant-moves'))
    expect(screen.getByTestId('how-to-play')).toHaveAttribute('data-topic', 'memoryMoves')
    next()
    fireEvent.click(screen.getByTestId('memory-set-shadows'))
    fireEvent.click(screen.getByTestId('memory-names-toggle'))
    expect(screen.getByTestId('memory-names-toggle')).toHaveAttribute('aria-checked', 'true')
    next(); next()
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText('Mutări')).toBeInTheDocument()
    expect(within(summary).getByText('Umbre')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('setup-start'))
    const settings = (await startedRoom()).settings
    expect(settings).toMatchObject({ gameType: 'memoryGame', memoryTheme: 'shadows', memoryVariant: 'moves', memoryNames: true })
    expect(settings.timePerRound).toBe(300)
  })

  it('"Ce lipsește?" is played with themes only: partner sets are off and a chosen one falls back to Amestecat', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-memory'))
    next()
    fireEvent.click(screen.getByTestId('memory-set-animalfood'))
    back()
    fireEvent.click(screen.getByTestId('memory-variant-missing'))
    next()
    expect(screen.getByTestId('memory-set-animalfood')).toBeDisabled()
    expect(screen.getByTestId('memory-set-shadows')).toBeDisabled()
    expect(screen.getByTestId('memory-set-mixed')).toHaveAttribute('aria-pressed', 'true')
  })

  it('advanced settings are collapsed until asked for', () => {
    renderPage(<CreateRoom />)
    next(); fireEvent.click(screen.getByTestId('pace-sprint')); pickPreset(/Silabe/); next(); next()
    expect(screen.queryByText('Dificultate')).toBeNull()
    const adv = screen.getByRole('button', { name: /Setări avansate/ })
    expect(adv).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(adv)
    expect(screen.getByText('Dificultate')).toBeInTheDocument()
    expect(screen.getByText('Runde')).toBeInTheDocument()
    expect(screen.getByText('Timp total (sec)')).toBeInTheDocument() /* sprint: total time */
  })
})

describe('setup wizard: what to practise', () => {
  it('cannot go on without a choice; a preset unlocks it, and there is no "Jocul clasic" card any more', () => {
    renderPage(<SinglePlayerPage />)
    next()
    expect(nextBtn()).toBeDisabled()
    expect(screen.getByText(/Alege ce exersăm/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Jocul clasic/ })).toBeNull()
    fireEvent.click(preset(/Silabe/))
    expect(nextBtn()).toBeEnabled()
    fireEvent.click(preset(/Silabe/)) /* tap again: off */
    expect(nextBtn()).toBeDisabled()
  })

  it('shows every preset without a profile (a short list first), the grade\'s with one', () => {
    const none = renderPage(<SinglePlayerPage />)
    next()
    const group = () => within(screen.getByRole('group', { name: 'Alegeri rapide' })).getAllByRole('button')
    expect(group().length).toBeLessThan(PLAY_PRESETS.length)
    fireEvent.click(screen.getByRole('button', { name: 'Arată toate' }))
    expect(group()).toHaveLength(PLAY_PRESETS.length)
    none.unmount()

    useProfileStore.setState({ profiles: [profile(4)], activeProfile: profile(4), loaded: true })
    renderPage(<SinglePlayerPage />)
    next()
    expect(screen.getByText('Potrivite pentru: Clasa a IV-a')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tabla înmulțirii/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Înmulțiri cu 1 și 2 cifre/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Adunare până la 20/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Silabe/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Arată toate' }))
    expect(screen.getByRole('button', { name: /Adunare până la 20/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Doar pentru clasa mea' }))
    expect(screen.queryByRole('button', { name: /Adunare până la 20/ })).toBeNull()
  })

  it('a first-grader sees the first-grade presets', () => {
    useProfileStore.setState({ profiles: [profile(1)], activeProfile: profile(1), loaded: true })
    renderPage(<SinglePlayerPage />)
    next()
    expect(screen.getByRole('button', { name: /Adunare până la 20/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ceasul/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Tabla înmulțirii/ })).toBeNull()
  })

  it('"Alege singur" opens the skill picker (no presets inside); chosen skills unlock Next', () => {
    renderPage(<SinglePlayerPage />)
    next()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Matematică' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pregătitoare' }))
    fireEvent.click(screen.getByRole('button', { name: /Adunarea în limitele 0–10/ }))
    expect(screen.getByText('Alese: 1/5')).toBeInTheDocument()
    expect(nextBtn()).toBeEnabled()
  })

  it('"Alege singur" resets a chosen tile and hides the tiles; closing it brings them back, empty', () => {
    renderPage(<SinglePlayerPage />)
    next()
    fireEvent.click(preset(/Silabe/))
    expect(nextBtn()).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    expect(screen.queryByRole('group', { name: 'Alegeri rapide' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Jocul clasic/ })).toBeNull()
    expect(nextBtn()).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    expect(screen.getByRole('group', { name: 'Alegeri rapide' })).toBeInTheDocument()
    expect(nextBtn()).toBeDisabled()
  })

  it('going Back to "Ce exersăm?" starts it over (no skills kept from before)', () => {
    renderPage(<SinglePlayerPage />)
    next()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Matematică' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pregătitoare' }))
    fireEvent.click(screen.getByRole('button', { name: /Adunarea în limitele 0–10/ }))
    next()
    back()
    expect(screen.queryByText(/Alese:/)).toBeNull()
    expect(screen.getByRole('group', { name: 'Alegeri rapide' })).toBeInTheDocument()
    expect(nextBtn()).toBeDisabled()
  })

  it('Back from "Ce exersăm?" and Next again also starts it over', () => {
    renderPage(<SinglePlayerPage />)
    next()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Matematică' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pregătitoare' }))
    fireEvent.click(screen.getByRole('button', { name: /Adunarea în limitele 0–10/ }))
    back()
    next()
    expect(screen.queryByText(/Alese:/)).toBeNull()
    expect(nextBtn()).toBeDisabled()
  })

  it('Calcule needs an operation on its settings step (Înainte stays off without one)', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-mathRace'))
    next()
    expect(heading()).toBe('Setări joc')
    const ops = screen.getByRole('group', { name: 'Operații' })
    expect(nextBtn()).toBeEnabled()
    for (const op of ['+', '−']) fireEvent.click(within(ops).getByRole('button', { name: op }))
    expect(nextBtn()).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Alege cel puțin o operație')
    fireEvent.click(within(ops).getByRole('button', { name: '×' }))
    expect(nextBtn()).toBeEnabled()
  })

  it('skills that do not work in the chosen mode block Next with a reason', () => {
    // a reading skill picked by hand is not playable in the race
    renderPage(<SinglePlayerPage />)
    next()
    fireEvent.click(screen.getByRole('button', { name: /Alege singur/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Limba română' }))
    fireEvent.click(screen.getByRole('button', { name: 'I' }))
    const reading = screen.getByRole('button', { name: /Înțelegem un text scurt/ })
    if (!(reading as HTMLButtonElement).disabled) fireEvent.click(reading)
    else return // already blocked in the list itself: nothing to choose, nothing to warn about
    expect(nextBtn()).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent(/Nu merg în acest joc/)
  })
})

describe('setup wizard: no remembering', () => {
  it('every visit starts fresh (also after Back or a reload) and old remembered choices are cleared', () => {
    localStorage.setItem('ludiko.setup.v1.room', JSON.stringify({ mode: 'sprint', skillIds: ['mat.add.10'] }))
    const first = renderPage(<CreateRoom />)
    expect(localStorage.getItem('ludiko.setup.v1.room')).toBeNull()
    next(); fireEvent.click(screen.getByTestId('pace-sprint')); pickPreset(/Silabe/)
    first.unmount()

    renderPage(<CreateRoom />)
    next()
    expect(screen.getByTestId('pace-sprint')).toHaveAttribute('aria-pressed', 'false')
    expect(preset(/Silabe/)).toHaveAttribute('aria-pressed', 'false')
    expect(nextBtn()).toBeDisabled()
  })

  it('works when storage is blocked', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    renderPage(<SinglePlayerPage />)
    next(); pickPreset(/Silabe/); next()
    expect(heading()).toBe('Cine ești?')
    get.mockRestore(); set.mockRestore()
  })
})

describe('setup wizard: starting', () => {
  it('single player: creates a playing room with the chosen skills and goes to the game', async () => {
    renderPage(<SinglePlayerPage />)
    next(); pickPreset(/Silabe/); next()
    const shown = screen.getByTestId('animal-name').textContent
    next()
    fireEvent.click(screen.getByTestId('setup-start'))
    const started = await startedRoom()
    expect(started.players[0].name).toBe(shown)
    expect(started.settings).toMatchObject({ gameType: 'mathRace', gameMode: 'raceToFinish', skillIds: ['rom.syll.count.0', 'rom.syll.split.1'], subject: 'rom' })
    expect(started).toMatchObject({ status: 'playing', local: true })
    expect(rm.createRoomInDB).not.toHaveBeenCalled() // solo never touches Firebase
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/game'))
  })

  it('room: Calcule as a sprint keeps its operations; the room opens in the lobby', async () => {
    renderPage(<CreateRoom />)
    fireEvent.click(screen.getByTestId('game-mathRace'))
    next()
    fireEvent.click(screen.getByTestId('pace-sprint'))
    fireEvent.click(within(screen.getByRole('group', { name: 'Operații' })).getByRole('button', { name: '×' }))
    next(); next()
    fireEvent.click(screen.getByRole('button', { name: /Creează/ }))
    await waitFor(() => expect(rm.createRoomInDB).toHaveBeenCalled())
    expect(rm.buildRoom.mock.calls[0][1]).toMatchObject({
      gameType: 'mathRace', gameMode: 'timedSprint', operations: ['+', '-', '×'], timePerRound: 60,
    })
    expect((rm.createRoomInDB.mock.calls[0] as unknown[])[0]).toMatchObject({ status: 'waiting' })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/lobby'))
  })

  it('advanced settings reach the room (difficulty, rounds)', async () => {
    renderPage(<SinglePlayerPage />)
    next(); pickPreset(/Silabe/); next(); next()
    fireEvent.click(screen.getByRole('button', { name: /Setări avansate/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Greu' }))
    fireEvent.change(screen.getByLabelText('Runde'), { target: { value: '12' } })
    fireEvent.click(screen.getByTestId('setup-start'))
    expect((await startedRoom()).settings).toMatchObject({ difficulty: 'hard', rounds: 12 })
  })

  it('shape mode is a choice of "Setări joc" for Forme (no longer in the advanced settings)', async () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(screen.getByTestId('game-shapeMatch'))
    next()
    expect(heading()).toBe('Setări joc')
    fireEvent.click(screen.getByRole('button', { name: 'Găsește cuvântul' }))
    next(); next()
    fireEvent.click(screen.getByRole('button', { name: /Setări avansate/ }))
    expect(screen.queryByRole('button', { name: 'Găsește cuvântul' })).toBeNull()
    fireEvent.click(screen.getByTestId('setup-start'))
    expect((await startedRoom()).settings).toMatchObject({ gameType: 'shapeMatch', shapeMode: 'word', gameMode: 'raceToFinish' })
  })
})

describe('setup wizard: duel (two on one phone)', () => {
  const toWho = () => {
    next(); pickPreset(/Adunare până la 20/); next()
  }

  it('asks for both players on one step, with different animals', () => {
    renderPage(<InteractiveSetupPage />)
    toWho()
    expect(heading()).toBe('Cine joacă?')
    expect(screen.getByRole('group', { name: 'Jucătorul 1' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Jucătorul 2' })).toBeInTheDocument()
    const names = screen.getAllByTestId('animal-name').map((n) => n.textContent)
    expect(names).toHaveLength(2)
    expect(names[0]).not.toBe(names[1])
  })

  it('the same animal for both is refused (Next stays off), also from remembered choices', () => {
    localStorage.setItem('ludiko.setup.v1.duel', JSON.stringify({ identity: { animal: 0, adjective: 0 }, identity2: { animal: 0, adjective: 1 } }))
    for (let i = 0; i < 5; i++) {
      const r = renderPage(<InteractiveSetupPage />)
      toWho()
      const avatars = Array.from(document.querySelectorAll('button[aria-expanded][aria-label*="vatar"]')).map((b) => b.textContent?.replace(/[▴▾]/g, '').trim())
      expect(new Set(avatars).size).toBe(2)
      r.unmount()
    }
  })

  it('starts a two-player room that is already playing', async () => {
    renderPage(<InteractiveSetupPage />)
    toWho(); next()
    fireEvent.click(screen.getByTestId('setup-start'))
    const room = await startedRoom()
    expect(room.settings).toMatchObject({ gameMode: 'raceToFinish', skillIds: ['mat.add.nocarry.20', 'mat.add.carry.20'] })
    expect(room.status).toBe('playing')
    expect(room.local).toBe(true)
    expect(rm.createRoomInDB).not.toHaveBeenCalled() // two on one phone never touches Firebase
    expect(room.players).toHaveLength(2)
    expect(room.players[0].avatar).not.toBe(room.players[1].avatar)
    expect(ANIMALS.map((a) => a.emoji)).toEqual(expect.arrayContaining(room.players.map((p) => p.avatar)))
    expect(room.players[0].name).not.toBe(room.players[1].name)
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/game/interactive'))
  })

  it('the duel has no sprint mode', () => {
    renderPage(<InteractiveSetupPage />)
    expect(screen.queryByRole('button', { name: /Sprint/ })).toBeNull()
  })
})

/* ------------------------------------------------------------------ */
/*  Classic games as games of their own (step 1) + "Setări joc"       */
/* ------------------------------------------------------------------ */

describe('setup wizard: the classic games are tiles of "Ce jucăm?"', () => {
  const tile = (g: string) => screen.getByTestId(`game-${g}`)
  const pressed = (g: string) => tile(g).getAttribute('aria-pressed') === 'true'

  const grid = () => within(screen.getByTestId('game-grid'))
  const gridIds = () => grid().getAllByRole('button').map((b) => b.getAttribute('data-testid'))
  const chip = (f: string) => screen.getByTestId(`game-filter-${f}`)
  /* "Cei mici" (3–6 ani) is a tile of single player only */
  const ROOM = ['game-race', 'game-memory', 'game-mathRace', 'game-equations', 'game-countingGame', 'game-numberSequence', 'game-shapeMatch']
  const ALL = [...ROOM, 'game-little']

  it('step 1 is one games zone: a single grid of equal tiles, no groups, subject exercises first', () => {
    renderPage(<SinglePlayerPage />)
    expect(screen.queryByTestId('group-subjects')).toBeNull()
    expect(screen.queryByTestId('group-games')).toBeNull()
    expect(screen.getAllByTestId('game-grid')).toHaveLength(1)
    expect(gridIds()).toEqual(ALL)
    const names = grid().getAllByRole('button').map((b) => b.textContent ?? '')
    ;['Exerciții din materii', 'Memorie', 'Calcule', 'Ecuații', 'Numărăm', 'Șirul numerelor', 'Forme', 'Cei mici'].forEach((n, i) => expect(names[i]).toContain(n))
    expect(names[0]).toContain('Alegi materia și lecția')
    expect(pressed('race')).toBe(true) /* the subject exercises stay the default */
  })

  it('the filter chips: Toate, Matematică, Toate materiile, Memorie și atenție (Toate is on at first)', () => {
    renderPage(<SinglePlayerPage />)
    const chips = within(screen.getByRole('group', { name: 'Arată jocurile' })).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['🎮Toate', '🧮Matematică', '📚Toate materiile', '🧠Memorie și atenție', '🧸Cei mici (3–6 ani)'])
    expect(chip('all')).toHaveAttribute('aria-pressed', 'true')
    expect(chip('math')).toHaveAttribute('aria-pressed', 'false')
  })

  it('each filter shows its tiles and "Toate" shows them all again', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(chip('math'))
    expect(chip('math')).toHaveAttribute('aria-pressed', 'true')
    expect(gridIds()).toEqual(['game-race', 'game-mathRace', 'game-equations', 'game-countingGame', 'game-numberSequence', 'game-shapeMatch'])
    fireEvent.click(chip('subjects'))
    expect(gridIds()).toEqual(['game-race'])
    fireEvent.click(chip('memory'))
    expect(gridIds()).toEqual(['game-memory', 'game-shapeMatch'])
    fireEvent.click(chip('little'))
    expect(gridIds()).toEqual(['game-little'])
    fireEvent.click(chip('all'))
    expect(gridIds()).toEqual(ALL)
  })

  it('a filter that hides the chosen game clears the choice: no tile pressed, Înainte off; one that keeps it leaves it', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('equations'))
    fireEvent.click(chip('math'))
    expect(pressed('equations')).toBe(true)
    expect(nextBtn()).toBeEnabled()
    fireEvent.click(chip('memory'))
    expect(screen.queryByTestId('game-equations')).toBeNull()
    expect(screen.getAllByRole('button', { pressed: true }).filter((b) => b.getAttribute('data-testid')?.startsWith('game-') && !b.getAttribute('data-testid')!.startsWith('game-filter'))).toHaveLength(0)
    expect(screen.queryByTestId('how-to-play')).toBeNull()
    expect(screen.getByTestId('game-choose-one')).toBeInTheDocument()
    expect(nextBtn()).toBeDisabled()
    fireEvent.click(tile('shapeMatch'))
    expect(pressed('shapeMatch')).toBe(true)
    expect(nextBtn()).toBeEnabled()
    fireEvent.click(chip('subjects')) /* Forme is not a "Toate materiile" game: cleared again */
    expect(nextBtn()).toBeDisabled()
    fireEvent.click(tile('race'))
    expect(nextBtn()).toBeEnabled()
  })

  it('the filter belongs to the visit: kept on Back, back to "Toate" on a new visit', () => {
    const first = renderPage(<SinglePlayerPage />)
    fireEvent.click(chip('math'))
    fireEvent.click(tile('mathRace'))
    next(); next(); next()
    expect(heading()).toBe('Gata?')
    fireEvent.click(screen.getByRole('button', { name: /Schimbă: Jocul/ }))
    expect(chip('math')).toHaveAttribute('aria-pressed', 'true')
    expect(gridIds()).not.toContain('game-memory')
    first.unmount()
    renderPage(<SinglePlayerPage />)
    expect(chip('all')).toHaveAttribute('aria-pressed', 'true')
    expect(gridIds()).toEqual(ALL)
  })

  it('rooms have the same single grid as a solo game, without "Cei mici" (solo only); the duel too', () => {
    const room = renderPage(<CreateRoom />)
    expect(gridIds()).toEqual(ROOM)
    expect(screen.queryByTestId('game-filter-little')).toBeNull()
    room.unmount()
    renderPage(<InteractiveSetupPage />)
    expect(gridIds()).toEqual(ROOM)
  })

  it('"Cei mici" opens the little-kids area /mici instead of step 2', () => {
    renderPage(<SinglePlayerPage />)
    expect(screen.getByTestId('where').textContent).toBe('/setup')
    fireEvent.click(tile('little'))
    expect(screen.getByTestId('where').textContent).toBe('/mici')
  })

  it('tapping a tile selects it alone, and shows how that game is played', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('equations'))
    expect(pressed('equations')).toBe(true)
    expect(pressed('race')).toBe(false)
    expect(screen.getByTestId('how-to-play')).toHaveAttribute('data-topic', 'equations')
    fireEvent.click(tile('memory'))
    expect(pressed('memory')).toBe(true)
    expect(pressed('equations')).toBe(false)
    expect(screen.getByTestId('memory-variants')).toBeInTheDocument()
    fireEvent.click(tile('race'))
    expect(pressed('race')).toBe(true)
    expect(screen.getByTestId('how-to-play')).toHaveAttribute('data-topic', 'race')
  })

  it('every game tile has a "Cum se joacă?" panel in both languages and all age bands', async () => {
    for (const lang of ['ro', 'en']) {
      await i18n.changeLanguage(lang)
      for (const g of ['mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch']) {
        const r = renderPage(<SinglePlayerPage />)
        fireEvent.click(tile(g))
        const panel = screen.getByTestId('how-to-play')
        expect(panel).toHaveAttribute('data-topic', g)
        for (const band of ['small', 'big']) {
          expect(i18n.t(`guide.modes.${g}.${band}`, { lng: lang }), `${lang} ${g} ${band}`).not.toContain('guide.modes')
        }
        r.unmount()
      }
    }
    await i18n.changeLanguage('ro')
  })

  it('the Calcule and Ecuații panels explain the order of operations', () => {
    for (const lang of ['ro', 'en']) {
      for (const g of ['mathRace', 'equations']) {
        for (const band of ['small', 'big']) {
          const text = i18n.t(`guide.modes.${g}.${band}`, { lng: lang })
          expect(text, `${lang} ${g} ${band}`).toMatch(/×/)
          expect(text, `${lang} ${g} ${band}`).toMatch(/÷/)
        }
      }
    }
    expect(i18n.t('guide.modes.mathRace.small', { lng: 'ro' })).toContain('2 + 3 × 4 = 2 + 12 = 14')
  })

  it('"Setări joc" for Calcule: operations, how many (1 by default), then the rest of the wizard', async () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('mathRace'))
    next()
    expect(heading()).toBe('Setări joc')
    expect(screen.getAllByTestId('step-dot')).toHaveLength(4)
    expect(screen.getByRole('group', { name: 'Operații' })).toBeInTheDocument()
    const count = screen.getByRole('group', { name: 'Câte operații?' })
    expect(within(count).getAllByRole('button')).toHaveLength(3)
    expect(screen.getByTestId('op-count-1')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('pace-sprint')).toBeNull() /* no sprint outside rooms */
    expect(screen.queryByTestId('order-tip')).toBeNull() /* only when 2-3 operations mix × ÷ with + − */
    fireEvent.click(screen.getByTestId('op-count-3'))
    expect(screen.getByTestId('op-count-3')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('op-count-example')).toHaveTextContent('De exemplu: 4 × 3 + 2 − 5')
    expect(screen.queryByTestId('order-tip')).toBeNull() /* + and − only */
    fireEvent.click(screen.getByTestId('op-×'))
    expect(screen.getByTestId('order-tip')).toHaveTextContent('Întâi se fac × și ÷, apoi + și −')
    next(); next()
    expect(heading()).toBe('Gata?')
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText(/Calcule/)).toBeInTheDocument()
    expect(within(summary).getByText('3 operații', { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Schimbă: Exersăm/ })).toBeNull()
    fireEvent.click(screen.getByTestId('setup-start'))
    const room = await startedRoom()
    expect(room.settings).toMatchObject({
      gameType: 'mathRace', gameMode: 'raceToFinish', operations: ['+', '-', '×'], operationCount: 3,
    })
    expect(room.settings.skillIds).toBeUndefined()
    expect(rm.createRoomInDB).not.toHaveBeenCalled()
  })

  it('"Setări joc" for Ecuații has the same operations and count; the equation shows in the example', async () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('equations'))
    next()
    fireEvent.click(screen.getByTestId('op-count-2'))
    expect(screen.getByTestId('op-count-example')).toHaveTextContent('a + 4 − 2 = 9')
    next(); next()
    fireEvent.click(screen.getByTestId('setup-start'))
    expect((await startedRoom()).settings).toMatchObject({ gameType: 'equations', operationCount: 2 })
  })

  it('the default is one operation: nothing new is stored in the room settings', async () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('mathRace'))
    next(); next(); next()
    fireEvent.click(screen.getByTestId('setup-start'))
    const s = (await startedRoom()).settings
    expect(s).toEqual({ gameType: 'mathRace', gameMode: 'raceToFinish', difficulty: 'easy', operations: ['+', '-'], rounds: 10, timePerRound: 15 })
  })

  it('Numărăm and Șirul numerelor have no settings: the step is skipped (three steps) outside rooms', async () => {
    for (const g of ['countingGame', 'numberSequence']) {
      const r = renderPage(<SinglePlayerPage />)
      fireEvent.click(tile(g))
      next()
      expect(heading()).toBe('Cine ești?')
      expect(screen.getAllByTestId('step-dot')).toHaveLength(3)
      next()
      expect(heading()).toBe('Gata?')
      const summary = screen.getByRole('list', { name: 'Gata?' })
      expect(within(summary).queryByText('Setări')).toBeNull()
      fireEvent.click(screen.getByTestId('setup-start'))
      expect((await startedRoom()).settings).toMatchObject({ gameType: g, gameMode: 'raceToFinish' })
      useRoomStore.setState({ room: null, currentPlayer: null })
      r.unmount()
    }
  })

  it('Back from "Cine ești?" of a game without settings goes straight to "Ce jucăm?"', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('countingGame'))
    next()
    back()
    expect(heading()).toBe('Ce jucăm?')
    expect(pressed('countingGame')).toBe(true)
  })

  it('in rooms every classic game asks Cursă or Sprint on "Setări joc" and the sprint reaches the room', async () => {
    renderPage(<CreateRoom />)
    fireEvent.click(tile('countingGame'))
    next()
    expect(heading()).toBe('Setări joc')
    expect(screen.getAllByTestId('step-dot')).toHaveLength(4)
    expect(screen.queryByRole('group', { name: 'Operații' })).toBeNull()
    expect(screen.getByTestId('pace-race')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByTestId('pace-sprint'))
    expect(screen.getByTestId('pace-sprint')).toHaveAttribute('aria-pressed', 'true')
    next(); next()
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText(/Numărăm/)).toBeInTheDocument()
    expect(within(summary).getByText(/Sprint/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Creează/ }))
    await waitFor(() => expect(rm.createRoomInDB).toHaveBeenCalled())
    expect(rm.buildRoom.mock.calls[0][1]).toMatchObject({ gameType: 'countingGame', gameMode: 'timedSprint', timePerRound: 60 })
  })

  it('switching the pace moves an untouched time with it (sprint 60 s, race 15 s)', () => {
    renderPage(<CreateRoom />)
    fireEvent.click(tile('mathRace'))
    next()
    fireEvent.click(screen.getByTestId('pace-sprint'))
    next(); next()
    fireEvent.click(screen.getByRole('button', { name: /Setări avansate/ }))
    expect(screen.getByText('Timp total (sec)')).toBeInTheDocument()
    expect((screen.getByLabelText('Timp total (sec)') as HTMLInputElement).value).toBe('60')
  })

  it('arriving at "Ce exersăm?" still starts it over (skills), but "Setări joc" keeps its choices', () => {
    renderPage(<SinglePlayerPage />)
    next()
    pickPreset(/Silabe/)
    next()
    back()
    expect(nextBtn()).toBeDisabled() /* the preset is gone */
    back()
    fireEvent.click(tile('mathRace'))
    next()
    fireEvent.click(screen.getByTestId('op-count-2'))
    fireEvent.click(screen.getByTestId('op-×'))
    next(); back()
    expect(screen.getByTestId('op-count-2')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('op-×')).toHaveAttribute('aria-pressed', 'true')
  })

  it('the Ready summary of a classic game shows its settings and "Schimbă" returns to them', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('shapeMatch'))
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Găsește cuvântul' }))
    next(); next()
    const summary = screen.getByRole('list', { name: 'Gata?' })
    expect(within(summary).getByText(/Forme/)).toBeInTheDocument()
    expect(within(summary).getByText('Găsește cuvântul')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Schimbă: Setări/ }))
    expect(heading()).toBe('Setări joc')
    expect(screen.getByRole('button', { name: 'Găsește cuvântul' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('"Schimbă: Jocul" to a game without settings drops the settings step', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('mathRace'))
    next(); next(); next()
    expect(screen.getAllByTestId('step-dot')).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: /Schimbă: Jocul/ }))
    expect(heading()).toBe('Ce jucăm?')
    fireEvent.click(tile('numberSequence'))
    expect(screen.getAllByTestId('step-dot')).toHaveLength(3)
    next()
    expect(heading()).toBe('Cine ești?')
  })

  it('a skills game still has "Ce exersăm?" (and the summary row "Exersăm"), memory its pictures', () => {
    renderPage(<SinglePlayerPage />)
    fireEvent.click(tile('memory'))
    next()
    expect(heading()).toBe('Ce imagini?')
    back()
    fireEvent.click(tile('race'))
    next()
    expect(heading()).toBe('Ce exersăm?')
    pickPreset(/Silabe/)
    next(); next()
    expect(screen.getByRole('button', { name: /Schimbă: Exersăm/ })).toBeInTheDocument()
  })

  it('two on one phone can play Calcule with 2 operations', async () => {
    renderPage(<InteractiveSetupPage />)
    fireEvent.click(tile('mathRace'))
    next()
    expect(screen.queryByTestId('pace-sprint')).toBeNull()
    fireEvent.click(screen.getByTestId('op-count-2'))
    next(); next()
    fireEvent.click(screen.getByTestId('setup-start'))
    const room = await startedRoom()
    expect(room.local).toBe(true)
    expect(room.settings).toMatchObject({ gameType: 'mathRace', gameMode: 'raceToFinish', operationCount: 2 })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/game/interactive'))
  })

  it('the game tiles are a two-column grid (fits a 400 px screen)', () => {
    renderPage(<SinglePlayerPage />)
    expect(screen.getByTestId('game-grid').className).toContain('grid-cols-2')
  })
})

/* ------------------------------------------------------------------ */
/*  Home and multiplayer menus                                        */
/* ------------------------------------------------------------------ */

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/multiplayer" element={<MultiplayerPage />} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
      <Where />
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

describe('home menu', () => {
  it('groups the entries: learn (primary), play (3 cards), adults (3 small buttons)', () => {
    renderHome()
    expect(screen.getByTestId('learn-entry')).toHaveTextContent('Învață cu Ludiko')
    const play = screen.getByRole('region', { name: 'Joacă' })
    expect(within(play).getAllByRole('button').map((b) => b.getAttribute('data-testid'))).toEqual(['play-solo', 'play-friends', 'play-duel'])
    expect(within(play).getByText('Singur')).toBeInTheDocument()
    expect(within(play).getByText('Cu prietenii')).toBeInTheDocument()
    expect(within(play).getByText('Doi pe același telefon')).toBeInTheDocument()
    const adults = screen.getByRole('region', { name: 'Pentru adulți' })
    expect(within(adults).getAllByRole('button').map((b) => b.textContent)).toEqual([expect.stringContaining('Profesor'), expect.stringContaining('Părinți'), expect.stringContaining('Setări')])
    expect(screen.getByRole('button', { name: /Alege jucătorul/ })).toBeInTheDocument()
  })

  it.each([
    ['learn-entry', '/learn'],
    ['play-solo', '/singleplayer'],
    ['play-friends', '/multiplayer'],
    ['play-duel', '/interactive'],
    ['adult-teacher', '/teacher/login'],
    ['adult-parents', '/learn/parent'],
    ['adult-settings', '/settings'],
  ])('%s opens %s', (testId, path) => {
    renderHome()
    fireEvent.click(screen.getByTestId(testId))
    expect(where()).toBe(path)
  })

  it('the profile chip shows the active player and opens the picker', () => {
    useProfileStore.setState({ profiles: [profile(2)], activeProfile: profile(2), loaded: true })
    renderHome()
    fireEvent.click(screen.getByRole('button', { name: /Matei/ }))
    expect(where()).toBe('/profiles')
  })
})

describe('multiplayer menu', () => {
  it('two big cards: create a room, join with a code', () => {
    renderHome()
    fireEvent.click(screen.getByTestId('play-friends'))
    expect(screen.getAllByRole('button').filter((b) => b.getAttribute('data-testid')?.startsWith('multi-'))).toHaveLength(2)
    expect(screen.getByTestId('multi-create')).toHaveTextContent('Creează camera')
    expect(screen.getByTestId('multi-join')).toHaveTextContent('Intră cu un cod')
    fireEvent.click(screen.getByTestId('multi-join'))
    expect(where()).toBe('/join')
  })

  it('create goes to the room setup wizard route', () => {
    renderHome()
    fireEvent.click(screen.getByTestId('play-friends'))
    fireEvent.click(screen.getByTestId('multi-create'))
    expect(where()).toBe('/create')
  })
})
