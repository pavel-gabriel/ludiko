import type { ReactNode } from 'react'
import { answerClass } from '../LittleFeedback'
import type { TaskFeedback } from '../useTaskFeedback'

/**
 * One big tappable answer (≥ 96 px, a real <button>): wiggles after a wrong tap on it, glows when it is the right one
 * and the hint is on. Shared by every "tap the one you hear" task.
 */
export default function BigChoice({
  id,
  label,
  isRight,
  fb,
  onTap,
  children,
  size = 'lg',
}: {
  id: string
  /** Accessible name ("balonul roșu"); the child hears it instead of reading */
  label: string
  isRight: boolean
  fb: TaskFeedback
  onTap: () => void
  children: ReactNode
  size?: 'md' | 'lg'
}) {
  const box = size === 'lg' ? 'min-h-[112px] min-w-[112px] p-2' : 'min-h-[88px] min-w-[88px] p-1.5'
  return (
    <button
      key={`${id}-${fb.wiggles(id) ? fb.state.wiggleKey : 0}`}
      type="button"
      aria-label={label}
      data-testid={`choice-${id}`}
      data-right={isRight ? 'true' : undefined}
      disabled={fb.state.solved && !isRight}
      onClick={onTap}
      className={`flex items-center justify-center rounded-3xl bg-white shadow-md transition-transform active:scale-95 disabled:opacity-40 ${box} ${answerClass(fb, id, isRight)}`}
    >
      {children}
    </button>
  )
}
