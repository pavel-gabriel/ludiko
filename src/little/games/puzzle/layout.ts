/**
 * Geometry of the puzzle (pure, unit-tested in tests/littlePuzzle.test.ts): how big the board and the pieces are so that
 * the board AND all loose pieces fit on the screen at once (no scrolling while dragging), where each loose piece
 * lies (never over the board), and when a dropped piece snaps.
 */
import { SCENE_H, SCENE_W } from './scenes'

export interface Pt {
  x: number
  y: number
}

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface PuzzleLayout {
  /** Size of the stage the board and the pieces live in */
  stage: { w: number; h: number }
  board: Box
  cell: { w: number; h: number }
  cols: number
  rows: number
  /** Where loose piece slot `s` lies (top-left); n slots */
  slots: Pt[]
  arrangement: 'column' | 'row'
}

export const GAP = 12
const ASPECT = SCENE_H / SCENE_W
export const MIN_CELL_W = 44

/** Cell size for a board whose pieces are `cw` px wide: whole pixels, so neighbouring pieces never show a seam */
const cellFor = (cw: number, cols: number, rows: number) => ({ w: cw, h: Math.max(1, Math.floor((cw * cols * ASPECT) / rows)) })

/** How many loose pieces fit per row in `width` px */
const perRow = (width: number, cw: number) => Math.max(1, Math.floor((width + GAP) / (cw + GAP)))

const rowsOf = (n: number, p: number) => Math.ceil(n / p)

/** Slots in `rows` rows of at most `p` pieces, each row centred in [x0, x0+width] */
function traySlots(n: number, p: number, cw: number, ch: number, x0: number, y0: number, width: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / p)
    const inRow = Math.min(p, n - r * p)
    const rowW = inRow * cw + (inRow - 1) * GAP
    out.push({ x: Math.round(x0 + (width - rowW) / 2 + (i % p) * (cw + GAP)), y: y0 + r * (ch + GAP) })
  }
  return out
}

/**
 * The biggest board (4:3 picture cut into `cols`×`rows` pieces) such that board and `n` loose pieces fit in W×H, with
 * the pieces below the board (column) or beside it (row). Both arrangements are tried; the bigger board wins.
 */
export function fitLayout(W: number, H: number, cols: number, rows: number, n: number = cols * rows): PuzzleLayout {
  /* keep EDGE px free on both sides: the loose pieces are tossed a few px from their slot */
  const inner = fitInner(Math.max(120, Math.floor(W)) - 2 * EDGE, H, cols, rows, n)
  const shift = (b: Box): Box => ({ ...b, x: b.x + EDGE })
  return { ...inner, stage: { ...inner.stage, w: inner.stage.w + 2 * EDGE }, board: shift(inner.board), slots: inner.slots.map((s) => ({ ...s, x: s.x + EDGE })) }
}

/** Free space at the left and right of the stage (px) */
export const EDGE = 4

function fitInner(W: number, H: number, cols: number, rows: number, n: number): PuzzleLayout {
  W = Math.max(120, Math.floor(W))
  H = Math.max(120, Math.floor(H))
  const cwMax = Math.floor(Math.min(W, H / ASPECT) / cols)
  let column: PuzzleLayout | null = null
  let side: PuzzleLayout | null = null
  for (let cw = cwMax; cw >= MIN_CELL_W && !(column && side); cw--) {
    const cell = cellFor(cw, cols, rows)
    const bw = cell.w * cols
    const bh = cell.h * rows
    if (!column && bw <= W) {
      const p = perRow(W, cw)
      const trayH = rowsOf(n, p) * cell.h + (rowsOf(n, p) - 1) * GAP
      if (bh + GAP * 2 + trayH <= H) {
        const bx = Math.round((W - bw) / 2)
        column = {
          stage: { w: W, h: bh + GAP * 2 + trayH },
          board: { x: bx, y: 0, w: bw, h: bh },
          cell,
          cols,
          rows,
          slots: traySlots(n, p, cell.w, cell.h, 0, bh + GAP * 2, W),
          arrangement: 'column',
        }
      }
    }
    if (!side && bh <= H) {
      const trayW = W - bw - GAP * 2
      if (trayW >= cw) {
        const p = perRow(trayW, cw)
        const trayH = rowsOf(n, p) * cell.h + (rowsOf(n, p) - 1) * GAP
        if (trayH <= H) {
          const usedTrayW = Math.min(trayW, p * cw + (p - 1) * GAP)
          const total = bw + GAP * 2 + usedTrayW
          const x0 = Math.round((W - total) / 2)
          const stageH = Math.max(bh, trayH)
          side = {
            stage: { w: W, h: stageH },
            board: { x: x0, y: Math.round((stageH - bh) / 2), w: bw, h: bh },
            cell,
            cols,
            rows,
            slots: traySlots(n, p, cell.w, cell.h, x0 + bw + GAP * 2, Math.round((stageH - trayH) / 2), usedTrayW),
            arrangement: 'row',
          }
        }
      }
    }
  }
  const best = column && side ? (side.board.w > column.board.w ? side : column) : column ?? side
  if (best) return best
  /* a tiny window: the smallest board, pieces below (it may scroll, which beats unplayable) */
  const cell = cellFor(MIN_CELL_W, cols, rows)
  const bw = cell.w * cols
  const bh = cell.h * rows
  const p = perRow(W, cell.w)
  return {
    stage: { w: W, h: bh + GAP * 2 + rowsOf(n, p) * (cell.h + GAP) },
    board: { x: Math.max(0, Math.round((W - bw) / 2)), y: 0, w: bw, h: bh },
    cell,
    cols,
    rows,
    slots: traySlots(n, p, cell.w, cell.h, 0, bh + GAP * 2, W),
    arrangement: 'column',
  }
}

/** Top-left of the board cell of piece `idx` (pieces are numbered row by row) */
export function cellPos(l: PuzzleLayout, idx: number): Pt {
  const c = idx % l.cols
  const r = Math.floor(idx / l.cols)
  return { x: l.board.x + c * l.cell.w, y: l.board.y + r * l.cell.h }
}

/** The scene rectangle (in SVG units) that piece `idx` shows */
export function pieceView(l: Pick<PuzzleLayout, 'cols' | 'rows'>, idx: number): { vx: number; vy: number; vw: number; vh: number } {
  const vw = SCENE_W / l.cols
  const vh = SCENE_H / l.rows
  return { vx: (idx % l.cols) * vw, vy: Math.floor(idx / l.cols) * vh, vw, vh }
}

/** A dropped piece within this fraction of the smaller cell side from its own place snaps in (generous on purpose) */
export const SNAP_FRACTION = 0.6

export type Drop = 'snap' | 'wrong' | 'home'

/**
 * What a drop means. `topLeft` is where the piece's top-left corner ended up.
 *  - snap: its centre is within SNAP_FRACTION of a cell of its own place → it goes in (with the click)
 *  - wrong: it was dropped on the board but not near its place → it returns with a wiggle and a kind line
 *  - home: dropped elsewhere (the tray, empty space) → it just returns to its place in the tray, no fuss
 */
export function dropOutcome(l: PuzzleLayout, idx: number, topLeft: Pt): Drop {
  const own = cellPos(l, idx)
  const dx = topLeft.x - own.x
  const dy = topLeft.y - own.y
  if (Math.hypot(dx, dy) <= SNAP_FRACTION * Math.min(l.cell.w, l.cell.h)) return 'snap'
  const cx = topLeft.x + l.cell.w / 2
  const cy = topLeft.y + l.cell.h / 2
  const b = l.board
  const slack = Math.min(l.cell.w, l.cell.h) * 0.25
  if (cx >= b.x - slack && cx <= b.x + b.w + slack && cy >= b.y - slack && cy <= b.y + b.h + slack) return 'wrong'
  return 'home'
}

/** Does `box` overlap `other`? (tests: no loose piece over the board) */
export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
