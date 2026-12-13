/** "Nuanțe: perechi": match the tablets of the same shade (drag one onto its twin, or tap one then the other). */
import { useState } from 'react'
import { useDragDrop } from '../../drag'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import { WOOD, say, shadeCss, type PairsTask } from './generator'

export function Pairs({ task, kit, fb }: { task: PairsTask; kit: LittleKit; fb: TaskFeedback }) {
  const [matched, setMatched] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const byId = new Map(task.tablets.map((t) => [t.id, t]))
  const firstOpen = task.tablets.find((t) => !matched.includes(t.id))
  const hintPair = fb.state.hint && !fb.state.solved ? firstOpen?.pair : undefined

  const connect = (a: string, b: string) => {
    if (a === b || fb.state.solved) return
    const x = byId.get(a)
    const y = byId.get(b)
    if (!x || !y || matched.includes(a) || matched.includes(b)) return
    setSelected(null)
    if (x.pair === y.pair) {
      const now = [...matched, a, b]
      setMatched(now)
      if (now.length === task.tablets.length) fb.right(say.pairsDone(kit.lang))
      else kit.sayTap(say.pairFound(kit.lang))
    } else {
      fb.wrong(b)
    }
  }
  const dnd = useDragDrop({ onDrop: (item, zone) => zone && connect(item, zone), disabled: (id) => matched.includes(id) })

  return (
    <div className="flex w-full flex-1 items-center justify-center" data-testid="mont-pairs" data-matched={matched.length}>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {task.tablets.map((t) => {
          const done = matched.includes(t.id)
          const wiggle = fb.wiggles(t.id)
          const hint = hintPair === t.pair && !done
          return (
            /* the wrapper stays where it is (the drop zone); the tablet inside is what moves */
            <div key={t.id} ref={dnd.zoneRef(t.id)} className="flex h-[88px] w-[88px] items-center justify-center">
              <button
                key={`${t.id}-${wiggle ? fb.state.wiggleKey : 0}`}
                type="button"
                aria-label={kit.lang === 'ro' ? 'nuanță' : 'shade'}
                aria-pressed={selected === t.id}
                disabled={done}
                data-testid={`mont-tablet-${t.id}`}
                data-pair={t.pair}
                {...dnd.itemProps(t.id)}
                style={{ ...dnd.itemStyle(t.id), background: shadeCss(task.family, t.l), borderColor: WOOD.ink }}
                onClick={() => {
                  if (dnd.wasDrag()) return
                  if (!selected) setSelected(t.id)
                  else if (selected === t.id) setSelected(null)
                  else connect(selected, t.id)
                }}
                className={`little-drag mont-slow h-[72px] w-[72px] rounded-2xl border-2 shadow-md transition-opacity duration-700 ${done ? 'scale-90 opacity-40' : ''} ${selected === t.id ? 'ring-4 ring-ludiko-purple' : ''} ${
                  wiggle ? 'little-wiggle' : hint ? 'little-hint' : ''
                }`}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
