/**
 * Drawing of the pictures of "Potriviri și perechi": system emoji, plus two small own SVG drawings (toothbrush and
 * toothpaste: there is no old, widely supported emoji for the toothpaste). A shadow is the SAME picture painted as
 * a dark shape with a CSS filter.
 */
import { Emoji } from '../../art'
import type { Visual } from './data'

const INK = '#3A3A3A'

function BrushSvg({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <g transform="rotate(-35 50 50)" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <rect x="6" y="43" width="62" height="14" rx="7" fill="#29B6F6" />
        <rect x="64" y="38" width="28" height="24" rx="6" fill="#0288D1" />
        <rect x="68" y="26" width="22" height="14" rx="3" fill="#FFFFFF" />
        <path d="M73 26v14M79 26v14M85 26v14" fill="none" strokeWidth="2" />
      </g>
    </svg>
  )
}

function PasteSvg({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <g transform="rotate(-35 50 50)" stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <rect x="6" y="36" width="10" height="28" rx="2" fill="#90A4AE" />
        <path d="M14 34h56l8 10v12l-8 10H14z" fill="#FFFFFF" />
        <rect x="26" y="44" width="38" height="12" fill="#E53935" stroke="none" />
        <rect x="78" y="43" width="14" height="14" rx="3" fill="#1E88E5" />
        <path d="M92 50c8 0 8-8 0-8" fill="none" stroke="#FFFFFF" strokeWidth="5" />
      </g>
    </svg>
  )
}

/** One picture in a box of `size` px; `shadow` paints it as a dark silhouette */
export function DrawVisual({ visual, size, shadow = false }: { visual: Visual; size: number; shadow?: boolean }) {
  const filter = shadow ? { filter: 'brightness(0)', opacity: 0.6 } : undefined
  return (
    <span className="inline-flex items-center justify-center" style={{ width: size, height: size, ...filter }} aria-hidden="true" data-shadow={shadow ? 'true' : undefined}>
      {visual.kind === 'art' ? (
        visual.art === 'brush' ? <BrushSvg size={size * 0.9} /> : <PasteSvg size={size * 0.9} />
      ) : (
        <Emoji emoji={visual.emoji} size={size * 0.72 * (visual.scale ?? 1)} />
      )}
    </span>
  )
}
