/**
 * "Ce urmează?" ('patterns'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts); this file
 * draws one task: the row of cells with a ❓, and the choices below. The child TAPS a choice, or DRAGS it onto the ❓.
 */
import { useState, type CSSProperties } from 'react'
import { Emoji, ShapeSvg } from '../../art'
import { useDragDrop } from '../../drag'
import { answerClass } from '../../LittleFeedback'
import { useTaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import { makeRound, nameOf, say, type PatternTask, type Sym } from './generator'

const INK = '#3A3A3A'

/** n dots in a 3 × 3 grid, filled from the bottom row up: 1, 2, 3 … look like they are growing */
function GrowDots({ n, size }: { n: number; size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <rect x="4" y="4" width="92" height="92" rx="16" fill="#FFFFFF" stroke={INK} strokeWidth={3} />
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={24 + (i % 3) * 26} cy={76 - Math.floor(i / 3) * 26} r={10.5} fill="#5C6BC0" stroke={INK} strokeWidth={1.5} />
      ))}
    </svg>
  )
}

export function SymView({ sym, size }: { sym: Sym; size: number }) {
  const d = sym.draw
  switch (d.kind) {
    case 'color':
      return <ShapeSvg shape="circle" color={d.color} size={size} />
    case 'shape':
      return <ShapeSvg shape={d.shape} color={d.color} size={size} />
    case 'thing':
      return <Emoji emoji={d.emoji} size={size * 0.8} />
    case 'grow':
      return <GrowDots n={d.n} size={size} />
  }
}

function TaskView({ task, kit, onDone }: LittleTaskProps<PatternTask>) {
  const fb = useTaskFeedback(kit, onDone)
  const [picked, setPicked] = useState<string | null>(null)
  const { lang } = kit
  const solved = fb.state.solved

  const choose = (opt: Sym) => {
    if (solved) return
    if (opt.key === task.answer.key) {
      setPicked(opt.key)
      fb.right(say.whole(task.cells, lang))
    } else {
      fb.wrong(opt.key, say.option(opt, lang))
    }
  }
  const dnd = useDragDrop({
    onDrop: (id, zone) => {
      const opt = task.options.find((o) => o.key === id)
      if (opt && zone === 'slot') choose(opt)
    },
    disabled: () => solved,
  })

  /* cells share the row: bigger when there are few */
  const cellSize = task.cells.length <= 4 ? 64 : 48
  const slotOver = dnd.dragging?.over === 'slot'
  const optSize = task.options.length > 2 ? 72 : 88

  return (
    <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-8" data-testid={`pat-${task.kind}`} data-unit={task.unit}>
      <div className="flex w-full items-center justify-center gap-1 rounded-3xl bg-white/70 px-2 py-4 shadow-sm" role="img" aria-label={task.instruction.say} data-testid="pat-row">
        {task.cells.map((c, i) =>
          i === task.hole ? (
            <div
              key="slot"
              ref={dnd.zoneRef('slot')}
              data-testid="pat-slot"
              data-solved={solved ? 'true' : undefined}
              style={{ width: cellSize + 8, height: cellSize + 8 } as CSSProperties}
              className={`flex shrink-0 items-center justify-center rounded-2xl border-4 border-dashed ${
                solved ? 'little-pop border-transparent' : slotOver ? 'scale-110 border-ludiko-purple bg-ludiko-yellow' : 'border-ludiko-purple/60 bg-white'
              }`}
            >
              {solved ? <SymView sym={task.answer} size={cellSize} /> : <Emoji emoji="❓" size={cellSize * 0.6} />}
            </div>
          ) : (
            <div key={i} data-testid="pat-cell" data-name={c.name.ro} className="flex shrink-0 items-center justify-center" style={{ width: cellSize, height: cellSize }}>
              <SymView sym={c} size={cellSize} />
            </div>
          ),
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3" data-testid="pat-options">
        {task.options.map((o) => {
          const right = o.key === task.answer.key
          const wiggle = fb.wiggles(o.key)
          const used = picked === o.key
          return (
            <button
              key={`${o.key}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={nameOf(o, lang)}
              data-testid={`choice-${o.key}`}
              data-right={right ? 'true' : undefined}
              disabled={solved && !right}
              {...dnd.itemProps(o.key)}
              style={dnd.itemStyle(o.key)}
              onClick={() => {
                if (dnd.wasDrag()) return
                choose(o)
              }}
              className={`little-drag flex min-h-[96px] min-w-[96px] items-center justify-center rounded-3xl bg-white p-2 shadow-md disabled:opacity-40 ${answerClass(fb, o.key, right)} ${used ? 'invisible' : ''}`}
            >
              <SymView sym={o} size={optSize} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

const game: LittleGameModule<PatternTask> = { makeRound, TaskView }
export default game
