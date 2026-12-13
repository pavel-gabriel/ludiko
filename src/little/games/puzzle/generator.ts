/**
 * "Puzzle cu imagini": pure, seeded round generator (tests/littlePuzzle.test.ts runs many seeds).
 *
 * Levels (registry.ts): 1 two pieces (halves) · 2 four · 3 six · 4 (5–6 ani) nine. Pieces are plain rectangles of our own
 * SVG scenes (scenes.tsx). The youngest see the whole picture faintly outlined on the board; at level 4 there is no
 * outline until two pieces have gone wrong.
 */
import { capitalize } from '../../agreement'
import { mulberry32, shuffle, type Rng } from '../../rng'
import { ROUND_TASKS, type LittleAge, type LittleLang, type LittleRoundInput, type LittleTask } from '../../types'
import { SCENES, type SceneCategory, type SceneDef } from './scenes'

/** How much of the picture is shown behind the pieces */
export type Ghost = 'full' | 'faint' | 'none'

export interface PuzzleTask extends LittleTask {
  kind: 'puzzle'
  scene: string
  cols: number
  rows: number
  /** Loose pieces in the tray: slot s holds piece `order[s]` (pieces are numbered row by row) */
  order: number[]
  ghost: Ghost
}

/** Pieces per level: cols × rows */
export const PUZZLE_GRID: Record<number, { cols: number; rows: number }> = {
  1: { cols: 2, rows: 1 },
  2: { cols: 2, rows: 2 },
  3: { cols: 3, rows: 2 },
  4: { cols: 3, rows: 3 },
}

export const MAX_SAME_CATEGORY = 2

export const say = {
  start: (lang: LittleLang) => (lang === 'ro' ? 'Hai să facem puzzle-ul! Pune fiecare piesă la locul ei.' : "Let's build the puzzle! Put each piece in its place."),
  /** "Este o vacă!" */
  done: (s: SceneDef, lang: LittleLang) => (lang === 'ro' ? `Este ${s.name.ro.phrase}!` : `It is ${s.name.en.phrase}!`),
}

/** The outline of the full picture on the board: always for the little ones, fading, then gone for the biggest puzzle */
export function ghostFor(level: number, age: LittleAge): Ghost {
  if (age === '3-4') return 'full'
  return level <= 2 ? 'full' : level === 3 ? 'faint' : 'none'
}

/** Five different pictures, at most MAX_SAME_CATEGORY of one kind */
function pickScenes(rng: Rng): SceneDef[] {
  const out: SceneDef[] = []
  const count = new Map<SceneCategory, number>()
  for (const s of shuffle(rng, SCENES)) {
    if ((count.get(s.category) ?? 0) >= MAX_SAME_CATEGORY) continue
    out.push(s)
    count.set(s.category, (count.get(s.category) ?? 0) + 1)
    if (out.length === ROUND_TASKS) break
  }
  return out
}

/** Pieces in a random tray order that is never the board order */
function trayOrder(rng: Rng, n: number): number[] {
  const ids = Array.from({ length: n }, (_, i) => i)
  let order = shuffle(rng, ids)
  if (n > 1 && order.every((v, i) => v === i)) order = [...order.slice(1), order[0]]
  return order
}

export function makeRound({ level, age, lang, seed }: LittleRoundInput): PuzzleTask[] {
  const rng = mulberry32(seed + level * 104729)
  const { cols, rows } = PUZZLE_GRID[level] ?? PUZZLE_GRID[1]
  return pickScenes(rng).map((s, i) => ({
    id: `t${i}`,
    kind: 'puzzle',
    scene: s.id,
    cols,
    rows,
    order: trayOrder(rng, cols * rows),
    ghost: ghostFor(level, age),
    instruction: { say: say.start(lang), word: capitalize(s.name[lang].word), picture: { kind: 'emoji', emoji: s.emoji } },
  }))
}
