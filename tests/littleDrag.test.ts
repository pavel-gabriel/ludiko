import { describe, expect, it, vi } from 'vitest'
import { DragController, SNAP_PX, TAP_SLOP_PX, distanceToRect, findDropZone, type DropZone } from '@/little/drag'

const rect = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h })
const ZONES: DropZone[] = [
  { id: 'red', rect: rect(0, 500, 140, 120) },
  { id: 'blue', rect: rect(200, 500, 140, 120) },
]

describe('drop geometry', () => {
  it('distance is 0 inside, else to the nearest edge', () => {
    const r = rect(100, 100, 50, 50)
    expect(distanceToRect({ x: 120, y: 120 }, r)).toBe(0)
    expect(distanceToRect({ x: 90, y: 120 }, r)).toBe(10)
    expect(distanceToRect({ x: 160, y: 160 }, r)).toBeCloseTo(Math.hypot(10, 10))
  })

  it('a drop inside a zone, or near it (generous snap), lands there; far away lands nowhere', () => {
    expect(findDropZone({ x: 70, y: 560 }, ZONES)).toBe('red')
    expect(findDropZone({ x: 70, y: 500 - SNAP_PX + 1 }, ZONES)).toBe('red')
    expect(findDropZone({ x: 70, y: 300 }, ZONES)).toBeNull()
    expect(SNAP_PX).toBeGreaterThanOrEqual(40)
  })

  it('between two zones the nearer wins', () => {
    expect(findDropZone({ x: 150, y: 560 }, ZONES)).toBe('red') // 10 px from red, 50 from blue
    expect(findDropZone({ x: 190, y: 560 }, ZONES)).toBe('blue')
  })
})

describe('DragController (pointer gesture)', () => {
  const make = () => {
    const onDrop = vi.fn()
    const onChange = vi.fn()
    const c = new DragController({ zones: () => ZONES, onDrop, onChange })
    return { c, onDrop, onChange }
  }

  it('down → move → up over a zone drops the item there, and swallows the click that follows', () => {
    const { c, onDrop } = make()
    c.down('ball', 1, { x: 100, y: 100 })
    c.move(1, { x: 80, y: 400 })
    expect(c.state?.moved).toBe(true)
    c.move(1, { x: 60, y: 560 })
    expect(c.state?.over).toBe('red')
    expect(c.state?.dx).toBe(-40)
    c.up(1, { x: 60, y: 560 })
    expect(onDrop).toHaveBeenCalledWith('ball', 'red')
    expect(c.state).toBeNull()
    expect(c.consumeDragged()).toBe(true)
    expect(c.consumeDragged()).toBe(false)
  })

  it('a drop in the open reports null (the item goes back)', () => {
    const { c, onDrop } = make()
    c.down('ball', 1, { x: 100, y: 100 })
    c.up(1, { x: 100, y: 300 })
    expect(onDrop).toHaveBeenCalledWith('ball', null)
  })

  it('a tap (no real movement) is not a drop: the click handler takes it', () => {
    const { c, onDrop } = make()
    c.down('ball', 1, { x: 100, y: 100 })
    c.move(1, { x: 100 + TAP_SLOP_PX - 2, y: 100 })
    c.up(1, { x: 100 + TAP_SLOP_PX - 2, y: 100 })
    expect(onDrop).not.toHaveBeenCalled()
    expect(c.consumeDragged()).toBe(false)
  })

  it('ignores a second finger and a second drag while one is running', () => {
    const { c, onDrop } = make()
    c.down('ball', 1, { x: 100, y: 100 })
    c.down('car', 2, { x: 10, y: 10 })
    c.move(2, { x: 60, y: 560 })
    c.up(2, { x: 60, y: 560 })
    expect(onDrop).not.toHaveBeenCalled()
    expect(c.state?.itemId).toBe('ball')
    c.up(1, { x: 260, y: 560 })
    expect(onDrop).toHaveBeenCalledWith('ball', 'blue')
  })

  it('cancel (pointercancel, window blur) drops nothing', () => {
    const { c, onDrop, onChange } = make()
    c.down('ball', 1, { x: 100, y: 100 })
    c.move(1, { x: 60, y: 560 })
    c.cancel()
    expect(c.state).toBeNull()
    expect(onDrop).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})
