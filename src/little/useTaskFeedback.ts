import { useCallback, useEffect, useRef, useState } from 'react'
import {
  KIND_LINES,
  PRAISE_LINES,
  RIGHT_PAUSE_MS,
  initialTries,
  lineAt,
  resultOf,
  rightTry,
  wrongTry,
  type TriesState,
} from './feedback'
import type { LittleKit, LittleTaskResult } from './types'

export interface TaskFeedback {
  state: TriesState
  /** The right answer: happy sound, praise (+ `extra`, e.g. "Mingea este roșie."), then `onDone` after a short pause */
  right: (extra?: string) => void
  /** A wrong answer on `id`: it wiggles, a kind line is said (after `extra`, e.g. "Acesta e verde."). No sound effect. */
  wrong: (id: string, extra?: string) => void
  /** Does `id` wiggle now? */
  wiggles: (id: string) => boolean
}

/**
 * The per-task feedback every little game uses (the gentle rules live in feedback.ts). Speech goes through the kit,
 * so it follows the sound switch; the praise sound is `kit.playRight` (there is no wrong sound).
 */
export function useTaskFeedback(kit: LittleKit, onDone: (r: LittleTaskResult) => void): TaskFeedback {
  const [state, setState] = useState<TriesState>(initialTries)
  const ref = useRef(state)
  ref.current = state
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const turns = useRef(0)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const right = useCallback(
    (extra?: string) => {
      if (ref.current.solved) return
      const next = rightTry(ref.current)
      ref.current = next
      setState(next)
      kit.playRight()
      const praise = lineAt(PRAISE_LINES[kit.lang], Math.floor(Math.random() * 5))
      kit.sayTap(extra ? `${praise} ${extra}` : praise)
      const result = resultOf(next)
      timer.current = setTimeout(() => onDone(result), RIGHT_PAUSE_MS)
    },
    [kit, onDone],
  )

  const wrong = useCallback(
    (id: string, extra?: string) => {
      if (ref.current.solved) return
      const next = wrongTry(ref.current, id)
      ref.current = next
      setState(next)
      const line = lineAt(KIND_LINES[kit.lang], turns.current++)
      kit.sayTap(extra ? `${extra} ${line}` : line)
    },
    [kit],
  )

  const wiggles = useCallback((id: string) => state.wiggle === id, [state.wiggle])

  return { state, right, wrong, wiggles }
}
