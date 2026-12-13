/** The three ordering activities: "Turnul", "Scara de bețe" and "Nuanțe" (all on OrderBoard). */
import { countWord } from '../../agreement'
import type { TaskFeedback } from '../../useTaskFeedback'
import type { LittleKit } from '../../types'
import OrderBoard, { type OrderPiece } from './OrderBoard'
import { WOOD, say, shadeCss, type RodsTask, type ShadesTask, type TowerTask } from './generator'

const darker = 'rgba(60,40,20,0.55)'

/* ------------------------------------------------------------------ Turnul */

function CubeShape({ x, y, edge, tone }: { x: number; y: number; edge: number; tone: string }) {
  return (
    <g>
      <rect x={x} y={y} width={edge} height={edge} rx={Math.min(4, edge / 6)} fill={tone} stroke={darker} strokeWidth={2} />
      <rect x={x + 2} y={y + 2} width={edge - 4} height={Math.max(3, edge * 0.18)} rx={2} fill="#FFFFFF" opacity={0.3} />
      <rect x={x + 2} y={y + edge - Math.max(4, edge * 0.14) - 2} width={edge - 4} height={Math.max(3, edge * 0.14)} rx={2} fill="#000000" opacity={0.1} />
    </g>
  )
}

export function Tower({ task, kit, fb }: { task: TowerTask; kit: LittleKit; fb: TaskFeedback }) {
  const tone = WOOD.tones[task.tone]
  const pieces: (OrderPiece & { edge: number })[] = task.cubes.map((c) => ({
    id: c.id,
    rank: c.rank,
    edge: c.edge,
    label: kit.lang === 'ro' ? `cub ${c.rank}` : `cube ${c.rank}`,
  }))
  return (
    <OrderBoard
      testId="mont-tower"
      pieces={pieces}
      kit={kit}
      fb={fb}
      wrongSay={say.towerWrong(kit.lang)}
      doneSay={say.towerDone(kit.lang)}
      boardLabel={kit.lang === 'ro' ? 'Turnul' : 'The tower'}
      drawTray={(p) => (
        <svg width={p.edge + 4} height={p.edge + 4} viewBox={`0 0 ${p.edge + 4} ${p.edge + 4}`} aria-hidden="true">
          <CubeShape x={2} y={2} edge={p.edge} tone={tone} />
        </svg>
      )}
      drawBoard={(placed, rejected) => {
        let y = 296
        return (
          <svg viewBox="0 0 220 304" className="h-[300px] w-full max-w-[220px]" aria-hidden="true">
            <rect x="20" y="296" width="180" height="6" rx="3" fill={WOOD.matEdge} />
            {placed.map((c, i) => {
              const e = (c as (typeof pieces)[number]).edge
              y -= e
              return (
                <g key={c.id} className={i === placed.length - 1 ? 'mont-settle' : ''}>
                  <CubeShape x={110 - e / 2} y={y} edge={e} tone={tone} />
                </g>
              )
            })}
            {rejected && (
              <g className="little-wiggle mont-slow mont-lean" style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}>
                <CubeShape x={110 - (rejected as (typeof pieces)[number]).edge / 2 + 8} y={y - (rejected as (typeof pieces)[number]).edge} edge={(rejected as (typeof pieces)[number]).edge} tone={tone} />
              </g>
            )}
          </svg>
        )
      }}
    />
  )
}

/* ------------------------------------------------------------------ Scara de bețe (number rods) */

/** One rod: `len` units of alternating red and blue */
function Rod({ len, unit, h }: { len: number; unit: number; h: number }) {
  return (
    <svg width={len * unit + 2} height={h + 2} viewBox={`0 0 ${len * unit + 2} ${h + 2}`} aria-hidden="true">
      {Array.from({ length: len }, (_, i) => (
        <rect key={i} x={1 + i * unit} y={1} width={unit} height={h} fill={i % 2 === 0 ? WOOD.red : WOOD.blue} stroke={darker} strokeWidth={1.5} />
      ))}
    </svg>
  )
}

export function Rods({ task, kit, fb }: { task: RodsTask; kit: LittleKit; fb: TaskFeedback }) {
  const n = task.n
  const unit = Math.floor(126 / n)
  const rowH = n <= 5 ? 32 : n <= 8 ? 26 : 22
  const pieces: (OrderPiece & { len: number })[] = task.rods.map((r) => ({
    id: r.id,
    rank: r.len,
    len: r.len,
    label: countWord(r.len, kit.lang),
    spoken: countWord(r.len, kit.lang),
  }))
  const row = (len: number, i: number, cls = '', spin = false) => (
    <div key={`${len}-${i}`} className={`flex items-center gap-2 ${cls}`} style={{ height: rowH + 2 }}>
      <Rod len={len} unit={unit} h={rowH - 4} />
      <span className={`text-xl font-extrabold ${spin ? 'text-ludiko-text/40' : 'text-ludiko-text'}`} style={{ color: WOOD.ink }}>
        {len}
      </span>
    </div>
  )
  return (
    <OrderBoard
      testId="mont-rods"
      pieces={pieces}
      kit={kit}
      fb={fb}
      wrongSay={say.rodsWrong(kit.lang)}
      doneSay={say.rodsDone(n, kit.lang)}
      boardLabel={kit.lang === 'ro' ? 'Scara' : 'The stair'}
      trayClass="grid grid-cols-2 gap-1"
      trayItemClass={n <= 5 ? 'min-h-[60px] w-full items-center justify-start px-2' : 'min-h-[46px] w-full items-center justify-start px-2'}
      drawTray={(p) => <Rod len={p.len} unit={unit} h={rowH - 4} />}
      drawBoard={(placed, rejected) => (
        <div className="flex flex-col items-start justify-start" style={{ minHeight: n * (rowH + 2) + 4 }}>
          {placed.map((p, i) => row((p as (typeof pieces)[number]).len, i, i === placed.length - 1 ? 'mont-settle' : ''))}
          {rejected && row((rejected as (typeof pieces)[number]).len, placed.length, 'little-wiggle mont-slow', true)}
        </div>
      )}
    />
  )
}

/* ------------------------------------------------------------------ Nuanțe (dark → light) */

export function Shades({ task, kit, fb }: { task: ShadesTask; kit: LittleKit; fb: TaskFeedback }) {
  const f = task.family
  const pieces: (OrderPiece & { l: number })[] = task.tablets.map((t) => ({
    id: t.id,
    rank: t.rank,
    l: t.l,
    label: kit.lang === 'ro' ? `nuanța ${t.rank}` : `shade ${t.rank}`,
  }))
  const tablet = (l: number, cls = '', style = {}) => (
    <div className={`rounded-xl border-2 ${cls}`} style={{ background: shadeCss(f, l), borderColor: 'rgba(90,70,50,0.5)', ...style }} />
  )
  return (
    <OrderBoard
      testId="mont-shades"
      pieces={pieces}
      kit={kit}
      fb={fb}
      wrongSay={say.shadesWrong(kit.lang)}
      doneSay={say.shadesDone(kit.lang)}
      boardLabel={kit.lang === 'ro' ? 'Rândul de nuanțe' : 'The row of shades'}
      trayClass="flex flex-wrap items-center justify-center gap-2"
      drawTray={(p) => tablet(p.l, '', { width: 56, height: 56 })}
      drawBoard={(placed, rejected) => (
        <div className="flex w-full flex-col items-center gap-2">
          <div className="flex w-full items-center justify-center gap-1">
            {Array.from({ length: task.n }, (_, i) => {
              const p = placed[i] as (typeof pieces)[number] | undefined
              const r = !p && i === placed.length && rejected ? (rejected as (typeof pieces)[number]) : null
              return (
                <div key={i} className="flex h-16 flex-1 items-center justify-center" style={{ maxWidth: 52 }} data-testid={`mont-slot-${i}`}>
                  {p ? (
                    tablet(p.l, i === placed.length - 1 ? 'mont-settle h-16 w-full' : 'h-16 w-full')
                  ) : r ? (
                    tablet(r.l, 'little-wiggle mont-slow h-16 w-full')
                  ) : (
                    <div className="h-16 w-full rounded-xl border-2 border-dashed" style={{ borderColor: WOOD.matEdge }} />
                  )}
                </div>
              )
            })}
          </div>
          {/* dark → light, as a picture (nothing to read) */}
          <div className="h-3 w-full max-w-[260px] rounded-full" style={{ background: `linear-gradient(to right, ${shadeCss(f, 26)}, ${shadeCss(f, 86)})` }} aria-hidden="true" />
        </div>
      )}
    />
  )
}
