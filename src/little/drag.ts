/**
 * Drag & drop for little fingers: pointer events (touch, mouse and pen with ONE code path), a generous snap distance
 * so a drop "near" a basket counts, and a tap fallback (tap a thing, then tap where it goes) for children who cannot
 * drag yet and for keyboard users. Used by sorting, puzzles and tracing games.
 *
 *   const dnd = useDragDrop({ onDrop: (itemId, zoneId) => ... })
 *   <button {...dnd.itemProps('ball-1')} style={dnd.itemStyle('ball-1')}>…</button>
 *   <div ref={dnd.zoneRef('basket-red')}>…</div>
 *
 * The geometry and the gesture logic are pure (`findDropZone`, `DragController`) and unit-tested in
 * tests/littleDrag.test.ts; the hook only wires them to the DOM.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'

export interface Point {
  x: number
  y: number
}

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export interface DropZone {
  id: string
  rect: Rect
}

/** A drop this close (px) to a zone still lands in it: fingers are big and small hands are not precise */
export const SNAP_PX = 56
/** A pointer that moves less than this (px) between down and up is a tap, not a drag */
export const TAP_SLOP_PX = 10

/** 0 when `p` is inside `r`, else the distance to the nearest edge */
export function distanceToRect(p: Point, r: Rect): number {
  const dx = p.x < r.left ? r.left - p.x : p.x > r.right ? p.x - r.right : 0
  const dy = p.y < r.top ? r.top - p.y : p.y > r.bottom ? p.y - r.bottom : 0
  return Math.hypot(dx, dy)
}

/** The zone under (or within `snap` px of) `p`; the nearest wins, the first listed on a tie. null = none. */
export function findDropZone(p: Point, zones: readonly DropZone[], snap: number = SNAP_PX): string | null {
  let best: string | null = null
  let bestD = Infinity
  for (const z of zones) {
    const d = distanceToRect(p, z.rect)
    if (d <= snap && d < bestD) {
      best = z.id
      bestD = d
    }
  }
  return best
}

export interface DragState {
  itemId: string
  pointerId: number
  start: Point
  /** Offset of the pointer from where it started (move the item by this) */
  dx: number
  dy: number
  /** The zone the item would land in right now (for a highlight) */
  over: string | null
  /** Moved beyond the tap slop: it is a drag */
  moved: boolean
}

export interface DragControllerOptions {
  zones: () => readonly DropZone[]
  snap?: number
  tapSlop?: number
  onChange?: (s: DragState | null) => void
  /** A real drag ended: on a zone (zoneId) or in the open (null: the item goes back) */
  onDrop: (itemId: string, zoneId: string | null) => void
}

/**
 * The gesture as a small state machine: down → move* → up | cancel. Only the pointer that started the drag counts
 * (a second finger is ignored). A down/up without moving is a tap: the click handler of the item handles it.
 */
export class DragController {
  state: DragState | null = null
  /** Set after a real drag, so the click that follows the pointerup is not taken as a tap */
  private dragged = false
  private readonly opts: DragControllerOptions

  constructor(opts: DragControllerOptions) {
    this.opts = opts
  }

  down(itemId: string, pointerId: number, p: Point): void {
    if (this.state) return
    this.dragged = false
    this.set({ itemId, pointerId, start: p, dx: 0, dy: 0, over: null, moved: false })
  }

  move(pointerId: number, p: Point): void {
    const s = this.state
    if (!s || s.pointerId !== pointerId) return
    const dx = p.x - s.start.x
    const dy = p.y - s.start.y
    const moved = s.moved || Math.hypot(dx, dy) > (this.opts.tapSlop ?? TAP_SLOP_PX)
    this.set({ ...s, dx, dy, moved, over: moved ? findDropZone(p, this.opts.zones(), this.opts.snap) : null })
  }

  up(pointerId: number, p: Point): void {
    const s = this.state
    if (!s || s.pointerId !== pointerId) return
    this.move(pointerId, p)
    const last = this.state as DragState | null
    this.set(null)
    if (last?.moved) {
      this.dragged = true
      this.opts.onDrop(last.itemId, findDropZone(p, this.opts.zones(), this.opts.snap))
    }
  }

  cancel(): void {
    if (this.state) this.set(null)
  }

  /** True once after a real drag: the click event that follows must be ignored */
  consumeDragged(): boolean {
    const d = this.dragged
    this.dragged = false
    return d
  }

  private set(s: DragState | null): void {
    this.state = s
    this.opts.onChange?.(s)
  }
}

/* ------------------------------------------------------------------ React hook */

export interface DragDropOptions {
  onDrop: (itemId: string, zoneId: string | null) => void
  snap?: number
  /** Items that cannot be dragged right now (already placed) */
  disabled?: (itemId: string) => boolean
}

export interface DragDrop {
  dragging: DragState | null
  /** Spread on a draggable element (a <button>, so a tap/click and the keyboard work too) */
  itemProps: (itemId: string) => {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void
    'data-drag-item': string
  }
  /** Follow the finger while dragging */
  itemStyle: (itemId: string) => CSSProperties
  /** ref callback for a drop zone */
  zoneRef: (zoneId: string) => (el: HTMLElement | null) => void
  /** Call first in the item's onClick: true = this click ended a drag, ignore it */
  wasDrag: () => boolean
}

export function useDragDrop({ onDrop, snap, disabled }: DragDropOptions): DragDrop {
  const [dragging, setDragging] = useState<DragState | null>(null)
  const zones = useRef(new Map<string, HTMLElement>())
  const dropRef = useRef(onDrop)
  dropRef.current = onDrop
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled

  const controller = useMemo(
    () =>
      new DragController({
        snap,
        zones: () =>
          [...zones.current.entries()].map(([id, el]) => {
            const r = el.getBoundingClientRect()
            return { id, rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }
          }),
        onChange: setDragging,
        onDrop: (item, zone) => dropRef.current(item, zone),
      }),
    [snap],
  )

  useEffect(() => {
    const move = (e: PointerEvent) => controller.move(e.pointerId, { x: e.clientX, y: e.clientY })
    const up = (e: PointerEvent) => controller.up(e.pointerId, { x: e.clientX, y: e.clientY })
    const cancel = () => controller.cancel()
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      controller.cancel()
    }
  }, [controller])

  const itemProps = useCallback(
    (itemId: string) => ({
      'data-drag-item': itemId,
      onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
        if (disabledRef.current?.(itemId)) return
        if (e.pointerType === 'mouse' && e.button !== 0) return
        controller.down(itemId, e.pointerId, { x: e.clientX, y: e.clientY })
      },
    }),
    [controller],
  )

  const itemStyle = useCallback(
    (itemId: string): CSSProperties =>
      dragging?.itemId === itemId && dragging.moved
        ? { transform: `translate(${dragging.dx}px, ${dragging.dy}px) scale(1.08)`, zIndex: 40, position: 'relative', transition: 'none', touchAction: 'none' }
        : { touchAction: 'none' },
    [dragging],
  )

  const zoneRef = useCallback(
    (zoneId: string) => (el: HTMLElement | null) => {
      if (el) zones.current.set(zoneId, el)
      else zones.current.delete(zoneId)
    },
    [],
  )

  return { dragging, itemProps, itemStyle, zoneRef, wasDrag: () => controller.consumeDragged() }
}
