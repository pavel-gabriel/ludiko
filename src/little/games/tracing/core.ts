/**
 * "Trasăm cu degetul": the tracing logic, pure and unit-tested (tests/littleTracing.test.ts).
 *
 * Each stroke becomes a row of checkpoints (CHECKPOINT_GAP apart). The finger covers them IN ORDER: a checkpoint
 * counts when the finger passes within `tol` of it (the segment between two pointer events is walked in small steps,
 * so a fast finger does not skip anything). Going off the path never fails: the finger simply covers nothing and the
 * trail does not grow. A stroke is done when COVER_RATIO of its checkpoints are covered; the glyph is done when all
 * its strokes are.
 */
import type { Pt, Stroke } from './strokes'

/** Distance (box units, the box is 100 wide) between two checkpoints */
export const CHECKPOINT_GAP = 2.5
/** A stroke counts as traced when this share of its checkpoints is covered, in order */
export const COVER_RATIO = 0.85
/** How many checkpoints ahead of the next one a finger may jump in one step (a lost one is forgiven) */
export const LOOKAHEAD = 4
/** Tolerance (box units) the finger may be away from the path: generous for 3–4, tighter for 5–6 */
export const TOLERANCE: Record<'3-4' | '5-6', number> = { '3-4': 11, '5-6': 8 }
/** Letters are small and have corners: a bit tighter for 5–6 */
export const LETTER_TOLERANCE: Record<'3-4' | '5-6', number> = { '3-4': 10, '5-6': 6.5 }

export const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1])

export function strokeLength(s: Stroke): number {
  let len = 0
  for (let i = 1; i < s.length; i++) len += dist(s[i - 1], s[i])
  return len
}

/** Equally spaced points along a polyline, the first and the last point included (at least `min` points) */
export function sampleAlong(s: Stroke, gap: number = CHECKPOINT_GAP, min = 4): Pt[] {
  const total = strokeLength(s)
  const n = Math.max(min, Math.round(total / gap) + 1)
  const out: Pt[] = []
  let seg = 1
  let walked = 0
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1)
    while (seg < s.length - 1 && walked + dist(s[seg - 1], s[seg]) < target) {
      walked += dist(s[seg - 1], s[seg])
      seg++
    }
    const a = s[seg - 1]
    const b = s[Math.min(seg, s.length - 1)]
    const d = dist(a, b)
    const t = d === 0 ? 0 : Math.min(1, Math.max(0, (target - walked) / d))
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return out
}

/** Direction of the path at each checkpoint, in degrees (for the arrows) */
export function headingAt(points: readonly Pt[], i: number): number {
  const a = points[Math.max(0, i - 1)]
  const b = points[Math.min(points.length - 1, i + 1)]
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
}

export interface FeedResult {
  /** the finger covered at least one more checkpoint */
  advanced: boolean
  /** index of a stroke that was completed by this move (-1 = none) */
  strokeDone: number
  /** the whole glyph is traced */
  done: boolean
}

export interface Tracer {
  /** checkpoints of every stroke */
  readonly points: readonly (readonly Pt[])[]
  readonly tol: number
  /** the stroke the finger is on now (= strokes.length when done) */
  stroke(): number
  /** checkpoints covered on the current stroke */
  covered(): number
  /** strokes finished so far */
  finished(): number[]
  done(): boolean
  /** the finger went from `a` to `b` (or touched `a` = `b`) */
  feed(a: Pt, b: Pt): FeedResult
  /** share of all checkpoints covered, 0..1 (finished strokes count in full) */
  progress(): number
}

export function createTracer(strokes: readonly Stroke[], tol: number): Tracer {
  const points = strokes.map((s) => sampleAlong(s))
  let stroke = 0
  let next = 0
  const finished: number[] = []

  const step = (p: Pt): { advanced: boolean; strokeDone: number } => {
    let advanced = false
    let strokeDone = -1
    while (stroke < points.length) {
      const pts = points[stroke]
      let best = -1
      for (let j = 0; j <= LOOKAHEAD && next + j < pts.length; j++) if (dist(p, pts[next + j]) <= tol) best = j
      if (best < 0) break
      next += best + 1
      advanced = true
      if (next >= Math.ceil(pts.length * COVER_RATIO)) {
        finished.push(stroke)
        strokeDone = stroke
        stroke += 1
        next = 0
        break
      }
    }
    return { advanced, strokeDone }
  }

  return {
    points,
    tol,
    stroke: () => stroke,
    covered: () => next,
    finished: () => [...finished],
    done: () => stroke >= points.length,
    feed(a, b) {
      let advanced = false
      let strokeDone = -1
      const len = dist(a, b)
      const steps = Math.max(1, Math.ceil(len / (tol / 3)))
      for (let i = 0; i <= steps && stroke < points.length; i++) {
        const t = i / steps
        const r = step([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
        advanced ||= r.advanced
        if (r.strokeDone >= 0) strokeDone = r.strokeDone
      }
      return { advanced, strokeDone, done: stroke >= points.length }
    },
    progress() {
      const total = points.reduce((n, p) => n + p.length, 0)
      const got = points.reduce((n, p, i) => n + (finished.includes(i) ? p.length : i === stroke ? next : 0), 0)
      return total === 0 ? 1 : Math.min(1, got / total)
    },
  }
}
