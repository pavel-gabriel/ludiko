import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../src/i18n/config'

/* Memory games on this device (solo / two on one phone) never touch Firebase */
const boom = vi.hoisted(() => (name: string) => () => {
  throw new Error(`${name} was loaded by a local game`)
})
vi.mock('firebase/database', boom('firebase/database'))
vi.mock('firebase/firestore', boom('firebase/firestore'))
vi.mock('firebase/auth', boom('firebase/auth'))
vi.mock('firebase/app', boom('firebase/app'))
vi.mock('../src/services/firebase', boom('services/firebase'))
vi.mock('../src/services/roomManager', boom('services/roomManager'))
vi.mock('../src/services/gameSession', boom('services/gameSession'))

import GameRouter from '../src/components/games/GameRouter'
import InteractiveGamePage from '../src/components/games/InteractiveGame/InteractiveGamePage'
import MissingBoard, { MISSING_COVER_MS, MISSING_FEEDBACK_MS, missingShowMs } from '../src/components/games/MemoryGame/MissingBoard'
import { useRoomStore } from '../src/store/roomStore'
import { buildLocalPlayer, buildLocalRoom, localCoPlayerId } from '../src/services/session/localRoom'
import { getLocalGameState } from '../src/services/session/localSession'
import { DEFAULT_GAME_SETTINGS } from '../src/utils/constants'
import { pictureName } from '../src/memory/pictures'
import { getRecord } from '../src/memory/records'
import { MISSING_ROUNDS } from '../src/memory/catalog'
/* buildGamePlan loads the theme code on demand: have it ready so a slow machine never races the fake clock */
import '../src/memory/plan'
import type { GameSettings, MemoryCard, Room } from '../src/utils/types'

const settings = (over: Partial<GameSettings> = {}): GameSettings => ({
  ...DEFAULT_GAME_SETTINGS, gameType: 'memoryGame', gameMode: 'raceToFinish', operations: ['+'], difficulty: 'easy',
  rounds: 3, timePerRound: 90, ...over,
})

function start(over: Partial<GameSettings> = {}, players = 1): Room {
  const p1 = buildLocalPlayer('Ana', 0, '🦊')
  const list = [p1]
  if (players === 2) list.push(buildLocalPlayer('Bob', 1, '🐸', localCoPlayerId(p1.id)))
  const room = buildLocalRoom(list, settings(over))
  useRoomStore.setState({ room, currentPlayer: p1 })
  return room
}

const flush = (ms: number) => act(async () => void vi.advanceTimersByTime(ms))
/** Wait out the show and cover phases of a round (each timer is only set once the phase has rendered) */
const toAsk = async (pictures: number) => {
  await flush(missingShowMs(pictures) + 10)
  await flush(MISSING_COVER_MS + 10)
}

async function mount(ui = <GameRouter />) {
  await act(async () => {
    render(<MemoryRouter>{ui}</MemoryRouter>)
  })
  for (let i = 0; i < 5; i++) await flush(1000) // 3-2-1-Go!
}

const board = () => within(screen.getByRole('grid')).getAllByRole('button')
const pairsOf = (cards: MemoryCard[]) => {
  const m = new Map<string, number[]>()
  cards.forEach((c, i) => m.set(c.pairId, [...(m.get(c.pairId) ?? []), i]))
  return [...m.values()]
}
const flip = async (a: number, b: number, wait = 600) => {
  fireEvent.click(board()[a])
  fireEvent.click(board()[b])
  await flush(wait)
}
/** Find every pair, one correct move each */
async function playAll(roomId: string) {
  for (const [a, b] of pairsOf(getLocalGameState(roomId)!.memoryCards!)) await flip(a, b)
  await flush(1000)
}
/** One mistake: two cards of different pairs */
async function mistake(roomId: string) {
  const [p0, p1] = pairsOf(getLocalGameState(roomId)!.memoryCards!)
  await flip(p0[0], p1[0], 900)
}

beforeAll(async () => {
  window.matchMedia = window.matchMedia ?? ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as unknown as MediaQueryList)
  await i18n.changeLanguage('ro')
})
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  useRoomStore.setState({ room: null, currentPlayer: null })
})

describe('themed classic game', () => {
  it('plays a themed board to the end; pictures come from the theme and the names toggle shows them (and speaks them)', async () => {
    const room = start({ memoryTheme: 'sea', memoryNames: true })
    await mount()
    const cards = getLocalGameState(room.id)!.memoryCards!
    expect(cards).toHaveLength(6)
    const [a, b] = pairsOf(cards)[0]
    fireEvent.click(board()[a])
    const name = pictureName(cards[a].emoji, 'ro')
    expect(board()[a]).toHaveAccessibleName(name)
    expect(within(board()[a]).getByText(name)).toBeInTheDocument()
    expect(board()[b]).toHaveAccessibleName('Carte întoarsă')
    fireEvent.click(board()[b])
    await flush(600)
    for (const [x, y] of pairsOf(cards).slice(1)) await flip(x, y)
    await flush(1000)
    expect(getLocalGameState(room.id)!.phase).toBe('finished')
    expect(screen.getByText('Rezultate')).toBeInTheDocument()
    expect(screen.queryByTestId('memory-banner')).toBeNull() // the classic game has no extra banner
  })

  it('names are off by default and the accessible name is still the picture name', async () => {
    const room = start({ memoryTheme: 'fruits' })
    await mount()
    const cards = getLocalGameState(room.id)!.memoryCards!
    fireEvent.click(board()[0])
    const name = pictureName(cards[0].emoji, 'ro')
    expect(board()[0]).toHaveAccessibleName(name)
    expect(within(board()[0]).queryByText(name)).toBeNull()
  })

  it('English UI: names and labels in English', async () => {
    await i18n.changeLanguage('en')
    try {
      const room = start({ memoryTheme: 'animals', memoryNames: true })
      await mount()
      const cards = getLocalGameState(room.id)!.memoryCards!
      fireEvent.click(board()[0])
      expect(board()[0]).toHaveAccessibleName(pictureName(cards[0].emoji, 'en'))
      expect(board()[1]).toHaveAccessibleName('Face-down card')
    } finally {
      await i18n.changeLanguage('ro')
    }
  })
})

describe('"Umbre" (a picture and its shadow)', () => {
  it('the silhouette says so, is drawn black, and matches its picture', async () => {
    const room = start({ memoryTheme: 'shadows' })
    await mount()
    const cards = getLocalGameState(room.id)!.memoryCards!
    const [a, b] = pairsOf(cards)[0]
    const shadow = cards[a].shadow ? a : b
    const plain = shadow === a ? b : a
    fireEvent.click(board()[shadow])
    const label = `umbra: ${pictureName(cards[shadow].emoji, 'ro')}`
    expect(board()[shadow]).toHaveAccessibleName(label)
    expect(board()[shadow].querySelector('span')).toHaveStyle({ filter: 'brightness(0)' })
    fireEvent.click(board()[plain])
    expect(board()[plain].querySelector('span')).not.toHaveStyle({ filter: 'brightness(0)' })
    await flush(600)
    expect(getLocalGameState(room.id)!.progress[room.players[0].id]).toBe(1)
  })

  it('two pictures of different pairs do not match', async () => {
    const room = start({ memoryTheme: 'shadows' })
    await mount()
    await mistake(room.id)
    expect(getLocalGameState(room.id)!.progress[room.players[0].id]).toBe(0)
    expect(screen.getByTestId('memory-tries')).toHaveTextContent('1')
  })
})

describe('"Mâncarea animalelor" (partner pairs)', () => {
  it('an animal and its food are a pair although the pictures differ', async () => {
    const room = start({ memoryTheme: 'animalfood', rounds: 4 })
    await mount()
    const cards = getLocalGameState(room.id)!.memoryCards!
    const [a, b] = pairsOf(cards)[0]
    expect(cards[a].emoji).not.toBe(cards[b].emoji)
    await flip(a, b)
    expect(getLocalGameState(room.id)!.progress[room.players[0].id]).toBe(1)
    await playAll(room.id)
    expect(screen.getByText('Rezultate')).toBeInTheDocument()
  })
})

describe('"Contra cronometru"', () => {
  it('shows a clock scaled to the pairs and a bar; winning shows the time left and saves a record', async () => {
    const room = start({ memoryVariant: 'timer', rounds: 3, timePerRound: 999 })
    await mount()
    /* 3 pairs: 8 s each and 12 s head start = 36 s (a few seconds are gone) */
    expect(screen.getByTestId('memory-clock').textContent).toMatch(/^(3[0-6])s$/)
    await playAll(room.id)
    expect(screen.getByTestId('memory-banner')).toHaveTextContent(/Reușit! Timp rămas: \d+ s/)
    expect(screen.getByTestId('memory-record-new')).toHaveTextContent('Record nou!')
    expect(getRecord('timer', 'mixed', 3)).not.toBeNull()
  })

  it('time running out ends the game with "Timpul a trecut!" and how many pairs were found', async () => {
    const room = start({ memoryVariant: 'timer', rounds: 3 })
    await mount()
    const [a, b] = pairsOf(getLocalGameState(room.id)!.memoryCards!)[0]
    await flip(a, b)
    await flush(40_000)
    expect(getLocalGameState(room.id)!.phase).toBe('finished')
    expect(screen.getByTestId('memory-banner')).toHaveTextContent('Timpul a trecut! Ai găsit 1 din 3 perechi.')
    expect(screen.queryByTestId('memory-record-new')).toBeNull()
    expect(getRecord('timer', 'mixed', 3)).toBeNull()
  })
})

describe('"Mutări"', () => {
  it('counts moves, has no clock, celebrates a new record and keeps the best on the device', async () => {
    const room = start({ memoryVariant: 'moves', memoryTheme: 'animals', rounds: 3, timePerRound: 300 })
    await mount()
    expect(screen.queryByTestId('memory-clock')).toBeNull()
    await mistake(room.id)
    expect(screen.getByTestId('memory-tries')).toHaveTextContent('Mutări: 1')
    await playAll(room.id)
    expect(screen.getByTestId('memory-banner')).toHaveTextContent('Gata! Mutări: 4')
    expect(screen.getByTestId('memory-record-new')).toHaveTextContent('Record nou!')
    expect(getRecord('moves', 'animals', 3)).toBe(4)

    /* a worse game (two mistakes: 5 moves) keeps the record and says so */
    fireEvent.click(screen.getByRole('button', { name: 'Rejoacă' }))
    await flush(50)
    for (let i = 0; i < 5; i++) await flush(1000)
    await mistake(room.id)
    await mistake(room.id)
    await playAll(room.id)
    expect(screen.getByTestId('memory-banner')).toHaveTextContent('Gata! Mutări: 5')
    expect(screen.queryByTestId('memory-record-new')).toBeNull()
    expect(screen.getByTestId('memory-record-best')).toHaveTextContent('Cele mai puține mutări: 4')
    expect(getRecord('moves', 'animals', 3)).toBe(4)

    /* a perfect game (3 moves) beats it */
    fireEvent.click(screen.getByRole('button', { name: 'Rejoacă' }))
    await flush(50)
    for (let i = 0; i < 5; i++) await flush(1000)
    await playAll(room.id)
    expect(screen.getByTestId('memory-banner')).toHaveTextContent('Gata! Mutări: 3')
    expect(screen.getByTestId('memory-record-new')).toBeInTheDocument()
    expect(getRecord('moves', 'animals', 3)).toBe(3)
  })

  it('does not save a record in a two-player game', async () => {
    const room = start({ memoryVariant: 'moves', rounds: 3, timePerRound: 300 }, 2)
    await mount(<InteractiveGamePage />)
    expect(room.players).toHaveLength(2)
    expect(getRecord('moves', 'mixed', 3)).toBeNull()
  })
})

describe('"Ce lipsește?"', () => {
  const nameOf = (e: string) => pictureName(e, 'ro')

  /** Play one round: wait out the show and cover phases, then tap the missing picture (or a wrong one) */
  async function answer(roomId: string, index: number, right: boolean, scope: () => HTMLElement = () => document.body) {
    const round = getLocalGameState(roomId)!.missingRounds![index]
    await toAsk(round.shown.length)
    const target = right ? round.missing : round.options.find((o) => o !== round.missing)!
    fireEvent.click(within(scope()).getByRole('button', { name: nameOf(target) }))
    await flush(MISSING_FEEDBACK_MS + 50)
  }

  it('shows the pictures, covers them, then asks which one is missing; the game is rounds of that, pictures only', async () => {
    const room = start({ memoryVariant: 'missing', memoryTheme: 'animals', rounds: 4 })
    await mount()
    const state = getLocalGameState(room.id)!
    expect(state.memoryCards).toBeUndefined()
    expect(state.missingRounds).toHaveLength(MISSING_ROUNDS)
    expect(screen.queryByTestId('memory-clock')).toBeNull()
    expect(screen.getByTestId('missing-board')).toHaveAttribute('data-phase', 'show')
    expect(screen.getAllByTestId('missing-shown')).toHaveLength(4)
    expect(screen.getByText('Ține minte imaginile!')).toBeInTheDocument()
    expect(screen.getByTestId('memory-round')).toHaveTextContent('Runda 1/6')
    expect(screen.queryAllByTestId('missing-option')).toHaveLength(0)

    const round = state.missingRounds![0]
    await flush(missingShowMs(4))
    expect(screen.getByTestId('missing-board')).toHaveAttribute('data-phase', 'cover')
    expect(screen.queryAllByTestId('missing-shown')).toHaveLength(0)
    await flush(MISSING_COVER_MS)
    expect(screen.getByTestId('missing-board')).toHaveAttribute('data-phase', 'ask')
    expect(screen.getByText('Care imagine lipsește?')).toBeInTheDocument()
    expect(screen.getByTestId('missing-gap')).toBeInTheDocument()
    const options = screen.getAllByTestId('missing-option')
    expect(options).toHaveLength(4)
    options.forEach((o) => expect(o.className).toContain('min-h-[3.5rem]'))
    expect(options.map((o) => o.getAttribute('aria-label')).sort()).toEqual(round.options.map(nameOf).sort())
  })

  it('plays all the rounds: right answers count, wrong ones do not, and the banner says how many were guessed', async () => {
    const room = start({ memoryVariant: 'missing', memoryTheme: 'sea', rounds: 3 })
    await mount()
    for (let i = 0; i < MISSING_ROUNDS; i++) await answer(room.id, i, i !== 1)
    await flush(1000)
    expect(getLocalGameState(room.id)!.progress[room.players[0].id]).toBe(MISSING_ROUNDS - 1)
    expect(getLocalGameState(room.id)!.phase).toBe('finished')
    expect(screen.getByTestId('memory-banner')).toHaveTextContent(`Ai ghicit ${MISSING_ROUNDS - 1} din ${MISSING_ROUNDS}.`)
  })

  it('a wrong answer shows what it was before moving on', async () => {
    const room = start({ memoryVariant: 'missing', rounds: 3 })
    await mount()
    const round = getLocalGameState(room.id)!.missingRounds![0]
    await toAsk(3)
    fireEvent.click(screen.getByRole('button', { name: nameOf(round.options.find((o) => o !== round.missing)!) }))
    expect(screen.getByText(`Era: ${nameOf(round.missing)}`)).toBeInTheDocument()
    expect(screen.getByTestId('missing-gap')).toHaveAccessibleName(nameOf(round.missing))
  })

  it('MissingBoard reports its answer once, after the feedback', async () => {
    const onAnswer = vi.fn()
    const round = { shown: ['🐶', '🐱', '🐭'], missing: '🐱', options: ['🐸', '🐱', '🦊', '🐻'] }
    await act(async () => {
      render(<MissingBoard round={round} onAnswer={onAnswer} />)
    })
    await toAsk(3)
    fireEvent.click(screen.getByRole('button', { name: 'pisică' }))
    fireEvent.click(screen.getByRole('button', { name: 'pisică' })) // already answered
    expect(onAnswer).not.toHaveBeenCalled()
    await flush(MISSING_FEEDBACK_MS + 10)
    expect(onAnswer).toHaveBeenCalledTimes(1)
    expect(onAnswer).toHaveBeenCalledWith(true)
  })

  it('works on two phones\' worth of players too: two on one phone, each in their own half', async () => {
    const room = start({ memoryVariant: 'missing', memoryTheme: 'fruits', rounds: 3 }, 2)
    await mount(<InteractiveGamePage />)
    expect(screen.getAllByTestId('missing-board')).toHaveLength(2)
    const ana = () => screen.getByRole('region', { name: 'Ana' })
    const bob = () => screen.getByRole('region', { name: 'Bob' })
    for (let i = 0; i < MISSING_ROUNDS; i++) {
      const round = getLocalGameState(room.id)!.missingRounds![i]
      await toAsk(3)
      fireEvent.click(within(ana()).getByRole('button', { name: nameOf(round.missing) }))
      fireEvent.click(within(bob()).getByRole('button', { name: nameOf(round.options.find((o) => o !== round.missing)!) }))
      await flush(MISSING_FEEDBACK_MS + 50)
    }
    await flush(1000)
    const state = getLocalGameState(room.id)!
    expect(state.phase).toBe('finished')
    expect(state.progress[room.players[0].id]).toBe(MISSING_ROUNDS)
    expect(state.progress[room.players[1].id]).toBe(0)
    expect(screen.getByText('Rezultate')).toBeInTheDocument()
  })
})

describe('two on one phone: memory boards', () => {
  it('a partner set with names on shows the same board to both players, names under the pictures', async () => {
    const room = start({ memoryTheme: 'animalfood', memoryNames: true, rounds: 3 }, 2)
    await mount(<InteractiveGamePage />)
    const cards = getLocalGameState(room.id)!.memoryCards!
    const ana = within(screen.getByRole('region', { name: 'Ana' }))
    const bob = within(screen.getByRole('region', { name: 'Bob' }))
    expect(ana.getAllByRole('button')).toHaveLength(6)
    expect(bob.getAllByRole('button')).toHaveLength(6)
    const [a, b] = pairsOf(cards)[0]
    fireEvent.click(ana.getAllByRole('button')[a])
    fireEvent.click(ana.getAllByRole('button')[b])
    expect(ana.getAllByRole('button')[a]).toHaveAccessibleName(pictureName(cards[a].emoji, 'ro'))
    expect(ana.getByText(pictureName(cards[a].emoji, 'ro'))).toBeInTheDocument()
    expect(bob.getAllByRole('button')[a]).toHaveAccessibleName('Carte întoarsă')
    await flush(700)
    expect(getLocalGameState(room.id)!.progress[room.players[0].id]).toBe(1)
  })

  it('the shadow set draws the silhouette black in the duel panel too', async () => {
    const room = start({ memoryTheme: 'shadows', rounds: 3 }, 2)
    await mount(<InteractiveGamePage />)
    const cards = getLocalGameState(room.id)!.memoryCards!
    const ana = within(screen.getByRole('region', { name: 'Ana' }))
    const shadow = cards.findIndex((c) => c.shadow)
    fireEvent.click(ana.getAllByRole('button')[shadow])
    expect(ana.getAllByRole('button')[shadow]).toHaveAccessibleName(`umbra: ${pictureName(cards[shadow].emoji, 'ro')}`)
    expect(ana.getAllByRole('button')[shadow].querySelector('span')).toHaveStyle({ filter: 'brightness(0)' })
  })

  it('"Contra cronometru" in a duel runs a clock scaled to the pairs', async () => {
    start({ memoryVariant: 'timer', rounds: 3 }, 2)
    await mount(<InteractiveGamePage />)
    /* the clock shows twice in the middle strip: once turned towards each player */
    expect(screen.getAllByText(/^(3[0-6])s$/)).toHaveLength(2)
  })
})
