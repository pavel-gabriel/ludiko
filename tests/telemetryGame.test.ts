import { beforeEach, describe, expect, it, vi } from 'vitest'
import { describeGame, gameContext, gameKind, reportGameFinished, restartTrackedGame } from '@/telemetry/game'
import { useRoomStore } from '@/store/roomStore'
import type { Room } from '@/utils/types'

const tracked = vi.hoisted(() => ({ track: vi.fn() }))
vi.mock('@/telemetry/track', () => tracked)

function room(over: Partial<Room> = {}, settings: Record<string, unknown> = {}): Room {
  return {
    id: 'r1', code: 'ABC123', hostId: 'p1', status: 'playing', createdAt: 1, local: true,
    players: [{ id: 'p1', name: 'Ana', avatar: 'x', score: 0, isHost: true, isReady: true }],
    settings: { gameType: 'mathRace', gameMode: 'raceToFinish', difficulty: 'easy', operations: ['+'], rounds: 10, timePerRound: 30, ...settings } as Room['settings'],
    ...over,
  }
}
const two = (): Room['players'] => [
  { id: 'p1', name: 'Ana', avatar: 'x', score: 0, isHost: true, isReady: true },
  { id: 'p2', name: 'Ion', avatar: 'y', score: 0, isHost: false, isReady: true },
]

beforeEach(() => { tracked.track.mockClear(); useRoomStore.setState({ room: null }) })

describe('game kind and context', () => {
  it('maps game types, skills = race', () => {
    expect(gameKind(room().settings)).toBe('calc')
    expect(gameKind(room({}, { gameType: 'memoryGame' }).settings)).toBe('memory')
    expect(gameKind(room({}, { gameType: 'shapeMatch' }).settings)).toBe('shapes')
    expect(gameKind(room({}, { gameType: 'equations' }).settings)).toBe('equations')
    expect(gameKind(room({}, { gameType: 'countingGame' }).settings)).toBe('counting')
    expect(gameKind(room({}, { gameType: 'numberSequence' }).settings)).toBe('sequence')
    expect(gameKind(room({}, { skillIds: ['mat.a'] }).settings)).toBe('race')
  })

  it('context: solo, two on one phone, duel page, room, teacher', () => {
    expect(gameContext(room(), '/game')).toBe('solo')
    expect(gameContext(room({ players: two() }), '/game')).toBe('duel')
    expect(gameContext(room(), '/game/interactive')).toBe('duel')
    expect(gameContext(room({ local: undefined }), '/game')).toBe('room')
    expect(gameContext(room({ classroomSessionId: 's' }), '/game')).toBe('teacher')
  })

  it('describeGame carries no names, ids or codes', () => {
    const d = describeGame(room({ players: two() }, { skillIds: ['a', 'b', 'c', 'd'], gameMode: 'timedSprint' }), '/game')
    expect(d).toEqual({ type: 'race', variant: '', theme: '', ctx: 'duel', pace: 'sprint', players: 2, skills: ['a', 'b', 'c'] })
    expect(JSON.stringify(d)).not.toMatch(/Ana|Ion|ABC123|r1/)
    const m = describeGame(room({}, { gameType: 'memoryGame', memoryVariant: 'timer', memoryTheme: 'animals' }), '/game')
    expect(m).toMatchObject({ type: 'memory', variant: 'timer', theme: 'animals', pace: '' })
  })
})

describe('reportGameFinished', () => {
  it('sends the correct percentage once, and again after "play again"', () => {
    useRoomStore.setState({ room: room() })
    restartTrackedGame()
    reportGameFinished({ scores: { p1: 8 }, totalQuestions: 10 })
    reportGameFinished({ scores: { p1: 8 }, totalQuestions: 10 })
    expect(tracked.track).toHaveBeenCalledTimes(1)
    expect(tracked.track).toHaveBeenCalledWith('game_end', expect.objectContaining({ type: 'calc', ctx: 'solo', answered: 10, pct: 80, ok: true }))
    restartTrackedGame()
    reportGameFinished({ scores: { p1: 10 }, totalQuestions: 10 })
    expect(tracked.track).toHaveBeenCalledTimes(2)
  })

  it('averages the players; memory has no percentage', () => {
    useRoomStore.setState({ room: room({ players: two() }) })
    restartTrackedGame()
    reportGameFinished({ scores: { p1: 10, p2: 6 }, totalQuestions: 10 })
    expect(tracked.track.mock.calls[0][1]).toMatchObject({ pct: 80, players: 2 })
    useRoomStore.setState({ room: room({}, { gameType: 'memoryGame' }) })
    restartTrackedGame()
    reportGameFinished({ scores: { p1: 6 }, totalQuestions: 6 })
    expect(tracked.track.mock.calls[1][1]).toMatchObject({ type: 'memory', pct: -1, answered: 6 })
  })

  it('a results screen without a tracked game on screen sends nothing', () => {
    useRoomStore.setState({ room: null })
    reportGameFinished({ scores: {}, totalQuestions: 10 })
    expect(tracked.track).not.toHaveBeenCalled()
  })
})
