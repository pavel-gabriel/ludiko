import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import { playClick } from './click'
import { cellPos, dropOutcome, fitLayout, pieceView, type PuzzleLayout } from './layout'
import type { PuzzleTask } from './generator'
import { SCENE_H, SCENE_W, ScenePiece, getScene } from './scenes'
import { say } from './generator'

/** Opacity of the faint picture behind the pieces */
const GHOST_OPACITY = { full: 0.38, faint: 0.17, none: 0 } as const
/** Opacity once the hint is on (also for "none") */
const HINT_GHOST = 0.3
/** A pointer that moves less than this many px between down and up is a tap (select the piece), not a drag */
const SLOP = 8

interface Size {
  w: number
  h: number
}

/** The room the stage may use: the width of its box and the height that is left on the screen below it */
function useRoom(ref: React.RefObject<HTMLDivElement | null>): Size {
  const read = useCallback((): Size => {
    const el = ref.current
    const innerW = typeof window === 'undefined' ? 1024 : window.innerWidth
    const innerH = typeof window === 'undefined' ? 768 : window.innerHeight
    const w = el && el.clientWidth > 0 ? el.clientWidth : Math.min(innerW - 24, 1100)
    const top = el ? el.getBoundingClientRect().top : 100
    return { w, h: Math.max(220, innerH - Math.max(0, top) - 16) }
  }, [ref])
  const [room, setRoom] = useState<Size>({ w: 320, h: 520 })
  useLayoutEffect(() => {
    setRoom(read())
    const on = () => setRoom(read())
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => {
      window.removeEventListener('resize', on)
      window.removeEventListener('orientationchange', on)
    }
  }, [read])
  return room
}

interface Drag {
  idx: number
  pointerId: number
  sx: number
  sy: number
  dx: number
  dy: number
  moved: boolean
}

/**
 * The puzzle: the board (a faint outline of the whole picture) and the loose pieces around it, never over it. Drag a
 * piece to its place (it snaps from a generous distance, with a click) or tap the piece and then its place. A piece
 * dropped on the board in the wrong place goes back with a wiggle and a kind line; after 2 such tries the next piece and
 * its place glow and the outline appears. Pieces are cut from the scene in code (a smaller viewBox of the same SVG).
 */
export default function PuzzleBoard({ task, kit, fb }: { task: PuzzleTask; kit: LittleKit; fb: TaskFeedback }) {
  const scene = getScene(task.scene)
  const rootRef = useRef<HTMLDivElement>(null)
  const room = useRoom(rootRef)
  const n = task.cols * task.rows
  const layout: PuzzleLayout = fitLayout(room.w, room.h, task.cols, task.rows, n)
  const [placed, setPlaced] = useState<number[]>([])
  const [selected, setSelected] = useState<number | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const suppressClick = useRef(false)
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const placedRef = useRef(placed)
  placedRef.current = placed
  useEffect(() => () => void (dragRef.current = null), [])

  const slotOf = (idx: number) => task.order.indexOf(idx)
  const home = (idx: number) => {
    const s = layout.slots[slotOf(idx)]
    /* a tiny fixed "scatter" (±3 px, ±3°) so the loose pieces look tossed, never overlapping */
    const j = ((idx * 37) % 7) - 3
    const k = ((idx * 53 + 2) % 7) - 3
    return { x: s.x + j, y: s.y + k, rot: j }
  }
  const nextPiece = task.order.find((i) => !placed.includes(i))

  const put = (idx: number) => {
    if (placedRef.current.includes(idx) || fb.state.solved) return
    const now = [...placedRef.current, idx]
    placedRef.current = now
    setPlaced(now)
    setSelected(null)
    playClick()
    if (now.length === n) fb.right(say.done(scene, kit.lang))
  }

  const tryPlace = (idx: number, cell: number) => {
    if (placedRef.current.includes(idx) || fb.state.solved) return
    if (idx === cell) put(idx)
    else fb.wrong(`p${idx}`)
  }

  const onDown = (e: RPointerEvent<HTMLButtonElement>, idx: number) => {
    if (placed.includes(idx) || fb.state.solved || dragRef.current) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId)
    } catch {
      /* not capturable: window events are not needed, the element keeps getting them while the finger is on it */
    }
    const d: Drag = { idx, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, moved: false }
    dragRef.current = d
    setDrag(d)
  }
  const onMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.sx
    const dy = e.clientY - d.sy
    const next = { ...d, dx, dy, moved: d.moved || Math.hypot(dx, dy) > SLOP }
    dragRef.current = next
    setDrag(next)
  }
  const onUp = (e: RPointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    setDrag(null)
    if (!d.moved) return
    suppressClick.current = true
    const h = home(d.idx)
    const out = dropOutcome(layoutRef.current, d.idx, { x: h.x + d.dx, y: h.y + d.dy })
    if (out === 'snap') put(d.idx)
    else if (out === 'wrong') fb.wrong(`p${d.idx}`)
  }
  const onCancel = () => {
    dragRef.current = null
    setDrag(null)
  }

  const ghostOpacity = fb.state.hint ? Math.max(GHOST_OPACITY[task.ghost], HINT_GHOST) : GHOST_OPACITY[task.ghost]
  const noMotion = kit.reducedMotion
  const solved = fb.state.solved

  return (
    <div ref={rootRef} className="flex w-full flex-1 justify-center" data-testid="puzzle" data-scene={task.scene} data-pieces={n} data-arrangement={layout.arrangement}>
      <div className="relative" style={{ width: layout.stage.w, height: layout.stage.h }}>
        {/* the board: a faint picture and the places */}
        <div
          className={`absolute overflow-hidden rounded-xl bg-white/70 shadow-inner ring-2 ring-white ${solved ? 'little-pop' : ''}`}
          style={{ left: layout.board.x, top: layout.board.y, width: layout.board.w, height: layout.board.h }}
          data-testid="puzzle-board"
        >
          <div style={{ opacity: ghostOpacity }} data-testid="puzzle-ghost">
            <ScenePiece scene={scene} vx={0} vy={0} vw={SCENE_W} vh={SCENE_H} w={layout.board.w} h={layout.board.h} />
          </div>
        </div>
        {Array.from({ length: n }, (_, i) => {
          const p = cellPos(layout, i)
          const done = placed.includes(i)
          const hint = fb.state.hint && nextPiece === i && !done
          return (
            <button
              key={`cell-${i}`}
              type="button"
              aria-label={kit.lang === 'ro' ? `Locul ${i + 1}` : `Place ${i + 1}`}
              data-testid={`cell-${i}`}
              data-done={done ? 'true' : undefined}
              disabled={done}
              onClick={() => selected !== null && tryPlace(selected, i)}
              className={`absolute ${done ? '' : 'border-2 border-dashed border-ludiko-purple/40'} ${selected !== null && !done ? 'bg-ludiko-yellow/25' : ''}`}
              style={{ left: p.x, top: p.y, width: layout.cell.w, height: layout.cell.h, zIndex: 1 }}
            >
              {hint && <span className="little-hint absolute inset-1 rounded-lg" aria-hidden="true" />}
            </button>
          )
        })}

        {/* the pieces: loose ones around the board, placed ones in their places */}
        {Array.from({ length: n }, (_, idx) => {
          const done = placed.includes(idx)
          const h = home(idx)
          const own = cellPos(layout, idx)
          const dragging = drag?.idx === idx && drag.moved
          const x = done ? own.x : h.x + (drag?.idx === idx ? drag.dx : 0)
          const y = done ? own.y : h.y + (drag?.idx === idx ? drag.dy : 0)
          const v = pieceView(layout, idx)
          const wiggle = fb.wiggles(`p${idx}`)
          const hint = fb.state.hint && nextPiece === idx && !done
          return (
            <button
              key={`piece-${idx}`}
              type="button"
              aria-label={kit.lang === 'ro' ? `Piesa ${idx + 1}` : `Piece ${idx + 1}`}
              aria-pressed={selected === idx}
              data-testid={`piece-${idx}`}
              data-placed={done ? 'true' : 'false'}
              data-slot={slotOf(idx)}
              disabled={done}
              onPointerDown={(e) => onDown(e, idx)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onCancel}
              onClick={() => {
                if (suppressClick.current) {
                  suppressClick.current = false
                  return
                }
                if (done) return
                setSelected(selected === idx ? null : idx)
              }}
              className="little-drag absolute p-0"
              style={{
                left: x,
                top: y,
                width: layout.cell.w,
                height: layout.cell.h,
                zIndex: dragging ? 40 : done ? 5 : 10,
                transition: dragging || noMotion ? 'none' : 'left 0.22s ease-out, top 0.22s ease-out',
                pointerEvents: done ? 'none' : 'auto',
              }}
            >
              <span
                key={wiggle ? fb.state.wiggleKey : 0}
                className={`block h-full w-full overflow-hidden ${done ? '' : 'rounded-md shadow-lg ring-2 ring-white'} ${selected === idx ? 'ring-4 ring-ludiko-purple' : ''} ${
                  wiggle ? 'little-wiggle' : hint ? 'little-hint' : ''
                }`}
                style={done || noMotion ? undefined : { transform: `rotate(${dragging ? 0 : h.rot}deg) scale(${dragging ? 1.06 : 1})` }}
              >
                <ScenePiece scene={scene} vx={v.vx} vy={v.vy} vw={v.vw} vh={v.vh} w={layout.cell.w} h={layout.cell.h} />
              </span>
            </button>
          )
        })}

        {solved && (
          <>
            <span className="little-bounce pointer-events-none absolute text-4xl" style={{ left: layout.board.x - 6, top: layout.board.y - 10, zIndex: 20 }} aria-hidden="true">✨</span>
            <span className="little-bounce pointer-events-none absolute text-4xl" style={{ left: layout.board.x + layout.board.w - 30, top: layout.board.y + layout.board.h - 34, zIndex: 20 }} aria-hidden="true">✨</span>
          </>
        )}
      </div>
    </div>
  )
}
