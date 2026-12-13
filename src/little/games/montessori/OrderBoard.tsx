import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useDragDrop } from '../../drag'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'

export interface OrderPiece {
  id: string
  /** 1 = goes in first (the largest cube, the shortest rod, the darkest shade) */
  rank: number
  /** accessible name */
  label: string
  /** spoken when the piece is placed (a rod says its number); silent when absent */
  spoken?: string
}

/** ms a piece that does not fit stays on the work before it goes back (slow on purpose: the child SEES the shape break) */
export const REJECT_MS = 1100

/**
 * The ordering activities of "Activități Montessori" (tower, number rods, shades): the pieces lie in a tray, the child
 * DRAGS one onto the work (or taps it and then taps the work). The piece has to be the next one in the order. If it is
 * not, it is shown where it would go, so the child sees the shape is not right (control of error), the work wiggles
 * softly with a kind line, and the piece goes back to the tray. After 2 tries the piece to take next glows.
 * The task is solved when every piece is placed.
 */
export default function OrderBoard<P extends OrderPiece>({
  pieces,
  kit,
  fb,
  wrongSay,
  doneSay,
  drawTray,
  drawBoard,
  boardLabel,
  trayClass = 'flex flex-wrap items-end justify-center gap-2',
  trayItemClass = 'min-h-[64px] min-w-[64px] items-end justify-center p-1',
  testId,
}: {
  pieces: P[]
  kit: LittleKit
  fb: TaskFeedback
  wrongSay: string
  doneSay: string
  /** The piece lying in the tray (inside a ≥ 64 px button) */
  drawTray: (p: P) => ReactNode
  /** The work: the pieces placed so far (in order), the one that does not fit (or null) */
  drawBoard: (placed: P[], rejected: P | null) => ReactNode
  boardLabel: string
  trayClass?: string
  /** classes of one tray button (its size: at least 64 px wide or tall unless the screen has no room) */
  trayItemClass?: string
  testId: string
}) {
  const [placed, setPlaced] = useState<string[]>([])
  const [rejected, setRejected] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const byId = new Map(pieces.map((p) => [p.id, p]))
  const next = [...pieces].filter((p) => !placed.includes(p.id)).sort((a, b) => a.rank - b.rank)[0] as P | undefined

  const tryPlace = (id: string) => {
    const p = byId.get(id)
    if (!p || placed.includes(id) || rejected || fb.state.solved) return
    setSelected(null)
    if (next && p.id === next.id) {
      const now = [...placed, id]
      setPlaced(now)
      if (now.length === pieces.length) fb.right(doneSay)
      else if (p.spoken) kit.sayTap(p.spoken)
    } else {
      setRejected(id)
      fb.wrong(id, wrongSay)
      timer.current = setTimeout(() => setRejected(null), REJECT_MS)
    }
  }

  const dnd = useDragDrop({ onDrop: (item, zone) => zone === 'work' && tryPlace(item), disabled: (id) => placed.includes(id) || !!rejected })
  const open = pieces.filter((p) => !placed.includes(p.id) && p.id !== rejected)
  const hintBoard = fb.state.hint && !fb.state.solved

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-4 lg:flex-row lg:gap-10" data-testid={testId} data-placed={placed.length}>
      <button
        type="button"
        ref={dnd.zoneRef('work')}
        aria-label={boardLabel}
        data-testid="mont-work"
        onClick={() => selected && tryPlace(selected)}
        className={`flex min-h-[140px] w-full max-w-sm items-center justify-center rounded-3xl bg-white/60 p-2 ${dnd.dragging?.over === 'work' ? 'ring-4 ring-ludiko-yellow' : selected ? 'ring-2 ring-ludiko-purple/50' : ''} ${hintBoard ? 'little-hint' : ''}`}
      >
        {drawBoard(placed.map((id) => byId.get(id)!), rejected ? byId.get(rejected)! : null)}
      </button>
      <div className={`w-full max-w-sm ${trayClass}`} data-testid="mont-tray">
        {open.map((p) => {
          const hint = hintBoard && next?.id === p.id
          const wiggle = fb.wiggles(p.id)
          return (
            <button
              key={`${p.id}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={p.label}
              aria-pressed={selected === p.id}
              data-testid={`mont-piece-${p.id}`}
              data-rank={p.rank}
              {...dnd.itemProps(p.id)}
              style={dnd.itemStyle(p.id)}
              onClick={() => {
                if (dnd.wasDrag()) return
                setSelected(selected === p.id ? null : p.id)
              }}
              className={`little-drag mont-slow flex rounded-2xl ${trayItemClass} ${selected === p.id ? 'bg-white ring-4 ring-ludiko-purple/70' : 'bg-white/50'} ${hint ? 'little-hint' : ''} ${wiggle ? 'little-wiggle' : ''}`}
            >
              {drawTray(p)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
