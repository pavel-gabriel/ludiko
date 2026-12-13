/**
 * "Trasăm cu degetul": the stroke definitions (own drawings, `licence: OWN`, docs/LEGAL_CONTENT_POLICY.md).
 *
 * A glyph is a list of strokes; a stroke is a polyline of points in a 100 × 100 box (y grows downwards). They are
 * built from straight segments, quadratic curves and elliptical arcs sampled into points, in the order and direction
 * a child is taught to write them (digits and letters start at the top; circles go anticlockwise from the top).
 * The tests check that every point stays inside the box and that every stroke has a start dot.
 */

export type Pt = readonly [number, number]
export type Stroke = readonly Pt[]

export type GlyphGroup = 'line' | 'curve' | 'shape' | 'digit' | 'letter'

export interface Glyph {
  id: string
  group: GlyphGroup
  strokes: readonly Stroke[]
}

/* ------------------------------------------------------------------ builders */

const rad = (deg: number) => (deg * Math.PI) / 180

/** Points of an elliptical arc; angle 0 = right, 90 = down (clockwise on screen), so a decreasing angle is anticlockwise */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = Math.max(8, Math.ceil(Math.abs(to - from) / 12))): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const a = rad(from + ((to - from) * i) / steps)
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)])
  }
  return out
}

/** Quadratic Bézier from p0 to p1 with control point c */
function quad(p0: Pt, c: Pt, p1: Pt, steps = 14): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]])
  }
  return out
}

/** Join pieces (a point or a list of points) into one stroke */
function join(...parts: (Pt | readonly Pt[])[]): Stroke {
  const out: Pt[] = []
  for (const p of parts) {
    if (typeof p[0] === 'number') out.push(p as Pt)
    else out.push(...(p as readonly Pt[]))
  }
  return out
}

const P = (x: number, y: number): Pt => [x, y]
const line = (...pts: Pt[]): Stroke => pts

const round1 = (n: number) => Math.round(n * 10) / 10
const tidy = (s: Stroke): Stroke => s.map(([x, y]) => [round1(x), round1(y)] as Pt)

/* ------------------------------------------------------------------ lines, curves, shapes */

const g = (id: string, group: GlyphGroup, ...strokes: Stroke[]): Glyph => ({ id, group, strokes: strokes.map(tidy) })

export const LINE_GLYPHS: readonly Glyph[] = [
  g('line-h-mid', 'line', line(P(14, 50), P(86, 50))),
  g('line-h-high', 'line', line(P(14, 28), P(86, 28))),
  g('line-h-low', 'line', line(P(14, 72), P(86, 72))),
  g('line-v-mid', 'line', line(P(50, 14), P(50, 86))),
  g('line-v-left', 'line', line(P(28, 14), P(28, 86))),
  g('line-v-right', 'line', line(P(72, 14), P(72, 86))),
  g('line-d-down', 'line', line(P(18, 18), P(82, 82))),
  g('line-d-up', 'line', line(P(18, 82), P(82, 18))),
]

export const CURVE_GLYPHS: readonly Glyph[] = [
  g('curve-zigzag', 'curve', line(P(10, 68), P(30, 32), P(50, 68), P(70, 32), P(90, 68))),
  g('curve-wave', 'curve', join(Array.from({ length: 41 }, (_, i) => P(10 + (80 * i) / 40, 50 - 18 * Math.sin((i / 40) * Math.PI * 4))))),
  g('curve-arc', 'curve', quad(P(12, 72), P(50, 4), P(88, 72), 24)),
  g('curve-hills', 'curve', join(arc(31, 66, 21, 32, 180, 360, 14), arc(73, 66, 21, 32, 180, 360, 14))),
  g('curve-spiral', 'curve', join(Array.from({ length: 57 }, (_, i) => {
    const t = i / 56
    const a = rad(-90 - 720 * t)
    const r = 38 - 30 * t
    return P(50 + r * Math.cos(a), 50 + r * Math.sin(a))
  }))),
]

export const SHAPE_GLYPHS: readonly Glyph[] = [
  g('shape-circle', 'shape', arc(50, 50, 34, 34, -90, -450, 30)),
  g('shape-square', 'shape', line(P(20, 20), P(80, 20), P(80, 80), P(20, 80), P(20, 20))),
  g('shape-triangle', 'shape', line(P(50, 14), P(16, 82), P(84, 82), P(50, 14))),
]

/* ------------------------------------------------------------------ digits (box x 22..78, y 12..88) */

export const DIGIT_GLYPHS: readonly Glyph[] = [
  g('digit-0', 'digit', arc(50, 50, 26, 38, -90, -450, 30)),
  g('digit-1', 'digit', line(P(36, 28), P(52, 12), P(52, 88))),
  g('digit-2', 'digit', join(arc(50, 34, 24, 22, 180, 380, 14), P(26, 88), P(76, 88))),
  g('digit-3', 'digit', join(arc(48, 30, 22, 18, 200, 450, 14), arc(48, 68, 26, 20, 270, 510, 16))),
  g('digit-4', 'digit', line(P(60, 12), P(24, 64), P(78, 64)), line(P(60, 12), P(60, 88))),
  g('digit-5', 'digit', join(P(68, 12), P(32, 12), P(30, 44), arc(46, 64, 26, 24, 235, 500, 16))),
  g('digit-6', 'digit', join(quad(P(62, 14), P(24, 34), P(26, 66), 10), arc(50, 66, 24, 22, 180, -180, 24))),
  g('digit-7', 'digit', line(P(26, 14), P(76, 14), P(40, 88))),
  g('digit-8', 'digit', join(arc(50, 30, 20, 18, -45, -270, 16), arc(50, 68, 24, 20, 270, 630, 24))),
  g('digit-9', 'digit', join(arc(50, 34, 24, 22, 0, -360, 24), quad(P(74, 34), P(74, 70), P(36, 88), 10))),
]

/* ------------------------------------------------------------------ uppercase letters */

/**
 * Letters are drawn in a 100-high design box (y 12..88) and then squeezed to y 28..80, so there is room above for the
 * breve/circumflex of Ă Â Î and below for the comma of Ș Ț. The marks are defined directly in final coordinates.
 */
const FIT_FROM = 12
const FIT_TO = 28
const FIT_SPAN = 52 / 76
const fit = (s: Stroke): Stroke => s.map(([x, y]) => [x, FIT_TO + (y - FIT_FROM) * FIT_SPAN] as Pt)

const L = (id: string, ...strokes: Stroke[]): Glyph => g(`letter-${id}`, 'letter', ...strokes.map(fit))
/** a letter with marks that are already in final coordinates */
const LM = (id: string, base: Stroke[], ...marks: Stroke[]): Glyph => g(`letter-${id}`, 'letter', ...base.map(fit), ...marks)

const A_STROKES: Stroke[] = [line(P(50, 12), P(22, 88)), line(P(50, 12), P(78, 88)), line(P(33, 62), P(67, 62))]
const I_STROKES: Stroke[] = [line(P(50, 12), P(50, 88))]
const S_STROKES: Stroke[] = [join(arc(50, 31, 22, 19, -35, -270, 16), arc(50, 69, 24, 19, -90, 145, 16))]
const T_STROKES: Stroke[] = [line(P(22, 12), P(78, 12)), line(P(50, 12), P(50, 88))]

const BREVE = quad(P(36, 8), P(50, 24), P(64, 8), 10)
const CIRCUMFLEX = line(P(38, 17), P(50, 7), P(62, 17))
const COMMA_S = quad(P(53, 84), P(55, 92), P(47, 95), 8)
const COMMA_T = quad(P(52, 84), P(54, 92), P(46, 95), 8)

const ALPHABET_STROKES: Record<string, Stroke[]> = {
  B: [line(P(26, 12), P(26, 88)), join(P(26, 12), P(50, 12), arc(50, 30, 18, 18, -90, 90, 12), P(26, 48)), join(P(26, 48), P(54, 48), arc(54, 68, 22, 20, -90, 90, 12), P(26, 88))],
  C: [arc(54, 50, 28, 38, -40, -320, 24)],
  D: [line(P(26, 12), P(26, 88)), join(P(26, 12), P(46, 12), arc(46, 50, 32, 38, -90, 90, 16), P(26, 88))],
  E: [line(P(28, 12), P(28, 88)), line(P(28, 12), P(74, 12)), line(P(28, 50), P(66, 50)), line(P(28, 88), P(74, 88))],
  F: [line(P(28, 12), P(28, 88)), line(P(28, 12), P(74, 12)), line(P(28, 50), P(66, 50))],
  G: [join(arc(54, 50, 28, 38, -40, -350, 26), P(82, 52), P(56, 52))],
  H: [line(P(26, 12), P(26, 88)), line(P(74, 12), P(74, 88)), line(P(26, 50), P(74, 50))],
  J: [join(P(60, 12), P(60, 66), arc(40, 66, 20, 22, 0, 160, 10))],
  K: [line(P(28, 12), P(28, 88)), line(P(74, 12), P(28, 54)), line(P(44, 40), P(76, 88))],
  L: [line(P(30, 12), P(30, 88), P(74, 88))],
  M: [line(P(24, 88), P(24, 12), P(50, 60), P(76, 12), P(76, 88))],
  N: [line(P(26, 88), P(26, 12), P(74, 88), P(74, 12))],
  O: [arc(50, 50, 30, 38, -90, -450, 30)],
  P: [line(P(28, 12), P(28, 88)), join(P(28, 12), P(50, 12), arc(50, 32, 20, 20, -90, 90, 12), P(28, 52))],
  Q: [arc(50, 50, 30, 38, -90, -450, 30), line(P(56, 64), P(78, 88))],
  R: [line(P(28, 12), P(28, 88)), join(P(28, 12), P(50, 12), arc(50, 32, 20, 20, -90, 90, 12), P(28, 52)), line(P(48, 52), P(74, 88))],
  U: [join(P(26, 12), P(26, 58), arc(50, 58, 24, 30, 180, 0, 14), P(74, 12))],
  V: [line(P(24, 12), P(50, 88), P(76, 12))],
  W: [line(P(16, 12), P(33, 88), P(50, 30), P(67, 88), P(84, 12))],
  X: [line(P(26, 12), P(74, 88)), line(P(74, 12), P(26, 88))],
  Y: [line(P(24, 12), P(50, 52), P(50, 88)), line(P(76, 12), P(50, 52))],
  Z: [line(P(26, 12), P(74, 12), P(26, 88), P(74, 88))],
}

export const LETTER_GLYPHS: readonly Glyph[] = [
  L('A', ...A_STROKES),
  LM('Ă', A_STROKES, BREVE),
  LM('Â', A_STROKES, CIRCUMFLEX),
  ...(['B', 'C', 'D', 'E', 'F', 'G', 'H'] as const).map((id) => L(id, ...ALPHABET_STROKES[id])),
  L('I', ...I_STROKES),
  LM('Î', I_STROKES, CIRCUMFLEX),
  ...(['J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'] as const).map((id) => L(id, ...ALPHABET_STROKES[id])),
  L('S', ...S_STROKES),
  LM('Ș', S_STROKES, COMMA_S),
  L('T', ...T_STROKES),
  LM('Ț', T_STROKES, COMMA_T),
  ...(['U', 'V', 'W', 'X', 'Y', 'Z'] as const).map((id) => L(id, ...ALPHABET_STROKES[id])),
]

/** The Romanian alphabet in order (31 letters, comma-below Ș and Ț) */
export const TRACE_LETTERS = LETTER_GLYPHS.map((x) => x.id.slice('letter-'.length))

export const ALL_GLYPHS: readonly Glyph[] = [...LINE_GLYPHS, ...CURVE_GLYPHS, ...SHAPE_GLYPHS, ...DIGIT_GLYPHS, ...LETTER_GLYPHS]

const BY_ID = new Map(ALL_GLYPHS.map((x) => [x.id, x]))

export function glyphById(id: string): Glyph {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`unknown glyph ${id}`)
  return found
}
