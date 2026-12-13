/**
 * "Puzzle cu imagini" ('puzzle'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts), the
 * pictures are our own SVG scenes cut into pieces in code (scenes.tsx, layout.ts); PuzzleBoard draws and drags.
 */
import { useTaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import PuzzleBoard from './PuzzleBoard'
import { makeRound, type PuzzleTask } from './generator'

function TaskView({ task, kit, onDone }: LittleTaskProps<PuzzleTask>) {
  const fb = useTaskFeedback(kit, onDone)
  return <PuzzleBoard task={task} kit={kit} fb={fb} />
}

const game: LittleGameModule<PuzzleTask> = { makeRound, TaskView }
export default game
