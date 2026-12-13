/** "Cutia cu fuse": 10 compartments labelled 0–9; put the right number of spindles into the one asked for. */
import { useState } from 'react'
import { useDragDrop } from '../../drag'
import { answerClass } from '../../LittleFeedback'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import { WOOD, say, type SpindlesTask } from './generator'

const darker = 'rgba(60,40,20,0.6)'

/** A lathe-turned wooden spindle */
function Spindle({ h = 56, w = 14 }: { h?: number; w?: number }) {
  return (
    <svg width={w} height={h} viewBox="0 0 14 56" preserveAspectRatio="none" aria-hidden="true">
      <path d="M7 1 L11 11 Q13.5 28 11 45 L7 55 L3 45 Q0.5 28 3 11 Z" fill={WOOD.tones[0]} stroke={darker} strokeWidth={1.2} strokeLinejoin="round" />
      <path d="M7 4 V52" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.35} />
    </svg>
  )
}

export function Spindles({ task, kit, fb }: { task: SpindlesTask; kit: LittleKit; fb: TaskFeedback }) {
  const { lang } = kit
  const [inBox, setInBox] = useState(0)
  const [selected, setSelected] = useState(false)
  const left = task.pool - inBox

  /** a spindle goes to compartment `d`: only the asked-for one takes it (and never the zero) */
  const place = (d: number) => {
    if (fb.state.solved || left <= 0) return
    setSelected(false)
    if (d === task.target && task.target > 0) {
      setInBox(inBox + 1)
      kit.sayTap(String(inBox + 1))
    } else {
      fb.wrong(`box${d}`, d === 0 ? say.spindlesZeroTry(lang) : say.spindlesHere(d, lang))
    }
  }
  const takeBack = () => {
    if (fb.state.solved || inBox === 0) return
    setInBox(inBox - 1)
  }
  const check = () => {
    if (inBox === task.target) fb.right(task.target === 0 ? say.spindlesZero(lang) : say.spindlesDone(task.target, lang))
    else fb.wrong('done', say.spindlesNow(inBox, lang))
  }
  const dnd = useDragDrop({
    onDrop: (_item, zone) => {
      if (zone?.startsWith('box')) place(Number(zone.slice(3)))
    },
    disabled: () => left <= 0,
  })

  return (
    <div className="flex w-full max-w-md flex-1 flex-col items-center justify-between gap-3" data-testid="mont-spindles" data-target={task.target} data-count={inBox}>
      {/* the box: 10 compartments, 0–9 */}
      <div className="grid w-full grid-cols-5 gap-2 rounded-3xl p-2" style={{ background: WOOD.matEdge }} data-testid="mont-box">
        {Array.from({ length: 10 }, (_, d) => {
          const target = d === task.target
          const wiggle = fb.wiggles(`box${d}`)
          const hint = target && fb.state.hint && !fb.state.solved && task.target > 0
          return (
            <div key={d} ref={dnd.zoneRef(`box${d}`)}>
              <button
                key={`${d}-${wiggle ? fb.state.wiggleKey : 0}`}
                type="button"
                aria-label={lang === 'ro' ? `căsuța ${d}` : `box ${d}`}
                data-testid={`mont-box-${d}`}
                data-count={target ? inBox : 0}
                onClick={() => (selected ? place(d) : target && takeBack())}
                className={`mont-slow flex h-[92px] w-full flex-col items-center justify-between rounded-xl border-2 bg-[#FBF5E8] px-0.5 pb-1 pt-1 ${
                  dnd.dragging?.over === `box${d}` ? 'ring-4 ring-ludiko-yellow' : selected ? 'ring-2 ring-ludiko-purple/50' : ''
                } ${wiggle ? 'little-wiggle' : hint ? 'little-hint' : ''}`}
                style={{ borderColor: WOOD.ink }}
              >
                <span className="flex h-[52px] items-end justify-center gap-px">
                  {target && task.target > 0 && Array.from({ length: inBox }, (_, k) => <span key={k} className="mont-settle"><Spindle h={46} w={6} /></span>)}
                </span>
                <span className="text-3xl font-extrabold leading-none" style={{ color: WOOD.ink }}>
                  {d}
                </span>
              </button>
            </div>
          )
        })}
      </div>

      <div className="flex w-full items-end justify-center gap-4">
        {/* the spindles lying ready (a bundle): drag one into a compartment, or tap it and then the compartment */}
        <div className="flex min-h-[72px] flex-1 flex-wrap items-end justify-center gap-1 rounded-3xl bg-white/50 p-2" data-testid="mont-pool">
          {Array.from({ length: left }, (_, k) => {
            const id = `sp${k}`
            return (
              <button
                key={id}
                type="button"
                aria-label={lang === 'ro' ? 'fus' : 'spindle'}
                aria-pressed={k === 0 && selected}
                data-testid={`mont-spindle-${k}`}
                {...dnd.itemProps(id)}
                style={dnd.itemStyle(id)}
                onClick={() => {
                  if (dnd.wasDrag()) return
                  setSelected(!selected)
                }}
                className={`little-drag flex h-16 w-12 items-end justify-center rounded-xl ${k === 0 && selected ? 'bg-white ring-4 ring-ludiko-purple/70' : ''}`}
              >
                <Spindle />
              </button>
            )
          })}
        </div>
        <button
          key={`done-${fb.wiggles('done') ? fb.state.wiggleKey : 0}`}
          type="button"
          aria-label={lang === 'ro' ? 'Gata' : 'Done'}
          data-testid="mont-done"
          onClick={check}
          className={`mb-1 flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-ludiko-green text-4xl shadow-lg active:scale-95 ${
            fb.state.hint && task.target === 0 && !fb.state.solved ? 'little-hint' : answerClass(fb, 'done', false)
          }`}
        >
          <span aria-hidden="true">✔️</span>
        </button>
      </div>
    </div>
  )
}
