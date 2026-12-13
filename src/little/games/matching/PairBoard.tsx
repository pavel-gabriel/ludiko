import { useEffect, useState } from 'react'
import { useDragDrop } from '../../drag'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import type { PairEntry, PairsTask } from './generator'
import { DrawVisual } from './visuals'

/** The width of the screen (px), so the cards of a row always fit (360 px phones, tablets) */
function useViewportWidth(): number {
  const get = () => (typeof window === 'undefined' ? 1024 : window.innerWidth)
  const [w, setW] = useState(get)
  useEffect(() => {
    const on = () => setW(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return w
}

/** Size of one target card: as big as fits `k` in a row (88–132 px on phones, up to 168 on tablets) */
export const cardSizeFor = (k: number, viewport: number): number => {
  const avail = Math.min(viewport, 720) - 24
  return Math.max(88, Math.min(viewport >= 700 ? 168 : 132, Math.floor((avail - (k - 1) * 12) / k)))
}

/**
 * The drag board of levels 2–4: the TARGETS in a row on top (the mothers, the shadows, the partners), the things to
 * drag below. Drag a thing onto its target, or tap the thing and then its target (always available). A right drop
 * keeps the thing next to (or, for shadows, instead of) the target and says the pair; a wrong one wiggles with a
 * kind line, no sound effect. After 2 wrong tries the next thing and its target glow. Solved when every pair is made.
 */
export default function PairBoard({ task, kit, fb }: { task: PairsTask; kit: LittleKit; fb: TaskFeedback }) {
  const [placed, setPlaced] = useState<Record<string, true>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const viewport = useViewportWidth()
  const byId = (id: string): PairEntry => task.pairs.find((p) => p.id === id) as PairEntry
  const size = cardSizeFor(task.pairs.length, viewport)
  const cover = task.mode === 'shadow'
  const itemBox = size >= 150 ? 112 : 88
  const open = task.itemOrder.filter((id) => !placed[id])
  const next = open[0]

  const place = (itemId: string, targetId: string) => {
    if (placed[itemId] || fb.state.solved) return
    setSelected(null)
    if (itemId === targetId) {
      const now = { ...placed, [itemId]: true as const }
      setPlaced(now)
      if (task.pairs.every((p) => now[p.id])) fb.right(byId(itemId).said)
      else kit.sayTap(byId(itemId).said)
    } else {
      fb.wrong(itemId)
    }
  }

  const dnd = useDragDrop({ onDrop: (item, zone) => zone && place(item, zone.replace(/^target-/, '')), disabled: (id) => !!placed[id] })

  return (
    <div className="flex w-full max-w-3xl flex-1 flex-col justify-around gap-4" data-testid="pairs" data-mode={task.mode}>
      <div className="flex flex-wrap items-center justify-center gap-3" data-testid="pair-targets">
        {task.targetOrder.map((id) => {
          const p = byId(id)
          const done = !!placed[id]
          const hint = fb.state.hint && next === id
          return (
            <button
              key={id}
              type="button"
              ref={dnd.zoneRef(`target-${id}`)}
              aria-label={p.target.name}
              data-testid={`pair-target-${id}`}
              data-done={done ? 'true' : undefined}
              onClick={() => selected && place(selected, id)}
              style={{ width: size, height: size }}
              className={`relative flex items-center justify-center rounded-3xl shadow-md transition-transform ${task.mode === 'shadow' ? 'bg-amber-50' : 'bg-white'} ${
                dnd.dragging?.over === `target-${id}` ? 'scale-105 ring-4 ring-ludiko-yellow' : selected ? 'ring-2 ring-ludiko-purple/40' : ''
              }`}
            >
              <span className={`flex h-full w-full items-center justify-center rounded-3xl ${hint ? 'little-hint' : ''}`}>
                {done && cover ? (
                  <span className="little-pop">
                    <DrawVisual visual={p.item.visual} size={size * 0.9} />
                  </span>
                ) : (
                  <DrawVisual visual={p.target.visual} size={size * 0.9} shadow={cover} />
                )}
              </span>
              {done && !cover && (
                <span className="little-pop absolute -bottom-2 -right-2 rounded-full bg-ludiko-bg shadow">
                  <DrawVisual visual={p.item.visual} size={size * 0.52} />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex min-h-[104px] flex-wrap content-center items-center justify-center gap-4 rounded-3xl bg-white/50 p-3" data-testid="pair-items">
        {open.map((id) => {
          const p = byId(id)
          const wiggle = fb.wiggles(id)
          const hint = fb.state.hint && next === id
          return (
            <button
              key={`${id}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={p.item.name}
              aria-pressed={selected === id}
              data-testid={`pair-item-${id}`}
              data-target={id}
              {...dnd.itemProps(id)}
              onClick={() => {
                if (dnd.wasDrag()) return
                const sel = selected === id ? null : id
                setSelected(sel)
                if (sel) kit.sayTap(p.item.name)
              }}
              style={{ ...dnd.itemStyle(id), width: itemBox, height: itemBox }}
              className={`little-drag flex items-center justify-center rounded-3xl p-1 shadow-md ${task.mode === 'baby' ? 'bg-pink-100' : 'bg-white'} ${
                selected === id ? 'ring-4 ring-ludiko-purple -translate-y-1' : ''
              } ${wiggle ? 'little-wiggle' : ''}`}
            >
              <span className={`flex h-full w-full items-center justify-center rounded-3xl ${hint ? 'little-hint' : ''}`}>
                <DrawVisual visual={p.item.visual} size={itemBox - 8} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
