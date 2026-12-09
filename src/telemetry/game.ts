/**
 * Game hooks for the usage stats: ONE place that turns a room + its result into `track('game_end', {...})`.
 * - `useTrackGame(room)` (GameRouter, InteractiveGamePage): a game is under way while the page is mounted;
 *   leaving before the results were shown is "abandoned".
 * - `reportGameFinished(...)` (GameResults, shared by every game page): the results screen = "finished".
 * - `restartTrackedGame()`: "play again" starts the next game on the same page.
 * Only the game type, the way it was played and counts are sent: no player name, avatar, room code or id.
 */
import { useEffect } from 'react'
import { useRoomStore } from '@/store/roomStore'
import type { Room } from '@/utils/types'
import { track } from './track'
import type { GameContext, GameKind, GamePace, TrackMap } from './types'

interface Active {
  roomId: string
  startedAt: number
  finished: boolean
}

let active: Active | null = null

/** Games shorter than this are not worth a record (a mis-tap, React remounting) */
const MIN_GAME_MS = 3000

export function gameKind(settings: Room['settings']): GameKind {
  if (settings.gameType === 'memoryGame') return 'memory'
  if (settings.skillIds && settings.skillIds.length > 0) return 'race'
  switch (settings.gameType) {
    case 'shapeMatch': return 'shapes'
    case 'equations': return 'equations'
    case 'countingGame': return 'counting'
    case 'numberSequence': return 'sequence'
    default: return 'calc'
  }
}

export function gameContext(room: Room, pathname: string): GameContext {
  if (room.classroomSessionId) return 'teacher'
  if (pathname.endsWith('/game/interactive')) return 'duel'
  if (room.local) return room.players.length > 1 ? 'duel' : 'solo'
  return 'room'
}

/** Everything about the game except how it ended */
export function describeGame(room: Room, pathname: string): Omit<TrackMap['game_end'], 'answered' | 'pct' | 'sec' | 'ok'> {
  const s = room.settings
  const kind = gameKind(s)
  const memory = kind === 'memory'
  const pace: GamePace = memory ? '' : s.gameMode === 'timedSprint' ? 'sprint' : 'race'
  return {
    type: kind,
    variant: memory ? (s.memoryVariant ?? 'classic') : '',
    theme: memory ? (s.memoryTheme ?? 'mixed') : '',
    ctx: gameContext(room, pathname),
    pace,
    players: room.players.length,
    skills: s.skillIds ? s.skillIds.slice(0, 3) : [],
  }
}

function pathname(): string {
  try { return window.location.pathname } catch { return '' }
}

function begin(room: Room): void {
  active = { roomId: room.id, startedAt: Date.now(), finished: false }
}

/** A game page is on screen */
export function useTrackGame(room: Room | null): void {
  useEffect(() => {
    if (!room) return
    begin(room)
    return () => {
      const a = active
      active = null
      const r = useRoomStore.getState().room ?? room
      if (!a || a.finished || Date.now() - a.startedAt < MIN_GAME_MS) return
      track('game_end', {
        ...describeGame(r, pathname()),
        answered: 0, pct: -1, sec: Math.round((Date.now() - a.startedAt) / 1000), ok: false,
      })
    }
    // one game per mounted page and room
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id])
}

export interface FinishedGame {
  scores: Record<string, number>
  totalQuestions: number
  /** when playing began (ms), if the game state has it */
  startedAt?: number
}

/** The results screen is shown: the game was played to the end */
export function reportGameFinished(r: FinishedGame): void {
  const room = useRoomStore.getState().room
  const a = active
  if (!room || !a || a.finished) return
  a.finished = true
  const total = Math.max(0, r.totalQuestions)
  const d = describeGame(room, pathname())
  const scores = room.players.map((p) => r.scores[p.id] ?? 0)
  const mean = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : 0
  const start = r.startedAt && r.startedAt > 0 && r.startedAt <= Date.now() ? r.startedAt : a.startedAt
  track('game_end', {
    ...d,
    answered: total,
    // memory counts pairs found, not a percentage of right answers
    pct: d.type === 'memory' || total === 0 ? -1 : Math.max(0, Math.min(100, Math.round((100 * mean) / total))),
    sec: Math.max(0, Math.round((Date.now() - start) / 1000)),
    ok: true,
  })
}

/** "Play again" on the same page: the next game starts now */
export function restartTrackedGame(): void {
  const room = useRoomStore.getState().room
  if (room) begin(room)
}
