/**
 * "Activități Montessori" ('montessori', "inspirate din Montessori"): the game module (docs/LITTLE.md). The round
 * generator is pure (generator.ts). Calm, wood-like colours, slower motion, and the "control of error" built into the
 * material: the child sees by the shape of the tower, the stair or the row of shades that the order is not right.
 */
import { useTaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import { makeRound, WOOD, type MontessoriTask } from './generator'
import { Pairs } from './Pairs'
import { Rods, Shades, Tower } from './Ordering'
import { Sounds } from './Sounds'
import { Spindles } from './Spindles'
import './montessori.css'

function TaskView({ task, kit, onDone }: LittleTaskProps<MontessoriTask>) {
  const fb = useTaskFeedback(kit, onDone)
  const work = (() => {
    switch (task.kind) {
      case 'tower':
        return <Tower task={task} kit={kit} fb={fb} />
      case 'rods':
        return <Rods task={task} kit={kit} fb={fb} />
      case 'shades':
        return <Shades task={task} kit={kit} fb={fb} />
      case 'pairs':
        return <Pairs task={task} kit={kit} fb={fb} />
      case 'spindles':
        return <Spindles task={task} kit={kit} fb={fb} />
      case 'sounds':
        return <Sounds task={task} kit={kit} fb={fb} />
    }
  })()
  return (
    <div className="flex w-full max-w-2xl flex-1 flex-col items-center rounded-3xl border-2 p-3" style={{ background: WOOD.mat, borderColor: WOOD.matEdge }} data-testid={`mont-${task.kind}-mat`}>
      {work}
    </div>
  )
}

const game: LittleGameModule<MontessoriTask> = { makeRound, TaskView }
export default game
