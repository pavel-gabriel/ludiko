/**
 * "Trasăm cu degetul" ('tracing'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts), the
 * stroke data is strokes.ts and the finger logic is core.ts (pure, tested); this file draws one glyph and wires the
 * pointer events. Going off the path never fails: the trail simply does not grow.
 */
import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Emoji } from '../../art'
import { useTaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleTaskProps } from '../../types'
import { createTracer, headingAt } from './core'
import { makeRound, type TraceTask } from './generator'
import { glyphById, type Pt, type Stroke } from './strokes'

const TRAIL = ['#E53935', '#1E88E5', '#43A047', '#FB8C00', '#8E24AA']
/** distance (box units) between the direction arrows */
const ARROW_EVERY = 18

const d = (pts: readonly Pt[]): string => pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')

function TaskView({ task, kit, onDone }: LittleTaskProps<TraceTask>) {
  const glyph = useMemo(() => glyphById(task.glyph), [task.glyph])
  const misses = useRef(0)
  const fb = useTaskFeedback(kit, () => onDone({ firstTry: misses.current <= 1, wrongTries: misses.current }))
  const [tracer] = useState(() => createTracer(glyph.strokes, task.tol))
  const [, setTick] = useState(0)
  const [missCount, setMissCount] = useState(0)
  const svgRef = useRef<SVGSVGElement>(null)
  const down = useRef<{ progressed: boolean } | null>(null)
  const last = useRef<Pt | null>(null)
  const sand = task.mode === 'sand'

  const toBox = (e: ReactPointerEvent): Pt | null => {
    const r = svgRef.current?.getBoundingClientRect()
    if (!r || r.width === 0 || r.height === 0) return null
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]
  }

  const move = (a: Pt, b: Pt) => {
    if (fb.state.solved) return
    const r = tracer.feed(a, b)
    if (r.advanced) {
      if (down.current) down.current.progressed = true
      setTick((t) => t + 1)
    }
    if (r.strokeDone >= 0 && !r.done && sand && task.letter?.sound) kit.sayTap(task.letter.sound)
    if (r.done) fb.right(task.doneSay || undefined)
  }

  const onDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const p = toBox(e)
    if (!p) return
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* not every environment has pointer capture */
    }
    down.current = { progressed: false }
    last.current = p
    move(p, p)
  }
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!down.current || !last.current) return
    const p = toBox(e)
    if (!p) return
    move(last.current, p)
    last.current = p
  }
  const onUp = () => {
    if (down.current && !down.current.progressed && !fb.state.solved) {
      misses.current += 1
      setMissCount(misses.current)
    }
    down.current = null
    last.current = null
  }

  const cur = tracer.stroke()
  const covered = tracer.covered()
  const finished = tracer.finished()
  const hint = missCount >= 2 && !fb.state.solved
  const vowel = task.letter?.vowel ?? false
  const board = sand ? (vowel ? '#BBDEFB' : '#F8BBD0') : '#FFFFFF'

  /* the direction arrows of a stroke that is still to do (the part behind the finger is skipped) */
  const arrows = (i: number): { x: number; y: number; deg: number }[] => {
    const pts = tracer.points[i]
    const every = Math.max(3, Math.round(ARROW_EVERY / 2.5))
    const from = i === cur ? covered : 0
    const out: { x: number; y: number; deg: number }[] = []
    for (let k = every; k < pts.length - 2; k += every) if (k > from + 2) out.push({ x: pts[k][0], y: pts[k][1], deg: headingAt(pts, k) })
    return out
  }

  const reduced = kit.reducedMotion
  const bandW = Math.min(2 * task.tol, 16)

  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-3" data-testid="trace" data-glyph={task.glyph} data-mode={task.mode}>
      <svg
        ref={svgRef}
        viewBox="0 0 100 100"
        role="img"
        aria-label={task.instruction.word}
        className="little-drag select-none rounded-3xl shadow-md"
        style={{ width: 'min(92vw, 56vh, 440px)', aspectRatio: '1 / 1', background: board, touchAction: 'none' }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        data-testid="trace-board"
        data-stroke={cur}
        data-covered={covered}
        data-done={fb.state.solved ? 'true' : 'false'}
      >
        {sand && (
          <defs>
            <pattern id="sand-grain" width="5" height="5" patternUnits="userSpaceOnUse">
              <rect width="5" height="5" fill="#D9BE92" />
              <circle cx="1" cy="1" r="0.5" fill="#8D6E63" opacity="0.6" />
              <circle cx="3.6" cy="2.2" r="0.55" fill="#8D6E63" opacity="0.55" />
              <circle cx="2" cy="4.1" r="0.45" fill="#6D4C41" opacity="0.5" />
              <circle cx="4.4" cy="0.6" r="0.4" fill="#FFF3E0" opacity="0.9" />
              <circle cx="0.6" cy="3" r="0.35" fill="#FFF3E0" opacity="0.8" />
            </pattern>
          </defs>
        )}

        {/* the path: a light band (how far the finger may be) and the dotted line */}
        {glyph.strokes.map((s: Stroke, i) => (
          <g key={i}>
            {sand ? (
              <path d={d(s)} fill="none" stroke="url(#sand-grain)" strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
            ) : (
              <>
                <path d={d(s)} fill="none" stroke="#E3F2FD" strokeWidth={bandW} strokeLinecap="round" strokeLinejoin="round" />
                <path d={d(s)} fill="none" stroke="#78909C" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="0.01 5" />
              </>
            )}
          </g>
        ))}

        {/* the colourful trail: finished strokes in full, the current one as far as the finger has covered it */}
        {glyph.strokes.map((s: Stroke, i) =>
          finished.includes(i) ? (
            <path key={`f${i}`} d={d(s)} fill="none" stroke={TRAIL[i % TRAIL.length]} strokeWidth={sand ? 5 : 7} strokeLinecap="round" strokeLinejoin="round" data-testid={`trail-${i}`} />
          ) : i === cur && covered > 1 ? (
            <path key={`c${i}`} d={d(tracer.points[i].slice(0, covered))} fill="none" stroke={TRAIL[i % TRAIL.length]} strokeWidth={sand ? 5 : 7} strokeLinecap="round" strokeLinejoin="round" data-testid={`trail-${i}`} />
          ) : null,
        )}

        {/* arrows: which way to go */}
        {!fb.state.solved &&
          glyph.strokes.map((_, i) =>
            finished.includes(i)
              ? null
              : arrows(i).map((a, k) => (
                  <path
                    key={`${i}-${k}`}
                    d="M-2.2 -2.6 L2.8 0 L-2.2 2.6 Z"
                    transform={`translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${a.deg.toFixed(0)})`}
                    fill={sand ? '#5D4037' : '#455A64'}
                    opacity={i === cur ? 0.9 : 0.4}
                  />
                )),
          )}

        {/* numbered start dots (the next one pulses; it glows harder after two misses) */}
        {!fb.state.solved &&
          glyph.strokes.map((s: Stroke, i) => {
            if (finished.includes(i)) return null
            const [x, y] = s[0]
            const now = i === cur
            const r = now ? 6.2 : 5
            return (
              <g key={`s${i}`} data-testid={`start-${i}`} data-now={now ? 'true' : 'false'}>
                {now && (hint || covered === 0) && (
                  <circle cx={x} cy={y} r={r + 2} fill="none" stroke="#FDD835" strokeWidth={hint ? 2.6 : 1.8}>
                    {!reduced && <animate attributeName="r" values={`${r + 1};${r + 4.5};${r + 1}`} dur="1.2s" repeatCount="indefinite" />}
                  </circle>
                )}
                <circle cx={x} cy={y} r={r} fill={now ? TRAIL[i % TRAIL.length] : '#90A4AE'} stroke="#FFFFFF" strokeWidth={1.2} />
                <text x={x} y={y + 2.6} textAnchor="middle" fontSize={7.5} fontWeight={800} fill="#FFFFFF" style={{ fontFamily: 'Nunito, system-ui, sans-serif' }}>
                  {i + 1}
                </text>
              </g>
            )
          })}
      </svg>

      {/* Litere de atins: once the letter is done its picture word appears */}
      {sand && task.letter?.word && (
        <div className={`flex min-h-[56px] items-center gap-3 ${fb.state.solved ? 'little-pop' : 'opacity-0'}`} data-testid="trace-example" aria-hidden={!fb.state.solved}>
          <Emoji emoji={task.letter.word.emoji} size={48} />
          <span className="text-2xl font-extrabold text-ludiko-text">{task.letter.word.text}</span>
        </div>
      )}

      {/* keyboard / assistive technology: no finger needed, an adult can finish the drawing */}
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:shadow"
        data-testid="trace-skip"
        onClick={() => {
          misses.current = 3
          if (!fb.state.solved) fb.right(task.doneSay || undefined)
        }}
      >
        {kit.lang === 'ro' ? 'Termină desenul' : 'Finish the drawing'}
      </button>
    </div>
  )
}

const game: LittleGameModule<TraceTask> = { makeRound, TaskView }
export default game
