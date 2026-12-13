/**
 * Adaptive level for the little games: the game decides the next level from how the round went. Pure.
 *
 *  - LEVEL_UP_AT or more tasks right at the first try (of ROUND_TASKS) → the next level the age allows
 *  - LEVEL_DOWN_AT or fewer → one level back (never below the first), so it stays fun
 *  - otherwise the same level again (new pictures)
 *
 * The child never sees a level number: only harder or easier tasks.
 */
import type { LittleAge, LittleGameDef, LittleTaskResult } from './types'

export const LEVEL_UP_AT = 4
export const LEVEL_DOWN_AT = 1

/** The game's levels for this age, in order of difficulty */
export function levelsFor(def: Pick<LittleGameDef, 'levels'>, age: LittleAge): number[] {
  return def.levels.filter((l) => l.ages.includes(age)).map((l) => l.level).sort((a, b) => a - b)
}

export function startLevel(def: Pick<LittleGameDef, 'levels'>, age: LittleAge): number {
  return levelsFor(def, age)[0] ?? 1
}

/** A stored level as a level this age can play: the highest allowed one that is not above it */
export function clampLevel(def: Pick<LittleGameDef, 'levels'>, age: LittleAge, level: number | undefined): number {
  const levels = levelsFor(def, age)
  if (levels.length === 0) return 1
  if (level === undefined || !Number.isFinite(level)) return levels[0]
  const fit = levels.filter((l) => l <= level)
  return fit.length > 0 ? fit[fit.length - 1] : levels[0]
}

export const firstTryScore = (results: readonly LittleTaskResult[]): number => results.filter((r) => r.firstTry).length

export type LevelMove = 'up' | 'same' | 'down'

export function levelMove(results: readonly LittleTaskResult[]): LevelMove {
  const score = firstTryScore(results)
  if (score >= LEVEL_UP_AT) return 'up'
  if (score <= LEVEL_DOWN_AT) return 'down'
  return 'same'
}

/** The level of the next round */
export function nextLevel(def: Pick<LittleGameDef, 'levels'>, age: LittleAge, current: number, results: readonly LittleTaskResult[]): number {
  const levels = levelsFor(def, age)
  if (levels.length === 0) return current
  const at = levels.indexOf(clampLevel(def, age, current))
  const move = levelMove(results)
  const i = move === 'up' ? Math.min(at + 1, levels.length - 1) : move === 'down' ? Math.max(at - 1, 0) : at
  return levels[i]
}
