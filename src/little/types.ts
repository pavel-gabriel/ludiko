/**
 * "Cei mici" (3–6 ani): THE contract every little-kids game is built on. Read docs/LITTLE.md first.
 *
 * A game is ONE folder `src/little/games/<id>/` whose `index.ts(x)` default-exports a `LittleGameModule`, plus ONE
 * entry in `src/little/registry.ts` (a `LittleGameDef`). The shared runner (`LittleGamePage`) does everything else:
 * the shell (hold-to-exit, 🔊 replay, stars instead of numbers, no timer), the spoken instruction when a task
 * appears, the round of `ROUND_TASKS` tasks, the adaptive level, the celebration + sticker, local progress and the
 * anonymous `game_end` usage record.
 *
 * Rules for every game (docs/LITTLE.md "UX rules"): voice first, nothing to read, touch targets ≥ 64 px, no timer,
 * gentle feedback (no buzzer, unlimited tries, a hint after 2 wrong tries), works at 360×740 portrait and on tablets.
 *
 * This file has no runtime imports except React types, so any module (tests, telemetry parity checks) can use it.
 */
import type { ComponentType } from 'react'

/* ------------------------------------------------------------------ ids */

/**
 * Every planned game. Wave 1 ships 'colors-shapes' and 'counting'; the others are registered as "coming soon"
 * (hidden) until their folder exists. Ids are public (they go to the usage stats as the game type and appear in the
 * route `/mici/:game`): lowercase, at most 16 characters, letters and "-" only.
 */
export const LITTLE_GAME_IDS = [
  'colors-shapes',
  'counting',
  'matching',
  'puzzle',
  'patterns',
  'compare',
  'sounds-letters',
  'tracing',
  'montessori',
] as const
export type LittleGameId = (typeof LITTLE_GAME_IDS)[number]

export const isLittleGameId = (v: unknown): v is LittleGameId => (LITTLE_GAME_IDS as readonly unknown[]).includes(v)

/** Age bands. A kinder profile starts at '3-4'; the parent can switch on the /mici home. School grades use '5-6'. */
export const LITTLE_AGES = ['3-4', '5-6'] as const
export type LittleAge = (typeof LITTLE_AGES)[number]

export type LittleLang = 'ro' | 'en'

/** A text in both app languages (Romanian first) */
export interface LittleText {
  ro: string
  en: string
}

/* ------------------------------------------------------------------ pictures (instructions without reading) */

/** The basic shapes of src/little/art.tsx */
export type ShapeId = 'circle' | 'square' | 'triangle' | 'rectangle' | 'star' | 'heart' | 'oval' | 'rhombus'
/** The 8 play colours plus white/black (kept for later games) */
export type ColorId = 'red' | 'yellow' | 'blue' | 'green' | 'orange' | 'purple' | 'pink' | 'brown' | 'white' | 'black'
/** Colourable toys drawn in src/little/art.tsx */
export type ToyId = 'balloon' | 'ball' | 'block' | 'flower' | 'fish' | 'car' | 'tshirt'

/**
 * What the instruction looks like as a picture. Shown small next to the 🔊 button while the voice speaks, and big
 * (with the word) when sound is off or the device has no voice.
 */
export type LittlePicture =
  | { kind: 'emoji'; emoji: string; count?: number }
  | { kind: 'shape'; shape: ShapeId; color?: ColorId }
  | { kind: 'toy'; toy: ToyId; color: ColorId }
  | { kind: 'color'; color: ColorId }
  | { kind: 'number'; n: number }
  | { kind: 'none' }

export interface LittleInstruction {
  /** Spoken when the task appears and on 🔊 (full sentence, e.g. "Arată-mi balonul roșu!") */
  say: string
  /** One or two words shown under the picture when the voice is off (e.g. "roșu", "3", "steaua") */
  word: string
  picture: LittlePicture
}

/* ------------------------------------------------------------------ tasks and rounds */

/** One task of a round. Games extend it with their own fields (a discriminated `kind` is recommended). */
export interface LittleTask {
  /** Unique inside the round (React key) */
  id: string
  kind: string
  instruction: LittleInstruction
}

/** Tasks per round (the stars in the top bar) */
export const ROUND_TASKS = 5

export interface LittleRoundInput {
  /** One of the game's levels for this age (see `levelsFor` in adaptive.ts) */
  level: number
  age: LittleAge
  lang: LittleLang
  /** Same seed + same input = same round (generators are pure; tests run many seeds) */
  seed: number
}

/** How one task went. There is no "failed": every task ends with the right answer, after any number of tries. */
export interface LittleTaskResult {
  /** Right at the first try (drives the adaptive level) */
  firstTry: boolean
  /** Wrong taps/drops before the right one (the hint shows from HINT_AFTER_WRONG) */
  wrongTries: number
}

/* ------------------------------------------------------------------ what the runner gives a task */

/** Voice and sounds, already following Settings (see docs/LITTLE.md "Sound and voice") */
export interface LittleKit {
  lang: LittleLang
  /** Speak now, because the child asked (🔊) or the game must say it. Works even when sound effects are off. */
  say: (text: string) => void
  /** Speak because something was tapped (a number, a colour, a shape): silent when sound is off */
  sayTap: (text: string) => void
  /** Sound is on in Settings AND the device has a voice: instructions are spoken automatically */
  voiceOn: boolean
  reducedMotion: boolean
  /** Happy sound for a right answer (there is deliberately no "wrong" sound) */
  playRight: () => void
}

export interface LittleTaskProps<T extends LittleTask = LittleTask> {
  task: T
  age: LittleAge
  kit: LittleKit
  /** Call once, when the task is solved; the runner moves on (or celebrates the round) */
  onDone: (result: LittleTaskResult) => void
}

/** What `src/little/games/<id>/index.ts` default-exports */
export interface LittleGameModule<T extends LittleTask = LittleTask> {
  /** Pure and seeded: ROUND_TASKS tasks for the level/age/language */
  makeRound: (input: LittleRoundInput) => T[]
  /** Draws one task inside the shell's play area (the runner remounts it for every task) */
  TaskView: ComponentType<LittleTaskProps<T>>
}

/* ------------------------------------------------------------------ the registry entry */

export interface LittleLevelDef {
  /** 1-based, increasing difficulty */
  level: number
  ages: readonly LittleAge[]
  /** What the level practises, for parents and docs (not shown to the child) */
  about: LittleText
}

export type LittleTone = 'pink' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange'

export interface LittleGameDef {
  id: LittleGameId
  /** The card picture on /mici (an emoji, or a combination of two) */
  emoji: string
  tone: LittleTone
  title: LittleText
  /** Spoken when the game opens, before the first instruction ("Hai să ne jucăm cu culori și forme!") */
  intro: LittleText
  ages: readonly LittleAge[]
  /** Ordered by difficulty; every age in `ages` must have at least one level */
  levels: readonly LittleLevelDef[]
  /** false = "coming soon": registered so the id is reserved, hidden from every screen */
  ready: boolean
  /** Lazy module (own chunk). null while the game is not built yet. */
  load: (() => Promise<{ default: LittleGameModule<any> }>) | null // eslint-disable-line @typescript-eslint/no-explicit-any
}

/* ------------------------------------------------------------------ progress (this device only) */

/** Progress of one game */
export interface LittleGameProgress {
  /** The level the next round starts at */
  level: number
  /** Highest level reached */
  best: number
  rounds: number
  /** Tasks solved at the first try, in total */
  stars: number
  /** epoch ms */
  lastPlayed: number
}

/**
 * Stored in localStorage `ludiko-little-<profileId>` (or `ludiko-little-device` without a profile). Never synced,
 * never sent (docs/PRIVACY_DATA_MAP.md D21).
 */
export interface LittleProgress {
  v: 1
  /** Chosen on /mici by the parent; absent = derived from the profile (kinder → '3-4', school → '5-6') */
  age?: LittleAge
  games: Partial<Record<LittleGameId, LittleGameProgress>>
  /** Stickers collected (emoji), oldest first, unique */
  stickers: string[]
}

/** One finished round, as the runner hands it to `recordRound` */
export interface LittleRoundResult {
  gameId: LittleGameId
  level: number
  age: LittleAge
  results: LittleTaskResult[]
  at: number
}
