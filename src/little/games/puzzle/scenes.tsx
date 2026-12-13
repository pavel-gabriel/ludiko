/**
 * The pictures of "Puzzle cu imagini": our own SVG scenes (400×300 units). A scene is a drawn background (meadow,
 * sea, road, sky, kitchen table, or a house drawn here) plus big system emoji composed on it. The puzzle cuts a scene
 * into pieces IN CODE: a piece is the same scene seen through a smaller `viewBox` (no image files, nothing third-party;
 * docs/LEGAL_CONTENT_POLICY.md `licence: OWN`). Every part of the picture has something in it (sun, clouds, flowers),
 * so even a corner piece is not a blank rectangle.
 */
import type { LittleLang } from '../../types'

export const SCENE_W = 400
export const SCENE_H = 300

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'

export type BgId = 'meadow' | 'sea' | 'road' | 'sky' | 'table' | 'village'
export type SceneCategory = 'animal' | 'vehicle' | 'fruit' | 'house'

export interface SceneItem {
  emoji: string
  x: number
  y: number
  size: number
}

export interface SceneDef {
  id: string
  category: SceneCategory
  bg: BgId
  /** Emoji shown small in the instruction card */
  emoji: string
  items: SceneItem[]
  /** Bare word and phrase with the article: "vacă" / "o vacă"; "cow" / "a cow" */
  name: Record<LittleLang, { word: string; phrase: string }>
}

const FLOWERS: SceneItem[] = [
  { emoji: '🌼', x: 48, y: 262, size: 40 },
  { emoji: '🌷', x: 352, y: 262, size: 40 },
]

const scene = (
  id: string,
  category: SceneCategory,
  bg: BgId,
  emoji: string,
  items: SceneItem[],
  ro: [string, string],
  en: [string, string],
): SceneDef => ({ id, category, bg, emoji, items, name: { ro: { word: ro[0], phrase: ro[1] }, en: { word: en[0], phrase: en[1] } } })

const big = (emoji: string, x = 200, y = 155, size = 190): SceneItem => ({ emoji, x, y, size })

export const SCENES: readonly SceneDef[] = [
  scene('cow', 'animal', 'meadow', '🐄', [big('🐄'), ...FLOWERS, { emoji: '🦋', x: 66, y: 140, size: 36 }], ['vacă', 'o vacă'], ['cow', 'a cow']),
  scene('dog', 'animal', 'meadow', '🐶', [big('🐶'), { emoji: '🦴', x: 330, y: 250, size: 44 }, ...FLOWERS.slice(0, 1)], ['cățel', 'un cățel'], ['puppy', 'a puppy']),
  scene('cat', 'animal', 'meadow', '🐱', [big('🐱'), { emoji: '🧶', x: 322, y: 250, size: 46 }, ...FLOWERS.slice(0, 1)], ['pisică', 'o pisică'], ['cat', 'a cat']),
  scene('rabbit', 'animal', 'meadow', '🐰', [big('🐰'), { emoji: '🥕', x: 330, y: 252, size: 44 }, ...FLOWERS.slice(0, 1)], ['iepure', 'un iepure'], ['rabbit', 'a rabbit']),
  scene('elephant', 'animal', 'meadow', '🐘', [big('🐘'), ...FLOWERS], ['elefant', 'un elefant'], ['elephant', 'an elephant']),
  scene('duck', 'animal', 'sea', '🦆', [big('🦆', 200, 125, 180), { emoji: '🐟', x: 70, y: 240, size: 44 }, { emoji: '🐠', x: 340, y: 255, size: 44 }], ['rață', 'o rață'], ['duck', 'a duck']),
  scene('fish', 'animal', 'sea', '🐠', [big('🐠', 200, 190, 190), { emoji: '🐟', x: 62, y: 240, size: 44 }, { emoji: '🦀', x: 345, y: 262, size: 40 }], ['pește', 'un pește'], ['fish', 'a fish']),
  scene('car', 'vehicle', 'road', '🚗', [big('🚗', 200, 190, 180), { emoji: '🌳', x: 52, y: 150, size: 70 }, { emoji: '🌳', x: 350, y: 150, size: 70 }], ['mașină', 'o mașină'], ['car', 'a car']),
  scene('bus', 'vehicle', 'road', '🚌', [big('🚌', 200, 190, 180), { emoji: '🌳', x: 52, y: 150, size: 70 }, { emoji: '🌳', x: 350, y: 150, size: 70 }], ['autobuz', 'un autobuz'], ['bus', 'a bus']),
  scene('train', 'vehicle', 'road', '🚂', [big('🚂', 200, 190, 180), { emoji: '🌳', x: 52, y: 150, size: 70 }, { emoji: '🌳', x: 350, y: 150, size: 70 }], ['tren', 'un tren'], ['train', 'a train']),
  scene('tractor', 'vehicle', 'meadow', '🚜', [big('🚜'), ...FLOWERS, { emoji: '🌾', x: 66, y: 150, size: 44 }], ['tractor', 'un tractor'], ['tractor', 'a tractor']),
  scene('plane', 'vehicle', 'sky', '✈️', [big('✈️', 200, 150, 180), { emoji: '☁️', x: 62, y: 66, size: 80 }, { emoji: '☁️', x: 338, y: 238, size: 74 }], ['avion', 'un avion'], ['plane', 'a plane']),
  scene('boat', 'vehicle', 'sea', '⛵', [big('⛵', 200, 120, 190), { emoji: '🐟', x: 62, y: 245, size: 44 }, { emoji: '🐠', x: 342, y: 258, size: 44 }], ['barcă', 'o barcă'], ['boat', 'a boat']),
  scene('apple', 'fruit', 'table', '🍎', [big('🍎', 200, 165, 190), { emoji: '🍃', x: 66, y: 250, size: 44 }, { emoji: '🍃', x: 340, y: 250, size: 44 }], ['măr', 'un măr'], ['apple', 'an apple']),
  scene('strawberry', 'fruit', 'table', '🍓', [big('🍓', 200, 165, 190), { emoji: '🍃', x: 66, y: 250, size: 44 }, { emoji: '🍃', x: 340, y: 250, size: 44 }], ['căpșună', 'o căpșună'], ['strawberry', 'a strawberry']),
  scene('banana', 'fruit', 'table', '🍌', [big('🍌', 200, 165, 190), { emoji: '🍃', x: 66, y: 250, size: 44 }, { emoji: '🍃', x: 340, y: 250, size: 44 }], ['banană', 'o banană'], ['banana', 'a banana']),
  scene('pear', 'fruit', 'table', '🍐', [big('🍐', 200, 165, 190), { emoji: '🍃', x: 66, y: 250, size: 44 }, { emoji: '🍃', x: 340, y: 250, size: 44 }], ['pară', 'o pară'], ['pear', 'a pear']),
  scene(
    'fruit-basket',
    'fruit',
    'table',
    '🧺',
    [
      { emoji: '🍎', x: 150, y: 150, size: 80 },
      { emoji: '🍌', x: 250, y: 140, size: 84 },
      { emoji: '🍇', x: 205, y: 100, size: 80 },
      { emoji: '🍓', x: 105, y: 185, size: 60 },
      { emoji: '🍐', x: 300, y: 185, size: 60 },
      { emoji: '🧺', x: 200, y: 215, size: 170 },
    ],
    ['coș cu fructe', 'un coș cu fructe'],
    ['fruit basket', 'a basket of fruit'],
  ),
  scene('house', 'house', 'village', '🏠', [{ emoji: '🌳', x: 345, y: 190, size: 100 }, { emoji: '🌼', x: 48, y: 268, size: 40 }, { emoji: '🌷', x: 120, y: 272, size: 36 }], ['casă', 'o casă'], ['house', 'a house']),
]

export const SCENE_IDS: readonly string[] = SCENES.map((s) => s.id)
export const getScene = (id: string): SceneDef => SCENES.find((s) => s.id === id) ?? SCENES[0]

/* ------------------------------------------------------------------ backgrounds */

const Sun = ({ x = 335, y = 55 }: { x?: number; y?: number }) => (
  <g>
    <circle cx={x} cy={y} r={42} fill="#FFF59D" opacity="0.6" />
    <circle cx={x} cy={y} r={28} fill="#FFD54F" />
  </g>
)

const Cloud = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <g fill="#FFFFFF" transform={`translate(${x} ${y}) scale(${s})`}>
    <ellipse cx="0" cy="0" rx="30" ry="14" />
    <ellipse cx="-18" cy="6" rx="20" ry="11" />
    <ellipse cx="20" cy="6" rx="22" ry="12" />
  </g>
)

function Background({ bg }: { bg: BgId }) {
  switch (bg) {
    case 'meadow':
      return (
        <g>
          <rect width="400" height="300" fill="#BFE6FF" />
          <Sun />
          <Cloud x={70} y={52} />
          <Cloud x={205} y={34} s={0.75} />
          <ellipse cx="90" cy="228" rx="200" ry="56" fill="#81C784" />
          <ellipse cx="360" cy="236" rx="150" ry="46" fill="#9CCC65" />
          <rect y="222" width="400" height="78" fill="#66BB6A" />
        </g>
      )
    case 'sea':
      return (
        <g>
          <rect width="400" height="300" fill="#BFE6FF" />
          <Sun />
          <Cloud x={72} y={44} s={0.9} />
          <rect y="105" width="400" height="195" fill="#29B6F6" />
          <rect y="205" width="400" height="95" fill="#0288D1" />
          <path d="M0 125q25-12 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" stroke="#FFFFFF" strokeWidth="4" opacity="0.7" />
          <path d="M0 215q25-10 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" stroke="#FFFFFF" strokeWidth="3" opacity="0.4" />
          <circle cx="34" cy="180" r="7" fill="#FFFFFF" opacity="0.55" />
          <circle cx="368" cy="170" r="9" fill="#FFFFFF" opacity="0.55" />
        </g>
      )
    case 'road':
      return (
        <g>
          <rect width="400" height="300" fill="#BFE6FF" />
          <Sun />
          <Cloud x={72} y={50} />
          <ellipse cx="110" cy="205" rx="210" ry="50" fill="#81C784" />
          <rect y="198" width="400" height="102" fill="#66BB6A" />
          <rect y="226" width="400" height="62" fill="#616161" />
          <path d="M0 257h400" stroke="#FFFFFF" strokeWidth="4" strokeDasharray="22 16" />
        </g>
      )
    case 'sky':
      return (
        <g>
          <rect width="400" height="300" fill="#64B5F6" />
          <Sun x={60} y={250} />
          <Cloud x={330} y={60} s={1.1} />
          <Cloud x={70} y={80} s={0.9} />
          <circle cx="340" cy="150" r="5" fill="#FFFFFF" opacity="0.5" />
        </g>
      )
    case 'table':
      return (
        <g>
          <rect width="400" height="300" fill="#FFF3E0" />
          <rect x="30" y="26" width="64" height="52" rx="4" fill="#C5E1A5" stroke="#8D6E63" strokeWidth="5" />
          <circle cx="62" cy="52" r="10" fill="#FFD54F" />
          <rect x="306" y="22" width="70" height="70" rx="4" fill="#BFE6FF" stroke="#8D6E63" strokeWidth="6" />
          <path d="M341 22v70M306 57h70" stroke="#8D6E63" strokeWidth="4" />
          <rect y="212" width="400" height="88" fill="#A1887F" />
          <rect y="212" width="400" height="8" fill="#8D6E63" />
        </g>
      )
    case 'village':
      return (
        <g>
          <rect width="400" height="300" fill="#BFE6FF" />
          <Sun />
          <Cloud x={70} y={52} />
          <Cloud x={205} y={36} s={0.7} />
          <rect y="218" width="400" height="82" fill="#66BB6A" />
          {/* the house: body, roof, chimney, door, windows */}
          <g stroke="#3A3A3A" strokeWidth="4" strokeLinejoin="round">
            <rect x="248" y="70" width="22" height="46" fill="#A1887F" />
            <rect x="88" y="128" width="224" height="108" fill="#FFCC80" />
            <polygon points="72,132 200,40 328,132" fill="#E53935" />
            <rect x="178" y="170" width="44" height="66" rx="4" fill="#8D6E63" />
            <rect x="108" y="150" width="48" height="44" rx="3" fill="#BFE6FF" />
            <rect x="244" y="150" width="48" height="44" rx="3" fill="#BFE6FF" />
            <path d="M132 150v44M108 172h48M268 150v44M244 172h48" fill="none" strokeWidth="3" />
            <circle cx="212" cy="204" r="3" fill="#FFD54F" stroke="none" />
          </g>
        </g>
      )
  }
}

/** The whole scene at 400×300 units: put it in an `<svg viewBox>`; a puzzle piece uses a smaller viewBox */
export function SceneArt({ scene }: { scene: SceneDef }) {
  return (
    <g>
      <Background bg={scene.bg} />
      {scene.items.map((it, i) => (
        <text key={i} x={it.x} y={it.y} fontSize={it.size} textAnchor="middle" dominantBaseline="central" fontFamily={EMOJI_FONT}>
          {it.emoji}
        </text>
      ))}
    </g>
  )
}

/** A rectangle of the scene as an `<svg>` of `w`×`h` px (the whole picture when the box is the whole scene) */
export function ScenePiece({ scene, vx, vy, vw, vh, w, h }: { scene: SceneDef; vx: number; vy: number; vw: number; vh: number; w: number; h: number }) {
  return (
    <svg width={w} height={h} viewBox={`${vx} ${vy} ${vw} ${vh}`} preserveAspectRatio="none" aria-hidden="true" style={{ display: 'block' }}>
      <SceneArt scene={scene} />
    </svg>
  )
}
