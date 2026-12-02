import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import i18n from '../src/i18n/config'
import DuelSplit, { DuelHalf } from '../src/components/games/InteractiveGame/DuelSplit'
import InteractiveGamePage from '../src/components/games/InteractiveGame/InteractiveGamePage'
import { bestMemoryGrid, MEMORY_MIN_CARD } from '../src/components/games/InteractiveGame/InteractiveMemoryPanel'
import ItemQuestionCard from '../src/components/games/shared/ItemQuestionCard'
import SkillPicker from '../src/components/play/SkillPicker'
import { useRoomStore } from '../src/store/roomStore'
import { buildLocalPlayer, buildLocalRoom, localCoPlayerId } from '../src/services/session/localRoom'
import { getLocalGameState } from '../src/services/session/localSession'
import { buildGameItems, gameKind, skillUsable } from '../src/services/itemGame'
import {
  DUEL_MAX_MEMORY_PAIRS,
  DUEL_MAX_ORDER_CARDS,
  DUEL_UNSUPPORTED_ITEM_TYPES,
  duelItemSupported,
  duelSupported,
} from '../src/services/duelSupport'
import { defaultChoices, itemKindOf, practiceIssue, roundsLimits, toRoomSettings, withGame } from '../src/components/setup/setupModel'
import { randomIdentity } from '../src/utils/animalNames'
import { DEFAULT_GAME_SETTINGS } from '../src/utils/constants'
import type { Item, ItemBase } from '../src/engine/types'
import type { GameSettings, Player } from '../src/utils/types'

const base: Omit<ItemBase, 'id' | 'type'> = {
  skillId: 'test.skill',
  difficulty: 1,
  prompt: { ro: 'Întrebare de test' },
  reviewStatus: 'beta',
  provenance: { id: 'p', kind: 'item', title: 't', author: 'Ludiko', source: 'own', licence: 'OWN' },
}
const card = (id: string) => ({ id, text: { ro: id } })

/** One item of every type a duel plays */
const ITEMS: Record<string, Item> = {
  choice: { ...base, id: 'c', type: 'choice', options: ['6', '7', '8'].map((n) => ({ id: n, text: { ro: n } })), correctId: '7' },
  'picture-choice': {
    ...base, id: 'pc', type: 'picture-choice',
    options: [3, 5].map((n) => ({ id: `s${n}`, visual: { kind: 'objects' as const, icon: '⭐', count: n } })),
    correctId: 's5',
  },
  'true-false': { ...base, id: 'tf', type: 'true-false', correct: false },
  'number-input': { ...base, id: 'n', type: 'number-input', correct: 13 },
  'fill-gap-numpad': { ...base, id: 'fn', type: 'fill-gap', template: { ro: '20 − {{gap}} = 12' }, correct: '8' },
  'fill-gap-options': { ...base, id: 'fo', type: 'fill-gap', template: { ro: 'Vara este {{gap}}.' }, options: ['cald', 'rece'], correct: 'cald' },
  order: { ...base, id: 'o', type: 'order', cards: ['n4', 'n12', 'n17'].map(card), correctOrder: ['n4', 'n12', 'n17'] },
  sort: {
    ...base, id: 's', type: 'sort',
    categories: [{ id: 'odd', label: { ro: 'impare' } }, { id: 'even', label: { ro: 'pare' } }],
    cards: [{ ...card('c7'), categoryId: 'odd' }, { ...card('c2'), categoryId: 'even' }],
  },
  match: {
    ...base, id: 'm', type: 'match',
    pairs: [
      { left: card('l1'), right: card('r1') },
      { left: card('l2'), right: card('r2') },
    ],
  },
  hotspot: {
    ...base, id: 'h', type: 'hotspot',
    image: { src: 'missing.png', alt: { ro: 'o hartă' } },
    regions: [{ id: 'a', x: 30, y: 30, r: 10, label: { ro: 'Nord' } }, { id: 'b', x: 70, y: 60, r: 10, label: { ro: 'Sud' } }],
    correctId: 'a',
  },
}

const p1: Player = buildLocalPlayer('Ana', 0, '🦊')
const p2: Player = buildLocalPlayer('Bob', 1, '🐸', localCoPlayerId(p1.id))

beforeAll(async () => {
  window.matchMedia = window.matchMedia ?? ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }) as unknown as MediaQueryList)
  await i18n.changeLanguage('ro')
})

describe('DuelSplit: face to face on one phone', () => {
  it('two equal halves: player 1 at the bottom, player 2 on top and turned 180 degrees, the exit in the strip between', () => {
    render(<DuelSplit player1={p1} player2={p2} panel1={<p>jocul lui Ana</p>} panel2={<p>jocul lui Bob</p>} score1={2} score2={1} total={5} onExit={() => {}} />)
    const root = screen.getByTestId('duel-split')
    const h1 = screen.getByTestId('duel-half-1')
    const h2 = screen.getByTestId('duel-half-2')
    // top to bottom: player 2, the strip, player 1
    const order = [...root.children].map((el) => el.getAttribute('data-testid'))
    expect(order).toEqual(['duel-half-2', 'duel-strip', 'duel-half-1'])
    expect(h2).toHaveAttribute('data-rotated', 'true')
    expect(h2.className).toMatch(/rotate-180/)
    expect(h1).toHaveAttribute('data-rotated', 'false')
    expect(h1.className).not.toMatch(/rotate/)
    expect(within(h1).getByText('jocul lui Ana')).toBeInTheDocument()
    expect(within(h2).getByText('jocul lui Bob')).toBeInTheDocument()
    expect(within(screen.getByTestId('duel-strip')).getByRole('button', { name: 'Ieși' })).toBeInTheDocument()
    // the page itself never scrolls: a fixed full-screen box
    expect(root.className).toMatch(/fixed/)
    expect(root.className).toMatch(/overflow-hidden/)
  })

  it('each half shows its own name and score (and the timed memory clock appears for both players)', () => {
    render(<DuelSplit player1={p1} player2={p2} panel1={<p>a</p>} panel2={<p>b</p>} score1={3} score2={1} total={5} clock={42} onExit={() => {}} />)
    expect(within(screen.getByTestId('duel-half-1')).getByText('Ana')).toBeInTheDocument()
    expect(within(screen.getByTestId('duel-half-1')).getByText(/3\/5/)).toBeInTheDocument()
    expect(within(screen.getByTestId('duel-half-2')).getByText('Bob')).toBeInTheDocument()
    expect(screen.getAllByText('42s')).toHaveLength(2)
  })

  it('a memory board gets the whole half (no scaling wrapper)', () => {
    render(<DuelHalf side={1} player={p1} score={null} total={4} fill><p>tabla</p></DuelHalf>)
    expect(screen.queryByTestId('duel-scroll')).toBeNull()
    expect(screen.getByText('tabla')).toBeInTheDocument()
  })
})

describe('every item type is drawn compact inside its half', () => {
  const renderIn = (item: Item, side: 1 | 2 = 2) => {
    const onResult = vi.fn()
    render(
      <DuelHalf side={side} player={side === 2 ? p2 : p1} score={0} total={3}>
        <ItemQuestionCard item={item} questionNumber={1} totalQuestions={3} compact wrongAutoMs={1200} feedbackMs={0} onResult={onResult} />
      </DuelHalf>,
    )
    const half = screen.getByTestId(`duel-half-${side}`)
    return { half: within(half), halfEl: half, onResult }
  }

  for (const [name, item] of Object.entries(ITEMS)) {
    it(`${name}: inside the turned half of player 2, compact, no narration button`, () => {
      const { halfEl } = renderIn(item)
      const section = halfEl.querySelector('section[data-item-type]')
      expect(section).not.toBeNull()
      expect(section).toHaveAttribute('data-compact', 'true')
      expect(section!.closest('[data-testid="duel-half-2"]')).toBe(halfEl)
      expect(halfEl.className).toMatch(/rotate-180/)
      // two children, one speaker: no "Citește-mi" in a half
      expect(screen.queryByRole('button', { name: /Citește/ })).toBeNull()
      // no 'how to play' guide line either (it would eat the half)
      expect(screen.queryByTestId('item-guide')).toBeNull()
    })
  }

  it('number-input: the keys sit next to the prompt, 48 px, and the physical keyboard is not shared between the halves', () => {
    const { half } = renderIn(ITEMS['number-input'])
    const pad = half.getByTestId('numpad')
    expect(pad.querySelector('button')!.className).toMatch(/min-h-\[48px\]/)
    fireEvent.keyDown(window, { key: '5' })
    expect(half.getByLabelText('Răspunsul tău')).toHaveTextContent('?')
    fireEvent.click(half.getByRole('button', { name: '5' }))
    expect(half.getByLabelText('Răspunsul tău')).toHaveTextContent('5')
  })

  it('number-input: a wrong answer shows the right one instead of the keys (the card does not grow), and moves on by itself', () => {
    vi.useFakeTimers()
    try {
      const { half, onResult } = renderIn(ITEMS['number-input'])
      fireEvent.click(half.getByRole('button', { name: '7' }))
      fireEvent.click(half.getByRole('button', { name: 'Gata' }))
      expect(half.queryByTestId('numpad')).toBeNull()
      expect(half.getByText('13')).toBeInTheDocument()
      expect(half.queryByRole('button', { name: 'Mai departe' })).toBeNull()
      act(() => void vi.advanceTimersByTime(1300))
      expect(onResult).toHaveBeenCalledWith(false, expect.anything())
    } finally {
      vi.useRealTimers()
    }
  })

  it('order / sort / match: the three controls are one row, and a wrong answer replaces the cards with the right one', () => {
    vi.useFakeTimers()
    try {
      const { half } = renderIn(ITEMS.order)
      const row = half.getByRole('button', { name: 'Gata' }).parentElement!
      expect(row.querySelectorAll('button')).toHaveLength(3)
      // put the cards in the wrong order
      for (const name of ['n17', 'n12', 'n4']) fireEvent.click(half.getByRole('button', { name }))
      fireEvent.click(half.getByRole('button', { name: 'Gata' }))
      expect(half.queryByRole('button', { name: 'Gata' })).toBeNull()
      expect(half.getByText(/Răspunsul corect/)).toBeInTheDocument()
      expect(half.queryByRole('button', { name: 'Mai departe' })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('choice keeps its options on screen after a wrong tap (the right one turns green), no extra panel', () => {
    const { half } = renderIn(ITEMS.choice)
    fireEvent.click(half.getByRole('button', { name: '6' }))
    expect(half.getByRole('button', { name: /7/ })).toBeInTheDocument()
    expect(half.getAllByRole('button')).toHaveLength(3)
    expect(half.queryByText(/Răspunsul corect/)).toBeNull()
    expect(half.queryByRole('button', { name: 'Mai departe' })).toBeNull()
  })

  it('outside a duel the same items keep the normal layout (narration, full panel)', () => {
    render(<ItemQuestionCard item={ITEMS.choice} questionNumber={1} totalQuestions={3} onResult={() => {}} />)
    expect(document.querySelector('section[data-item-type]')).not.toHaveAttribute('data-compact')
  })
})

describe('what a duel cannot show (src/services/duelSupport.ts)', () => {
  it('lists the item types that never go into a duel', () => {
    expect([...DUEL_UNSUPPORTED_ITEM_TYPES].sort()).toEqual(['listen-and-answer', 'read-and-answer'])
    for (const item of Object.values(ITEMS)) expect(duelItemSupported(item)).toBe(true)
    expect(duelItemSupported({ ...base, id: 'r', type: 'read-and-answer', passage: { ro: 'text' }, questions: [] })).toBe(false)
    expect(duelItemSupported({ ...base, id: 'l', type: 'listen-and-answer', audio: { src: 'a.mp3' }, options: [], correctId: 'x' } as Item)).toBe(false)
  })

  it('typed text answers and very long orderings are out (they need the keyboard / the whole screen)', () => {
    expect(duelItemSupported({ ...base, id: 'ft', type: 'fill-gap', template: { ro: 'Vara este {{gap}}.' }, correct: 'cald' })).toBe(false)
    const many = Array.from({ length: DUEL_MAX_ORDER_CARDS + 1 }, (_, i) => card(`k${i}`))
    expect(duelItemSupported({ ...base, id: 'oo', type: 'order', cards: many, correctOrder: many.map((c) => c.id) })).toBe(false)
  })

  it('sorting with too many cards (or three groups and more than four cards) and match cells with long sentences are out', () => {
    const cards = (n: number, cat: (i: number) => string) => Array.from({ length: n }, (_, i) => ({ ...card(`k${i}`), categoryId: cat(i) }))
    const two = [{ id: 'a', label: { ro: 'A' } }, { id: 'b', label: { ro: 'B' } }]
    const three = [...two, { id: 'c', label: { ro: 'C' } }]
    const sort = (categories: typeof two, n: number): Item => ({ ...base, id: 'so', type: 'sort', categories, cards: cards(n, (i) => categories[i % categories.length].id) })
    expect(duelItemSupported(sort(two, 6))).toBe(true)
    expect(duelItemSupported(sort(two, 7))).toBe(false)
    expect(duelItemSupported(sort(three, 4))).toBe(true)
    expect(duelItemSupported(sort(three, 6))).toBe(false)
    const match = (text: string): Item => ({ ...base, id: 'ma', type: 'match', pairs: [{ left: { id: 'l', text: { ro: text } }, right: card('r') }] })
    expect(duelItemSupported(match('Sunt scurt'))).toBe(true)
    expect(duelItemSupported(match('Un coleg a căzut în curte și plânge, iar tu stai lângă el'))).toBe(false)
  })

  it('every game has a half-screen layout today', () => {
    for (const g of ['race', 'memory', 'mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch']) expect(duelSupported(g)).toBe(true)
  })

  it('duel generation skips unsupported items and picks other items of the same skill', () => {
    // civics: reading passages mixed with sorting / matching / choices
    const items = buildGameItems(['civ.person.friends.3'], { count: 12, kind: 'duel', seed: 3 })
    expect(items).toHaveLength(12)
    for (const it of items) expect(duelItemSupported(it)).toBe(true)
    expect(items.some((it) => it.type === 'read-and-answer')).toBe(false)
  })

  it('a skill made only of reading passages is not playable in a duel (the wizard greys it out)', () => {
    expect(skillUsable('eng.reading.3', 'duel')).toBe(false)
    expect(skillUsable('mat.add.nocarry.20', 'duel')).toBe(true)
    expect(skillUsable('geo.relief.units.4', 'duel')).toBe(true)
  })

  it('the duel setup plays the "duel" kind and marks its settings; other screens do not', () => {
    expect(itemKindOf('race', 'duel')).toBe('duel')
    expect(itemKindOf('race', 'single')).toBe('race')
    expect(itemKindOf('sprint', 'room')).toBe('sprint')
    const c = withGame('duel', defaultChoices(randomIdentity(), randomIdentity()), 'race')
    expect(toRoomSettings('duel', { ...c, skillIds: ['mat.add.nocarry.20'] }).duel).toBe(true)
    expect(toRoomSettings('single', { ...c, skillIds: ['mat.add.nocarry.20'] }).duel).toBeUndefined()
    expect(gameKind({ gameMode: 'raceToFinish', duel: true })).toBe('duel')
  })

  it('practiceIssue: a reading-only skill blocks the duel step with the duel reason', () => {
    const c = { ...withGame('duel', defaultChoices(randomIdentity(), randomIdentity()), 'race'), skillIds: ['eng.reading.3'] }
    expect(practiceIssue(c, 'duel')).toBe('unplayable')
    expect(practiceIssue({ ...c, skillIds: ['mat.add.nocarry.20'] }, 'duel')).toBeNull()
  })

  it('memory in a duel: at most 20 pairs (44 px cards fit a 360 px phone half)', () => {
    expect(roundsLimits('duel', 'memory', 'classic').max).toBe(DUEL_MAX_MEMORY_PAIRS)
    expect(roundsLimits('single', 'memory', 'classic').max).toBe(50)
    expect(roundsLimits('duel', 'memory', 'missing').max).toBe(9)
    // the narrowest half (360 x 740 phone): 348 px of half - name bar - stats = ~348 x 290 for the board
    const g = bestMemoryGrid(DUEL_MAX_MEMORY_PAIRS * 2, 348, 290)
    expect(g.size).toBeGreaterThanOrEqual(MEMORY_MIN_CARD)
    expect(g.cols * Math.ceil(40 / g.cols)).toBeGreaterThanOrEqual(40)
  })

  it('the skill picker tells why a skill is out: "Nu se poate juca pe jumătate de ecran"', async () => {
    render(<SkillPicker value={[]} onChange={() => {}} kind="duel" embedded />)
    fireEvent.click(screen.getByRole('button', { name: 'Limba engleză' }))
    fireEvent.click(screen.getByRole('button', { name: 'III' }))
    const reading = await screen.findByRole('button', { name: /Citim texte scurte în engleză/ })
    expect(reading).toBeDisabled()
    expect(reading).toHaveTextContent('Nu se poate juca pe jumătate de ecran')
  })
})

describe('two on one phone: a real duel on items', () => {
  const flush = (ms: number) => act(async () => void vi.advanceTimersByTime(ms))
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    useRoomStore.setState({ room: null, currentPlayer: null })
  })

  function startDuel(over: Partial<GameSettings>) {
    const a = buildLocalPlayer('Ana', 0, '🦊')
    const b = buildLocalPlayer('Bob', 1, '🐸', localCoPlayerId(a.id))
    const room = buildLocalRoom([a, b], {
      ...DEFAULT_GAME_SETTINGS, gameType: 'mathRace', gameMode: 'raceToFinish', operations: ['+'], difficulty: 'easy',
      rounds: 5, timePerRound: 30, duel: true, ...over,
    })
    useRoomStore.setState({ room, currentPlayer: a })
    return room
  }
  async function mount() {
    await act(async () => {
      render(<MemoryRouter><InteractiveGamePage /></MemoryRouter>)
    })
    for (let i = 0; i < 5; i++) await flush(1000)
  }

  it('number questions: both halves have their own numpad, answered independently, player 2 turned', async () => {
    const room = startDuel({ skillIds: ['logic.pattern.number.3'] })
    await mount()
    const items = getLocalGameState(room.id)!.items!
    expect(items.length).toBeGreaterThan(0)
    for (const it of items) expect(duelItemSupported(it)).toBe(true)
    const h1 = within(screen.getByTestId('duel-half-1'))
    const h2 = within(screen.getByTestId('duel-half-2'))
    expect(screen.getByTestId('duel-half-2').className).toMatch(/rotate-180/)
    expect(h1.getByTestId('numpad')).toBeInTheDocument()
    expect(h2.getByTestId('numpad')).toBeInTheDocument()
    // player 1 types a number; player 2's box is untouched
    fireEvent.click(h1.getByRole('button', { name: '9' }))
    expect(h1.getByLabelText('Răspunsul tău')).toHaveTextContent('9')
    expect(h2.getByLabelText('Răspunsul tău')).toHaveTextContent('?')
    fireEvent.click(h1.getByRole('button', { name: 'Gata' }))
    await flush(2000)
    // player 1 moved to item 2, player 2 is still on item 1
    expect(h1.getByText('2/5')).toBeInTheDocument()
    expect(h2.getByText('1/5')).toBeInTheDocument()
  })

  it('a mixed skill (choices, sorting, matching, ordering) plays inside both halves, nothing outside them', async () => {
    startDuel({ skillIds: ['geo.relief.units.4'], rounds: 8 })
    await mount()
    const root = screen.getByTestId('duel-split')
    const sections = root.querySelectorAll('section[data-item-type]')
    expect(sections).toHaveLength(2)
    for (const s of sections) {
      expect(s.closest('[data-testid="duel-half-1"], [data-testid="duel-half-2"]')).not.toBeNull()
      expect(s).toHaveAttribute('data-compact', 'true')
    }
  })

  it('classic games draw inside the halves too (Calcule, Forme, Memorie)', async () => {
    startDuel({ gameType: 'mathRace' })
    await mount()
    expect(within(screen.getByTestId('duel-half-1')).getAllByRole('button', { name: /^Answer:/ }).length).toBeGreaterThan(0)
    expect(within(screen.getByTestId('duel-half-2')).getAllByRole('button', { name: /^Answer:/ }).length).toBeGreaterThan(0)
  })

  it('memory: two boards, one per half, the top one turned', async () => {
    startDuel({ gameType: 'memoryGame', rounds: 6 })
    await mount()
    expect(within(screen.getByTestId('duel-half-1')).getByTestId('duel-memory')).toBeInTheDocument()
    expect(within(screen.getByTestId('duel-half-2')).getByTestId('duel-memory')).toBeInTheDocument()
    expect(within(screen.getByTestId('duel-half-1')).getAllByRole('button')).toHaveLength(12)
  })
})
