import { useState, type ReactNode } from 'react'
import { useDragDrop } from '../drag'
import type { TaskFeedback } from '../useTaskFeedback'
import type { LittleKit } from '../types'

export interface SortItem {
  id: string
  /** The basket it belongs in; null = a distractor that stays out */
  target: string | null
  /** Spoken when picked up / placed ("mingea roșie") and the accessible name */
  name: string
  /** Extra words said after a wrong drop, before the kind line (e.g. "Mingea este roșie.") */
  wrongSay?: string
  draw: (size: number) => ReactNode
}

export interface SortBasket {
  id: string
  label: string
  draw: (size: number) => ReactNode
}

/**
 * Sorting into baskets, by DRAG or by TAP-then-TAP (tap a thing, then its basket): both always work, so a 3-year-old
 * who cannot drag yet still plays. A right drop puts the thing in the basket and says its name; a wrong one sends it
 * back with a wiggle and a kind line (no sound effect). After 2 wrong tries the next thing and its basket glow.
 * The task is solved when every thing with a target is in its basket.
 */
export default function SortBoard({ items, baskets, kit, fb, itemSize = 72 }: { items: SortItem[]; baskets: SortBasket[]; kit: LittleKit; fb: TaskFeedback; itemSize?: number }) {
  const [placed, setPlaced] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const open = items.filter((i) => !placed[i.id])
  const nextTarget = items.find((i) => i.target !== null && !placed[i.id])

  const place = (itemId: string, basketId: string) => {
    const item = items.find((i) => i.id === itemId)
    if (!item || placed[itemId] || fb.state.solved) return
    setSelected(null)
    if (item.target === basketId) {
      const next = { ...placed, [itemId]: basketId }
      setPlaced(next)
      if (items.every((i) => i.target === null || next[i.id])) fb.right()
      else kit.sayTap(item.name)
    } else {
      fb.wrong(itemId, item.wrongSay)
    }
  }

  const dnd = useDragDrop({ onDrop: (item, zone) => zone && place(item, zone), disabled: (id) => !!placed[id] })

  return (
    <div className="flex w-full max-w-2xl flex-1 flex-col justify-between gap-4">
      <div className="flex min-h-[96px] flex-wrap content-center items-center justify-center gap-3 rounded-3xl bg-white/50 p-3" data-testid="sort-items">
        {open.map((item) => {
          const hint = fb.state.hint && nextTarget?.id === item.id
          const wiggle = fb.wiggles(item.id)
          return (
            <button
              key={`${item.id}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={item.name}
              aria-pressed={selected === item.id}
              data-testid={`sort-item-${item.id}`}
              data-target={item.target ?? 'none'}
              {...dnd.itemProps(item.id)}
              style={dnd.itemStyle(item.id)}
              onClick={() => {
                if (dnd.wasDrag()) return
                const next = selected === item.id ? null : item.id
                setSelected(next)
                if (next) kit.sayTap(item.name)
              }}
              className={`little-drag flex items-center justify-center rounded-3xl bg-white p-1.5 shadow-md ${
                selected === item.id ? 'ring-4 ring-ludiko-purple -translate-y-1' : ''
              } ${wiggle ? 'little-wiggle' : hint ? 'little-hint' : ''}`}
            >
              {item.draw(itemSize)}
            </button>
          )
        })}
      </div>

      <div className="flex items-end justify-center gap-4 sm:gap-10">
        {baskets.map((b) => {
          const inside = items.filter((i) => placed[i.id] === b.id)
          const over = dnd.dragging?.over === b.id
          const hint = fb.state.hint && nextTarget?.target === b.id
          return (
            <button
              key={b.id}
              type="button"
              ref={dnd.zoneRef(b.id)}
              aria-label={b.label}
              data-testid={`basket-${b.id}`}
              onClick={() => selected && place(selected, b.id)}
              className={`flex min-h-[120px] min-w-[136px] flex-col items-center justify-end rounded-3xl p-2 transition-transform ${
                over ? 'scale-110 bg-ludiko-yellow' : selected ? 'bg-white/70' : ''
              } ${hint ? 'little-hint' : ''}`}
            >
              <span className="flex min-h-[36px] max-w-[160px] flex-wrap justify-center gap-0.5" aria-hidden="true">
                {inside.map((i) => (
                  <span key={i.id} className="little-pop">
                    {i.draw(32)}
                  </span>
                ))}
              </span>
              {b.draw(136)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
