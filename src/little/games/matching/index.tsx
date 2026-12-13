/**
 * "Potriviri și perechi" ('matching'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts);
 * this file draws one task: "Cine face mu?" (tap), pairs by drag (mother–baby, shadow, things that go together)
 * and a gentle memory game.
 */
import { Emoji } from '../../art'
import BigChoice from '../../ui/BigChoice'
import { useTaskFeedback, type TaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import MemoryBoard from './MemoryBoard'
import PairBoard from './PairBoard'
import { makeRound, type MatchingTask, type SoundTask } from './generator'

function Sound({ task, fb }: { task: SoundTask; fb: TaskFeedback }) {
  return (
    <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6" data-testid="sound">
      <div className="flex flex-wrap justify-center gap-4" data-testid="sound-options">
        {task.options.map((o) => {
          const right = o.id === task.answer
          return (
            <BigChoice key={o.id} id={o.id} label={o.name} isRight={right} fb={fb} onTap={() => (right ? fb.right(o.says) : fb.wrong(o.id, o.says))}>
              <Emoji emoji={o.emoji} size={72} />
            </BigChoice>
          )
        })}
      </div>
    </div>
  )
}

function TaskView({ task, kit, onDone }: LittleTaskProps<MatchingTask>) {
  const fb = useTaskFeedback(kit, onDone)
  switch (task.kind) {
    case 'sound':
      return <Sound task={task} fb={fb} />
    case 'pairs':
      return <PairBoard task={task} kit={kit} fb={fb} />
    case 'memory':
      return <MemoryBoard task={task} kit={kit} onDone={onDone} />
  }
}

const game: LittleGameModule<MatchingTask> = { makeRound, TaskView }
export default game
