/**
 * "Numărăm cu degețelul" ('counting'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts);
 * this file only draws one task.
 */
import { useEffect, useRef, useState } from 'react'
import { countWord, quantity, thereAre } from '../../agreement'
import { BasketSvg, DotCard, Emoji } from '../../art'
import { answerClass } from '../../LittleFeedback'
import BigChoice from '../../ui/BigChoice'
import { useTaskFeedback, type TaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleKit, LittleTaskProps } from '../../types'
import type { Thing } from '../../lexicon'
import { makeRound, say, type CountTapTask, type CountingTask, type DigitTask, type DotsTask, type MoreTask, type ShowMeTask } from './generator'

const OBJ = 'relative flex h-16 w-16 items-center justify-center rounded-2xl bg-white shadow active:scale-95'

/**
 * Things to count by touch: each first tap gives the thing its number (a badge) and says it aloud ("unu, doi, trei…");
 * tapping a counted thing says its number again. `onAll` fires once every thing has been counted.
 */
function CountableGroup({ thing, n, kit, onAll, testId }: { thing: Thing; n: number; kit: LittleKit; onAll?: () => void; testId?: string }) {
  const [order, setOrder] = useState<number[]>([])
  const fired = useRef(false)
  const tap = (i: number) => {
    const at = order.indexOf(i)
    if (at >= 0) {
      kit.sayTap(countWord(at + 1, kit.lang))
      return
    }
    const next = [...order, i]
    setOrder(next)
    kit.sayTap(countWord(next.length, kit.lang))
    if (next.length === n && onAll && !fired.current) {
      fired.current = true
      onAll()
    }
  }
  return (
    <div className="flex max-w-md flex-wrap justify-center gap-2" data-testid={testId}>
      {Array.from({ length: n }, (_, i) => {
        const k = order.indexOf(i)
        return (
          <button key={i} type="button" className={OBJ} aria-label={k >= 0 ? countWord(k + 1, kit.lang) : thing[kit.lang].sg} data-testid={`count-obj-${i}`} onClick={() => tap(i)}>
            <Emoji emoji={thing.emoji} size={42} />
            {k >= 0 && (
              <span className="little-pop absolute -right-1 -top-1 flex h-7 min-w-7 items-center justify-center rounded-full bg-ludiko-purple px-1 text-base font-extrabold text-white shadow" aria-hidden="true">
                {k + 1}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

function CountTap({ task, kit, fb }: { task: CountTapTask; kit: LittleKit; fb: TaskFeedback }) {
  const [done, setDone] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="count-tap">
      <CountableGroup
        thing={task.thing}
        n={task.n}
        kit={kit}
        testId="count-group"
        onAll={() => {
          setDone(true)
          /* let the last number be heard, then the praise and "Sunt cinci mere." */
          timer.current = setTimeout(() => fb.right(thereAre(task.n, task.thing, kit.lang)), 700)
        }}
      />
      <div className="flex h-28 items-center justify-center" aria-live="polite">
        {done && (
          <span className="little-appear text-8xl font-extrabold text-ludiko-purple" data-testid="count-total">
            {task.n}
          </span>
        )}
      </div>
    </div>
  )
}

function ShowMe({ task, kit, fb }: { task: ShowMeTask; kit: LittleKit; fb: TaskFeedback }) {
  const [inBasket, setInBasket] = useState<number[]>([])
  const move = (i: number) => {
    if (fb.state.solved) return
    const next = inBasket.includes(i) ? inBasket.filter((x) => x !== i) : [...inBasket, i]
    setInBasket(next)
    kit.sayTap(countWord(next.length, kit.lang))
  }
  const check = () => {
    const k = inBasket.length
    if (k === task.target) fb.right(thereAre(k, task.thing, kit.lang))
    else fb.wrong('done', k > 0 ? thereAre(k, task.thing, kit.lang) : undefined)
  }
  const outside = Array.from({ length: task.pool }, (_, i) => i).filter((i) => !inBasket.includes(i))
  const label = (i: number) => `${task.thing[kit.lang].sg} ${i + 1}`
  return (
    <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-between gap-3" data-testid="show-me">
      <div className="flex min-h-[144px] w-full flex-wrap content-center justify-center gap-2 rounded-3xl bg-white/50 p-2" data-testid="show-me-pool">
        {outside.map((i) => (
          <button key={i} type="button" className={OBJ} aria-label={label(i)} data-testid={`pool-${i}`} onClick={() => move(i)}>
            <Emoji emoji={task.thing.emoji} size={42} />
          </button>
        ))}
      </div>
      <div className="flex w-full items-end justify-center gap-4">
        <div className="flex flex-col items-center" data-testid="show-me-basket" data-count={inBasket.length}>
          <div className={`flex min-h-[72px] max-w-[260px] flex-wrap justify-center gap-1 rounded-2xl p-1 ${fb.state.hint ? 'little-hint' : ''}`}>
            {inBasket.map((i) => (
              <button key={i} type="button" className={OBJ} aria-label={label(i)} data-testid={`basket-${i}`} onClick={() => move(i)}>
                <Emoji emoji={task.thing.emoji} size={42} />
              </button>
            ))}
            {/* the hint: as many empty places as wanted */}
            {fb.state.hint &&
              Array.from({ length: Math.max(0, task.target - inBasket.length) }, (_, k) => (
                <span key={`slot${k}`} aria-hidden="true" className="h-16 w-16 rounded-2xl border-4 border-dashed border-ludiko-purple/50" />
              ))}
          </div>
          <BasketSvg size={150} />
        </div>
        <button
          key={`done-${fb.wiggles('done') ? fb.state.wiggleKey : 0}`}
          type="button"
          aria-label={kit.lang === 'ro' ? 'Gata' : 'Done'}
          data-testid="show-me-done"
          onClick={check}
          className={`mb-4 flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-ludiko-green text-4xl shadow-lg active:scale-95 ${answerClass(fb, 'done', false)}`}
        >
          <span aria-hidden="true">✔️</span>
        </button>
      </div>
    </div>
  )
}

/** A group of things drawn in a box, as one big button (for "Unde sunt mai multe?") */
function GroupButton({ id, thing, n, kit, fb, isRight, onTap }: { id: string; thing: Thing; n: number; kit: LittleKit; fb: TaskFeedback; isRight: boolean; onTap: () => void }) {
  return (
    <button
      key={`${id}-${fb.wiggles(id) ? fb.state.wiggleKey : 0}`}
      type="button"
      aria-label={quantity(n, thing, kit.lang)}
      data-testid={`group-${id}`}
      data-right={isRight ? 'true' : undefined}
      onClick={onTap}
      className={`flex min-h-[180px] flex-1 flex-wrap content-center items-center justify-center gap-1 rounded-3xl bg-white p-2 shadow-md active:scale-[0.98] ${answerClass(fb, id, isRight)}`}
    >
      {Array.from({ length: n }, (_, i) => (
        <Emoji key={i} emoji={thing.emoji} size={36} />
      ))}
    </button>
  )
}

function More({ task, kit, fb }: { task: MoreTask; kit: LittleKit; fb: TaskFeedback }) {
  const rightSide = task.left > task.right ? 'left' : 'right'
  const tap = (side: 'left' | 'right') => {
    const n = side === 'left' ? task.left : task.right
    if (side === rightSide) fb.right(say.here(task.thing, n, kit.lang))
    else fb.wrong(side, say.here(task.thing, n, kit.lang))
  }
  return (
    <div className="flex w-full max-w-2xl flex-1 items-center gap-3" data-testid="more">
      <GroupButton id="left" thing={task.thing} n={task.left} kit={kit} fb={fb} isRight={rightSide === 'left'} onTap={() => tap('left')} />
      <GroupButton id="right" thing={task.thing} n={task.right} kit={kit} fb={fb} isRight={rightSide === 'right'} onTap={() => tap('right')} />
    </div>
  )
}

function Match({ task, kit, fb }: { task: DotsTask | DigitTask; kit: LittleKit; fb: TaskFeedback }) {
  const line = (k: number) => (task.kind === 'dots' ? say.dotCard(k, kit.lang) : say.digitCard(k, kit.lang))
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-5" data-testid={task.kind}>
      <CountableGroup thing={task.thing} n={task.n} kit={kit} testId="match-group" />
      <div className="flex flex-wrap justify-center gap-3">
        {task.options.map((k) => {
          const right = k === task.n
          const id = `opt${k}`
          return (
            <BigChoice key={k} id={id} label={countWord(k, kit.lang)} isRight={right} fb={fb} size="md" onTap={() => (right ? fb.right(line(k)) : fb.wrong(id, line(k)))}>
              {task.kind === 'dots' ? <DotCard n={k} size={84} /> : <span className="px-3 text-6xl font-extrabold text-ludiko-text">{k}</span>}
            </BigChoice>
          )
        })}
      </div>
    </div>
  )
}

function TaskView({ task, kit, onDone }: LittleTaskProps<CountingTask>) {
  const fb = useTaskFeedback(kit, onDone)
  switch (task.kind) {
    case 'count-tap':
      return <CountTap task={task} kit={kit} fb={fb} />
    case 'show-me':
      return <ShowMe task={task} kit={kit} fb={fb} />
    case 'more':
      return <More task={task} kit={kit} fb={fb} />
    case 'dots':
    case 'digit':
      return <Match task={task} kit={kit} fb={fb} />
  }
}

const game: LittleGameModule<CountingTask> = { makeRound, TaskView }
export default game
