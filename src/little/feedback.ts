/**
 * Gentle feedback for 3–6 year olds (docs/LITTLE.md "Feedback"). Pure state + the kind words; the React side is
 * `useTaskFeedback.ts` (per task) and `LittleFeedback.tsx` (stars, wiggle, hint glow, celebration).
 *
 *  - right: happy sound + a short praise + a small "pop" animation, then the next task
 *  - wrong: NO buzzer and no sound effect at all; the tapped thing wiggles softly; a kind spoken line
 *  - unlimited tries; from HINT_AFTER_WRONG wrong tries on, the right answer glows/pulses
 *  - every round ends with a celebration and a sticker
 */
import type { LittleLang, LittleTaskResult } from './types'

/** The right answer starts to glow after this many wrong tries in the same task */
export const HINT_AFTER_WRONG = 2

/** What a wrong answer and a right answer sound like. `wrong` is null ON PURPOSE: never a buzzer. */
export const FEEDBACK_SOUNDS = { right: 'correct', wrong: null, round: 'finish' } as const

/** ms the praise animation plays before the next task appears */
export const RIGHT_PAUSE_MS = 1100

export interface TriesState {
  wrong: number
  /** id of the thing that wiggles right now (null = none) */
  wiggle: string | null
  /** increases on every wrong try, so the same thing can wiggle twice in a row (React key) */
  wiggleKey: number
  /** the right answer glows */
  hint: boolean
  solved: boolean
}

export const initialTries = (): TriesState => ({ wrong: 0, wiggle: null, wiggleKey: 0, hint: false, solved: false })

/** A wrong tap/drop on `targetId` */
export function wrongTry(s: TriesState, targetId: string): TriesState {
  if (s.solved) return s
  const wrong = s.wrong + 1
  return { ...s, wrong, wiggle: targetId, wiggleKey: s.wiggleKey + 1, hint: wrong >= HINT_AFTER_WRONG }
}

/** The right answer */
export function rightTry(s: TriesState): TriesState {
  return s.solved ? s : { ...s, solved: true, wiggle: null }
}

export const resultOf = (s: TriesState): LittleTaskResult => ({ firstTry: s.wrong === 0, wrongTries: s.wrong })

/* ------------------------------------------------------------------ words */

/** Said after a wrong try: kind, never "greșit" / "wrong" */
export const KIND_LINES: Record<LittleLang, readonly string[]> = {
  ro: ['Hai să mai încercăm!', 'Aproape! Mai încearcă o dată.', 'Mai uită-te o dată, poți!', 'Hai, încă o încercare!'],
  en: ["Let's try again!", 'Almost! Try once more.', 'Look again, you can do it!', 'One more try!'],
}

/** Said after a right answer */
export const PRAISE_LINES: Record<LittleLang, readonly string[]> = {
  ro: ['Bravo!', 'Super!', 'Foarte bine!', 'Ai reușit!', 'Grozav!'],
  en: ['Well done!', 'Super!', 'Very good!', 'You did it!', 'Great!'],
}

/** Said when a round ends */
export const ROUND_LINES: Record<LittleLang, readonly string[]> = {
  ro: ['Bravo! Ai terminat! Uite un autocolant pentru tine!', 'Super! Ai câștigat un autocolant!'],
  en: ['Well done! You finished! Here is a sticker for you!', 'Super! You won a sticker!'],
}

/** Line `i` of a list (cycles) */
export const lineAt = (list: readonly string[], i: number): string => list[((i % list.length) + list.length) % list.length]

/** Words that must never be said or shown to the child after a wrong try (tests check every line) */
export const NEVER_SAY = ['greșit', 'gresit', 'nu e bine', 'wrong', 'bad', 'incorrect', 'eșuat', 'failed']
