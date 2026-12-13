/**
 * Own SVG art of "Mare și mic, sus și jos" (docs/LEGAL_CONTENT_POLICY.md: drawn here, `licence: OWN`): pencils, ribbons,
 * trees, flowers, books, glasses, mugs, a cat, a box, a table, a tree and the little scenes with them.
 * Every drawing is plain SVG with a dark outline, like src/little/art.tsx.
 */
import type { PositionId } from '../../agreement'

const INK = '#3A3A3A'
const SW = 3
const COLORS = ['#E53935', '#1E88E5', '#43A047', '#FB8C00', '#8E24AA', '#F06292']

/** A pencil lying down: `w` px long, `h` px thick, in colour `c` */
export function PencilSvg({ w, h = 30, color }: { w: number; h?: number; color: string }) {
  const tip = Math.min(h, w / 3)
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <rect x="2" y="2" width={w - tip - 4} height={h - 4} rx="4" fill={color} stroke={INK} strokeWidth={SW} />
      <rect x="2" y="2" width="10" height={h - 4} rx="3" fill="#F8BBD0" stroke={INK} strokeWidth={SW} />
      <polygon points={`${w - tip - 2},2 ${w - 2},${h / 2} ${w - tip - 2},${h - 2}`} fill="#F5DEB3" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <polygon points={`${w - 9},${h / 2 - 3} ${w - 2},${h / 2} ${w - 9},${h / 2 + 3}`} fill={INK} />
    </svg>
  )
}

/** A ribbon lying down with a notched end */
export function RibbonSvg({ w, h = 30, color }: { w: number; h?: number; color: string }) {
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polygon points={`2,2 ${w - 2},2 ${w - 12},${h / 2} ${w - 2},${h - 2} 2,${h - 2}`} fill={color} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <path d={`M10 ${h / 2} H${w - 24}`} stroke="#FFFFFF" strokeWidth={3} strokeDasharray="6 6" opacity={0.7} />
    </svg>
  )
}

/** A tree: `h` px tall in total, trunk `tw` px wide, round green top */
export function TreeSvg({ h, tw = 18, cw = 70, shade = 0 }: { h: number; tw?: number; cw?: number; shade?: number }) {
  const W = Math.max(cw, tw) + 8
  const top = Math.min(cw * 0.95, h * 0.55)
  const green = ['#43A047', '#66BB6A', '#2E7D32'][shade % 3]
  return (
    <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} aria-hidden="true">
      <rect x={(W - tw) / 2} y={top * 0.6} width={tw} height={h - top * 0.6 - 2} rx={Math.min(5, tw / 3)} fill="#8D6E63" stroke={INK} strokeWidth={SW} />
      <ellipse cx={W / 2} cy={top / 2 + 3} rx={cw / 2} ry={top / 2} fill={green} stroke={INK} strokeWidth={SW} />
    </svg>
  )
}

/** A flower on a stem: `h` px tall in total */
export function TallFlowerSvg({ h, color = '#F06292' }: { h: number; color?: string }) {
  const W = 56
  return (
    <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} aria-hidden="true">
      <path d={`M28 ${h - 2} V30`} stroke="#2E7D32" strokeWidth={5} strokeLinecap="round" />
      <path d={`M28 ${h * 0.7} C16 ${h * 0.62} 8 ${h * 0.66} 6 ${h * 0.72} C14 ${h * 0.78} 24 ${h * 0.78} 28 ${h * 0.7} Z`} fill="#43A047" stroke={INK} strokeWidth={2} />
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse key={deg} cx="28" cy="13" rx="9" ry="13" transform={`rotate(${deg} 28 26)`} fill={color} stroke={INK} strokeWidth={2.5} />
      ))}
      <circle cx="28" cy="26" r="8" fill="#FDD835" stroke={INK} strokeWidth={2.5} />
    </svg>
  )
}

/** A book standing on a shelf, seen from the spine: `w` px thick, `h` px tall */
export function BookSvg({ w, h = 120, color }: { w: number; h?: number; color: string }) {
  return (
    <svg width={w + 4} height={h} viewBox={`0 0 ${w + 4} ${h}`} aria-hidden="true">
      <rect x="2" y="2" width={w} height={h - 4} rx="3" fill={color} stroke={INK} strokeWidth={SW} />
      <rect x="2" y={h * 0.18} width={w} height="7" fill="#FFFFFF" opacity={0.75} />
      <rect x="2" y={h * 0.78} width={w} height="7" fill="#FFFFFF" opacity={0.75} />
    </svg>
  )
}

/** A glass (or a mug with a handle) filled to `level` (0–1) with water */
export function GlassSvg({ level, mug = false, size = 110 }: { level: number; mug?: boolean; size?: number }) {
  const top = 14
  const bottom = 96
  const inner = bottom - top - 6
  const water = Math.max(0, Math.min(1, level)) * inner
  return (
    <svg viewBox="0 0 100 110" width={size} height={(size * 110) / 100} aria-hidden="true">
      {mug && <path d="M76 36 C98 34 98 74 74 74" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />}
      <clipPath id={`glass-${mug ? 'm' : 'g'}`}>
        <path d={mug ? 'M22 14 H78 V90 Q78 98 70 98 H30 Q22 98 22 90 Z' : 'M20 14 H80 L72 90 Q71 98 63 98 H37 Q29 98 28 90 Z'} />
      </clipPath>
      <g clipPath={`url(#glass-${mug ? 'm' : 'g'})`}>
        <rect x="0" y={bottom - 3 - water} width="100" height={water + 6} fill="#4FC3F7" />
        {water > 6 && <rect x="0" y={bottom - 3 - water} width="100" height="4" fill="#FFFFFF" opacity={0.6} />}
      </g>
      <path
        d={mug ? 'M22 14 H78 V90 Q78 98 70 98 H30 Q22 98 22 90 Z' : 'M20 14 H80 L72 90 Q71 98 63 98 H37 Q29 98 28 90 Z'}
        fill="#FFFFFF"
        fillOpacity={0.2}
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export const itemColor = (i: number): string => COLORS[i % COLORS.length]

/* ------------------------------------------------------------------ the cat and the places */

/** A sitting cat centred on (0, 0), about 60 × 56 */
export function Cat({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? 'scale(-1 1)' : undefined}>
      <path d="M16 18 C34 20 38 4 24 -2" fill="none" stroke="#F5A25D" strokeWidth={7} strokeLinecap="round" />
      <path d="M16 18 C34 20 38 4 24 -2" fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" opacity={0.4} />
      <ellipse cx="2" cy="14" rx="20" ry="15" fill="#F5A25D" stroke={INK} strokeWidth={SW} />
      <ellipse cx="-12" cy="25" rx="7" ry="4.5" fill="#FFD3A8" stroke={INK} strokeWidth={2} />
      <ellipse cx="10" cy="25" rx="7" ry="4.5" fill="#FFD3A8" stroke={INK} strokeWidth={2} />
      <polygon points="-18,-12 -14,-30 -4,-18" fill="#F5A25D" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <polygon points="10,-18 14,-30 22,-12" fill="#F5A25D" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <circle cx="2" cy="-6" r="19" fill="#F5A25D" stroke={INK} strokeWidth={SW} />
      <circle cx="-5" cy="-9" r="2.6" fill={INK} />
      <circle cx="9" cy="-9" r="2.6" fill={INK} />
      <polygon points="0,-3 5,-3 2.5,0" fill="#E57373" />
      <path d="M-20 -3 L-8 -1 M-20 3 L-8 1 M24 -3 L12 -1 M24 3 L12 1" stroke={INK} strokeWidth={1.4} />
    </g>
  )
}

export type LandmarkId = 'box' | 'table' | 'tree'

export const SCENE_W = 300
export const SCENE_H = 220

export interface Spot {
  x: number
  y: number
  s: number
  /** drawn before the landmark (it is behind it) */
  back?: boolean
  flip?: boolean
}

/** Where a cat sits for each position, per landmark (scene 300 × 220, ground at y = 196) */
export const SPOTS: Record<LandmarkId, Partial<Record<PositionId, Spot>>> = {
  box: {
    on: { x: 120, y: 80, s: 1 },
    in: { x: 120, y: 96, s: 1, back: true },
    beside: { x: 258, y: 164, s: 1, flip: true },
    behind: { x: 192, y: 156, s: 0.85, back: true },
    front: { x: 112, y: 176, s: 1 },
  },
  table: {
    on: { x: 140, y: 72, s: 1 },
    under: { x: 140, y: 160, s: 0.85 },
    beside: { x: 262, y: 164, s: 1, flip: true },
  },
  tree: {
    beside: { x: 252, y: 166, s: 1, flip: true },
    behind: { x: 148, y: 150, s: 0.85, back: true },
    front: { x: 90, y: 176, s: 1 },
  },
}

/** Positions each landmark allows */
export const POSITIONS_OF: Record<LandmarkId, PositionId[]> = {
  box: ['on', 'in', 'beside', 'behind', 'front'],
  table: ['on', 'under', 'beside'],
  tree: ['beside', 'behind', 'front'],
}

/** Two cats that would be drawn on top of each other: never in the same scene */
export const CLASHES: readonly [PositionId, PositionId][] = [['on', 'in']]

export function LandmarkSvg({ id }: { id: LandmarkId }) {
  switch (id) {
    case 'box':
      return (
        <g>
          <rect x="62" y="116" width="116" height="80" rx="6" fill="#D7A86E" stroke={INK} strokeWidth={SW} />
          <rect x="56" y="108" width="128" height="18" rx="5" fill="#E8C089" stroke={INK} strokeWidth={SW} />
          <rect x="102" y="140" width="36" height="12" rx="6" fill="#B98547" stroke={INK} strokeWidth={2} />
        </g>
      )
    case 'table':
      return (
        <g>
          <rect x="70" y="116" width="12" height="80" rx="3" fill="#A9825A" stroke={INK} strokeWidth={SW} />
          <rect x="198" y="116" width="12" height="80" rx="3" fill="#A9825A" stroke={INK} strokeWidth={SW} />
          <rect x="60" y="100" width="160" height="18" rx="6" fill="#D7A86E" stroke={INK} strokeWidth={SW} />
        </g>
      )
    case 'tree':
      return (
        <g>
          <rect x="102" y="86" width="36" height="110" rx="6" fill="#8D6E63" stroke={INK} strokeWidth={SW} />
          <ellipse cx="120" cy="64" rx="56" ry="50" fill="#43A047" stroke={INK} strokeWidth={SW} />
          <ellipse cx="100" cy="50" rx="10" ry="7" fill="#FFFFFF" opacity={0.25} />
        </g>
      )
  }
}

export function SceneGround() {
  return (
    <g>
      <rect x="0" y="196" width={SCENE_W} height={SCENE_H - 196} fill="#A5D6A7" />
      <path d={`M0 196 H${SCENE_W}`} stroke="#66BB6A" strokeWidth={3} />
    </g>
  )
}

