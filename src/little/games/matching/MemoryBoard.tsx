import { useEffect, useRef, useState } from 'react'
import { Emoji } from '../../art'
import { PRAISE_LINES, RIGHT_PAUSE_MS, lineAt } from '../../feedback'
import type { LittleKit, LittleTaskResult } from '../../types'
import type { MemoryTask } from './generator'

/** ms two different cards stay face up before they turn back (long enough for a small child to look) */
export const FLIP_BACK_MS = 1300

/** More turned-over pairs than this per board counts as "not at the first try" (drives the adaptive level only) */
export const mistakesAllowed = (pairs: number): number => pairs

/** After this many mix-ups a pair whose two cards were both seen glows (a gentle reminder) */
export const HINT_AFTER_MISMATCHES = 3

const cols = (cards: number): number => (cards <= 4 ? 2 : cards <= 6 ? 3 : 4)

/**
 * A gentle memory game: face-down cards, turn two. A pair stays face up and says its name; two different cards turn
 * back after a moment. NO timer, NO move counter, no "wrong" word or sound. The mix-ups are only counted silently for the
 * adaptive level; after a few, a pair whose cards were both seen glows.
 */
export default function MemoryBoard({ task, kit, onDone }: { task: MemoryTask; kit: LittleKit; onDone: (r: LittleTaskResult) => void }) {
  const [up, setUp] = useState<number[]>([])
  const [matched, setMatched] = useState<string[]>([])
  const [seen, setSeen] = useState<number[]>([])
  const [mix, setMix] = useState(0)
  const [busy, setBusy] = useState(false)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms))
  }

  const flip = (i: number) => {
    const card = task.cards[i]
    if (busy || up.includes(i) || matched.includes(card.pair)) return
    kit.sayTap(card.name)
    const now = [...up, i]
    setUp(now)
    if (!seen.includes(i)) setSeen([...seen, i])
    if (now.length < 2) return
    const [a, b] = now.map((k) => task.cards[k])
    if (a.pair === b.pair) {
      const all = [...matched, a.pair]
      setMatched(all)
      setUp([])
      kit.playRight()
      if (all.length === task.pairs) {
        kit.sayTap(`${lineAt(PRAISE_LINES[kit.lang], Math.floor(Math.random() * 5))}`)
        setBusy(true)
        later(() => onDone({ firstTry: mix <= mistakesAllowed(task.pairs), wrongTries: mix }), RIGHT_PAUSE_MS)
      }
    } else {
      setMix(mix + 1)
      setBusy(true)
      later(() => {
        setUp([])
        setBusy(false)
      }, FLIP_BACK_MS)
    }
  }

  /* a pair both of whose cards were seen, not made yet */
  const hintPair =
    mix >= HINT_AFTER_MISMATCHES
      ? [...new Set(task.cards.map((c) => c.pair))].find((p) => !matched.includes(p) && task.cards.every((c, i) => c.pair !== p || seen.includes(i)))
      : undefined

  const c = cols(task.cards.length)
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center" data-testid="memory" data-pairs={task.pairs}>
      <div className="grid w-full gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${c}, minmax(0, 1fr))`, maxWidth: c === 2 ? 260 : c === 3 ? 360 : 440 }}>
        {task.cards.map((card, i) => {
          const face = up.includes(i) || matched.includes(card.pair)
          const hint = !face && hintPair === card.pair
          return (
            <button
              key={card.id}
              type="button"
              aria-label={face ? card.name : kit.lang === 'ro' ? 'carte întoarsă' : 'face-down card'}
              data-testid={`card-${i}`}
              data-pair={card.pair}
              data-face={face ? 'up' : 'down'}
              onClick={() => flip(i)}
              className="aspect-square min-h-[72px] w-full"
            >
              <span
                className={`flex h-full w-full items-center justify-center rounded-2xl shadow-md ${
                  face ? 'little-appear bg-white' : 'bg-gradient-to-br from-ludiko-purple to-fuchsia-500'
                } ${matched.includes(card.pair) ? 'ring-4 ring-ludiko-green' : ''} ${hint ? 'little-hint' : ''}`}
              >
                {face ? <Emoji emoji={card.emoji} size={c === 4 ? 44 : 60} /> : <span aria-hidden="true" className="text-3xl text-white/80">★</span>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
