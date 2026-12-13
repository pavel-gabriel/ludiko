/**
 * Own art for the little-kids games (docs/LEGAL_CONTENT_POLICY.md: drawn here, `licence: OWN`; emoji come from the
 * device's system font, so no third-party asset ships and nothing goes into content/credits.json).
 *
 *  - ShapeSvg   cerc, pătrat, triunghi, dreptunghi, stea, inimă, oval, romb in any colour of lexicon.ts
 *  - ToySvg     balon, minge, cub, floare, pește, mașinuță, tricou in any colour
 *  - BasketSvg  a basket with a coloured band and an optional shape badge (sorting games)
 *  - PaintBlob  a round paint splash (the "colour" answer)
 *  - DotCard    a dice-like card with 1–10 dots
 *  - Picture    draws a `LittlePicture` (the instruction picture)
 *
 * Every drawing is a plain SVG with a dark outline, so white and yellow stay visible on the light background.
 */
import type { CSSProperties } from 'react'
import { COLORS } from './lexicon'
import type { ColorId, LittlePicture, ShapeId, ToyId } from './types'

export { COLORS, PLAY_COLORS, FIRST_COLORS, SHAPES, SHAPE_IDS, FIRST_SHAPES, TOYS, TOY_IDS, THINGS, WORDS } from './lexicon'

const INK = '#3A3A3A'
const SW = 3

interface ArtProps {
  size?: number
  className?: string
  /** Accessible name; omit for decoration (the button around it carries the name) */
  label?: string
  style?: CSSProperties
}

const a11y = (label?: string) => (label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true as const })

/** Points of a 5-point star centred in the 100×100 box */
function starPoints(outer = 46, inner = 20): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(52 + r * Math.sin(a)).toFixed(1)}`)
  }
  return pts.join(' ')
}
const STAR = starPoints()
const HEART = 'M50 88 C22 68 6 52 6 33 C6 18 17 9 30 9 C40 9 47 15 50 23 C53 15 60 9 70 9 C83 9 94 18 94 33 C94 52 78 68 50 88 Z'

export function ShapePath({ shape, fill }: { shape: ShapeId; fill: string }) {
  const p = { fill, stroke: INK, strokeWidth: SW, strokeLinejoin: 'round' as const }
  switch (shape) {
    case 'circle':
      return <circle cx="50" cy="50" r="42" {...p} />
    case 'square':
      return <rect x="10" y="10" width="80" height="80" rx="6" {...p} />
    case 'triangle':
      return <polygon points="50,8 93,88 7,88" {...p} />
    case 'rectangle':
      return <rect x="4" y="24" width="92" height="52" rx="6" {...p} />
    case 'star':
      return <polygon points={STAR} {...p} />
    case 'heart':
      return <path d={HEART} {...p} />
    case 'oval':
      return <ellipse cx="50" cy="50" rx="45" ry="30" {...p} />
    case 'rhombus':
      return <polygon points="50,5 91,50 50,95 9,50" {...p} />
  }
}

export function ShapeSvg({ shape, color = 'blue', size = 96, className, label, style }: ArtProps & { shape: ShapeId; color?: ColorId }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={style} {...a11y(label)}>
      <ShapePath shape={shape} fill={COLORS[color].hex} />
    </svg>
  )
}

/** A light or dark veil over the base colour (3D faces, highlights) */
const Veil = ({ d, white, o }: { d: string; white?: boolean; o: number }) => <path d={d} fill={white ? '#FFFFFF' : '#000000'} opacity={o} />

function ToyPaths({ toy, fill }: { toy: ToyId; fill: string }) {
  const p = { fill, stroke: INK, strokeWidth: SW, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  switch (toy) {
    case 'balloon':
      return (
        <>
          <path d="M50 70 C50 80 44 84 48 96" fill="none" stroke={INK} strokeWidth={2} />
          <polygon points="45,72 55,72 50,64" {...p} />
          <ellipse cx="50" cy="36" rx="28" ry="32" {...p} />
          <ellipse cx="40" cy="24" rx="6" ry="10" fill="#FFFFFF" opacity={0.45} />
        </>
      )
    case 'ball':
      return (
        <>
          <circle cx="50" cy="50" r="42" {...p} />
          <path d="M12 44 C35 58 65 58 88 44 L88 56 C65 70 35 70 12 56 Z" fill="#FFFFFF" opacity={0.85} stroke={INK} strokeWidth={2} />
          <circle cx="36" cy="30" r="7" fill="#FFFFFF" opacity={0.45} />
        </>
      )
    case 'block':
      return (
        <>
          <path d="M14 34 L34 16 L88 16 L68 34 Z" {...p} />
          <Veil d="M14 34 L34 16 L88 16 L68 34 Z" white o={0.35} />
          <path d="M68 34 L88 16 L88 70 L68 88 Z" {...p} />
          <Veil d="M68 34 L88 16 L88 70 L68 88 Z" o={0.22} />
          <rect x="14" y="34" width="54" height="54" {...p} />
        </>
      )
    case 'flower':
      return (
        <>
          <path d="M50 58 L50 96" stroke="#2E7D32" strokeWidth={5} />
          <path d="M50 84 C40 76 30 78 26 84 C34 90 44 90 50 84 Z" fill="#43A047" stroke={INK} strokeWidth={2} />
          {[0, 72, 144, 216, 288].map((deg) => (
            <ellipse key={deg} cx="50" cy="20" rx="13" ry="19" transform={`rotate(${deg} 50 40)`} {...p} />
          ))}
          <circle cx="50" cy="40" r="11" fill={fill === COLORS.yellow.hex ? '#FB8C00' : '#FDD835'} stroke={INK} strokeWidth={SW} />
        </>
      )
    case 'fish':
      return (
        <>
          <polygon points="70,50 94,30 94,70" {...p} />
          <ellipse cx="44" cy="50" rx="36" ry="24" {...p} />
          <circle cx="26" cy="44" r="5" fill="#FFFFFF" stroke={INK} strokeWidth={2} />
          <circle cx="25" cy="44" r="2.2" fill={INK} />
          <path d="M44 34 C52 42 52 58 44 66" fill="none" stroke={INK} strokeWidth={2} opacity={0.6} />
        </>
      )
    case 'car':
      return (
        <>
          <path d="M28 50 L38 30 L66 30 L76 50 Z" {...p} />
          <path d="M40 34 L36 48 L50 48 L50 34 Z M54 34 L54 48 L70 48 L64 34 Z" fill="#E3F2FD" stroke={INK} strokeWidth={2} />
          <rect x="6" y="48" width="88" height="26" rx="10" {...p} />
          <circle cx="28" cy="76" r="11" fill={INK} />
          <circle cx="72" cy="76" r="11" fill={INK} />
          <circle cx="28" cy="76" r="4" fill="#BDBDBD" />
          <circle cx="72" cy="76" r="4" fill="#BDBDBD" />
        </>
      )
    case 'tshirt':
      return (
        <>
          <path d="M36 10 L18 18 L4 38 L20 48 L26 40 L26 92 L74 92 L74 40 L80 48 L96 38 L82 18 L64 10 C60 20 40 20 36 10 Z" {...p} />
          <path d="M36 10 C40 20 60 20 64 10" fill="none" stroke={INK} strokeWidth={2} />
        </>
      )
  }
}

export function ToySvg({ toy, color, size = 96, className, label, style }: ArtProps & { toy: ToyId; color: ColorId }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={style} {...a11y(label)}>
      <ToyPaths toy={toy} fill={COLORS[color].hex} />
    </svg>
  )
}

/** A basket: woven body, a band in `color`, and a shape badge when sorting by shape */
export function BasketSvg({ color, shape, shapeColor, size = 120, className, label }: ArtProps & { color?: ColorId; shape?: ShapeId; shapeColor?: ColorId }) {
  const band = color ? COLORS[color].hex : '#C8A27A'
  return (
    <svg viewBox="0 0 120 100" width={size} height={(size * 100) / 120} className={className} {...a11y(label)}>
      <path d="M22 34 C22 6 98 6 98 34" fill="none" stroke="#8D6E63" strokeWidth={6} strokeLinecap="round" />
      <path d="M8 34 L112 34 L100 94 L20 94 Z" fill="#D7B48A" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <path d="M14 50 L106 50 M18 66 L102 66 M20 80 L100 80" stroke="#A9825A" strokeWidth={2} />
      <rect x="6" y="30" width="108" height="14" rx="5" fill={band} stroke={INK} strokeWidth={SW} />
      {shape && (
        <g transform="translate(40 48) scale(0.4)">
          <rect x="-4" y="-4" width="108" height="108" rx="20" fill="#FFFFFF" stroke={INK} strokeWidth={4} />
          <ShapePath shape={shape} fill={shapeColor ? COLORS[shapeColor].hex : '#9E9E9E'} />
        </g>
      )}
    </svg>
  )
}

/** A round paint splash in `color` */
export function PaintBlob({ color, size = 88, className, label }: ArtProps & { color: ColorId }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} {...a11y(label)}>
      <path
        d="M50 6 C62 6 64 16 74 14 C86 12 94 24 90 36 C88 44 96 50 94 60 C92 72 80 74 76 84 C72 94 58 96 50 92 C40 96 26 94 22 84 C18 74 6 70 8 58 C10 48 4 42 8 32 C12 20 26 14 34 16 C42 18 40 6 50 6 Z"
        fill={COLORS[color].hex}
        stroke={INK}
        strokeWidth={SW}
      />
      <ellipse cx="36" cy="32" rx="9" ry="6" fill="#FFFFFF" opacity={0.4} />
    </svg>
  )
}

/** Dot positions (in a 100×100 card) for 1–10, dice-like so small numbers can be seen at a glance */
export function dotPositions(n: number): [number, number][] {
  const L = 28, C = 50, R = 72, T = 26, M = 50, B = 74
  const table: Record<number, [number, number][]> = {
    1: [[C, M]],
    2: [[L, T], [R, B]],
    3: [[L, T], [C, M], [R, B]],
    4: [[L, T], [R, T], [L, B], [R, B]],
    5: [[L, T], [R, T], [C, M], [L, B], [R, B]],
    6: [[L, T], [R, T], [L, M], [R, M], [L, B], [R, B]],
    7: [[L, T], [R, T], [L, M], [C, M], [R, M], [L, B], [R, B]],
    8: [[L, 20], [R, 20], [L, 40], [R, 40], [L, 60], [R, 60], [L, 80], [R, 80]],
    9: [[L, T], [C, T], [R, T], [L, M], [C, M], [R, M], [L, B], [C, B], [R, B]],
    10: [[22, 30], [36, 30], [50, 30], [64, 30], [78, 30], [22, 70], [36, 70], [50, 70], [64, 70], [78, 70]],
  }
  return table[Math.max(1, Math.min(10, Math.round(n)))] ?? []
}

export function DotCard({ n, size = 96, className, label }: ArtProps & { n: number }) {
  const r = n > 6 ? 6.5 : 8.5
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} {...a11y(label)}>
      <rect x="4" y="4" width="92" height="92" rx="16" fill="#FFFFFF" stroke={INK} strokeWidth={SW} />
      {dotPositions(n).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#E53935" />
      ))}
    </svg>
  )
}

/** Emoji with the system emoji font, at a given size */
export function Emoji({ emoji, size = 64, className }: { emoji: string; size?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={className} style={{ fontSize: size, lineHeight: 1, fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' }}>
      {emoji}
    </span>
  )
}

/** Draws an instruction picture */
export function Picture({ picture, size = 72 }: { picture: LittlePicture; size?: number }) {
  switch (picture.kind) {
    case 'shape':
      return <ShapeSvg shape={picture.shape} color={picture.color ?? 'blue'} size={size} />
    case 'toy':
      return <ToySvg toy={picture.toy} color={picture.color} size={size} />
    case 'color':
      return <PaintBlob color={picture.color} size={size} />
    case 'number':
      return (
        <span aria-hidden="true" className="font-extrabold leading-none text-ludiko-text" style={{ fontSize: size * 0.9 }}>
          {picture.n}
        </span>
      )
    case 'emoji':
      return (
        <span aria-hidden="true" className="flex flex-wrap justify-center">
          {Array.from({ length: Math.max(1, Math.min(picture.count ?? 1, 10)) }, (_, i) => (
            <Emoji key={i} emoji={picture.emoji} size={picture.count && picture.count > 3 ? size * 0.45 : size * 0.8} />
          ))}
        </span>
      )
    case 'none':
      return null
  }
}
