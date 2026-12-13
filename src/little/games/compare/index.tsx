/**
 * "Mare și mic, sus și jos" ('compare'): the game module (docs/LITTLE.md). The round generator is pure (generator.ts);
 * this file draws one task: things of different sizes to pick from, a little scene with cats, or a line of animals.
 */
import type { ReactNode } from 'react'
import { Emoji, ToySvg } from '../../art'
import { answerClass } from '../../LittleFeedback'
import { positionPhrase } from '../../agreement'
import { useTaskFeedback, type TaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleKit, LittleTaskProps } from '../../types'
import {
  BookSvg,
  Cat,
  GlassSvg,
  LandmarkSvg,
  PencilSvg,
  RibbonSvg,
  SCENE_H,
  SCENE_W,
  SPOTS,
  SceneGround,
  TallFlowerSvg,
  TreeSvg,
  itemColor,
} from './art'
import { CAT, LANDMARKS, SUBJECTS, makeRound, phraseFor, say, type CompareTask, type LineTask, type SizeItem, type SizeTask, type WhereTask } from './generator'
import { TOY_COLORS } from './toyColors'

/* ------------------------------------------------------------------ size tasks */

function drawItem(t: SizeTask, it: SizeItem): ReactNode {
  const color = itemColor(it.c)
  switch (t.subject) {
    case 'ball':
    case 'balloon':
    case 'fish':
    case 'flower-toy':
    case 'car':
    case 'block':
      return <ToySvg toy={SUBJECTS[t.subject].toy!} color={TOY_COLORS[it.c]} size={Math.round(40 + it.v * 64)} />
    case 'pencil':
      return <PencilSvg w={Math.round(70 + it.v * 190)} h={32} color={color} />
    case 'ribbon':
      return <RibbonSvg w={Math.round(70 + it.v * 190)} h={32} color={color} />
    case 'tree':
      return <TreeSvg h={Math.round(72 + it.v * 130)} cw={54} tw={14} shade={it.c} />
    case 'flower':
      return <TallFlowerSvg h={Math.round(72 + it.v * 130)} color={color} />
    case 'book':
      return <BookSvg w={Math.round(12 + it.v * 40)} h={130} color={color} />
    case 'trunk':
      return <TreeSvg h={150} cw={64} tw={Math.round(8 + it.v * 28)} shade={it.c} />
    case 'glass':
      return <GlassSvg level={it.v} size={84} />
    case 'mug':
      return <GlassSvg level={it.v} mug size={84} />
  }
}

const isRow = (s: SizeTask['subject']) => s === 'pencil' || s === 'ribbon'

function SizeView({ task, kit, fb }: { task: SizeTask; kit: LittleKit; fb: TaskFeedback }) {
  const { lang } = kit
  const phrase = phraseFor(task.subject, task.dim, task.polarity, task.items.length, lang)
  const row = isRow(task.subject)
  const tap = (it: SizeItem) => {
    const right = it.id === task.answer
    if (right) fb.right(`${phrase.charAt(0).toLocaleUpperCase(lang)}${phrase.slice(1)}.`)
    else fb.wrong(it.id)
  }
  return (
    <div className="flex w-full max-w-xl flex-1 items-center justify-center" data-testid="cmp-size" data-dim={task.dim}>
     <div className={row ? 'flex w-full flex-col items-center gap-3' : 'flex items-end justify-center gap-3'}>
      {task.items.map((it) => {
        const right = it.id === task.answer
        const wiggle = fb.wiggles(it.id)
        return (
          <button
            key={`${it.id}-${wiggle ? fb.state.wiggleKey : 0}`}
            type="button"
            aria-label={`${SUBJECTS[task.subject].noun[lang].sg} ${Math.round(it.v * 100)}`}
            data-testid={`choice-${it.id}`}
            data-right={right ? 'true' : undefined}
            disabled={fb.state.solved && !right}
            onClick={() => tap(it)}
            className={`flex min-h-[72px] min-w-[72px] rounded-3xl bg-white p-2 shadow-md transition-transform active:scale-95 disabled:opacity-40 ${
              row ? 'w-full max-w-sm items-center justify-start px-4' : 'items-end justify-center'
            } ${answerClass(fb, it.id, right)}`}
          >
            {drawItem(task, it)}
          </button>
        )
      })}
     </div>
    </div>
  )
}

/* ------------------------------------------------------------------ the little scene */

function WhereView({ task, kit, fb }: { task: WhereTask; kit: LittleKit; fb: TaskFeedback }) {
  const { lang } = kit
  const lm = task.landmark
  const spots = task.cats.map((c) => ({ cat: c, spot: SPOTS[lm][c.pos]! }))
  const catG = (cat: WhereTask['cats'][number], spot: (typeof spots)[number]['spot']) => {
    const right = cat.id === task.answer
    const wiggle = fb.wiggles(cat.id)
    const hint = right && fb.state.hint && !fb.state.solved
    const tap = () => {
      if (fb.state.solved) return
      if (right) fb.right(say.catIs(cat.pos, lm, lang))
      else fb.wrong(cat.id, say.catHere(cat.pos, lm, lang))
    }
    return (
      <g
        key={cat.id}
        transform={`translate(${spot.x} ${spot.y}) scale(${spot.s})`}
        role="button"
        tabIndex={0}
        aria-label={`${CAT[lang].sg} ${positionPhrase(cat.pos, LANDMARKS[lm], lang)}`}
        data-testid={`cat-${cat.id}`}
        data-pos={cat.pos}
        data-right={right ? 'true' : undefined}
        data-hint={hint ? 'true' : undefined}
        onClick={tap}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            tap()
          }
        }}
        style={{ cursor: 'pointer', outline: 'none' }}
      >
        {hint && (
          <ellipse cx="2" cy="6" rx="42" ry="40" fill="#FDD835" fillOpacity={0.45} stroke="#FDD835" strokeWidth={5}>
            {!kit.reducedMotion && <animate attributeName="rx" values="40;48;40" dur="1.2s" repeatCount="indefinite" />}
          </ellipse>
        )}
        <g
          key={wiggle ? fb.state.wiggleKey : 0}
          className={wiggle ? 'little-wiggle' : fb.state.solved && right ? 'little-pop' : ''}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        >
          <Cat flip={spot.flip} />
        </g>
        <rect x="-34" y="-36" width="68" height="68" fill="transparent" />
      </g>
    )
  }
  return (
    <div className="flex w-full max-w-xl flex-1 items-center justify-center" data-testid="cmp-where" data-landmark={lm}>
      <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} className="w-full rounded-3xl bg-sky-100 shadow-md" role="group" aria-label={task.instruction.say}>
        <SceneGround />
        {spots.filter((s) => s.spot.back).map((s) => catG(s.cat, s.spot))}
        <LandmarkSvg id={lm} />
        {spots.filter((s) => !s.spot.back).map((s) => catG(s.cat, s.spot))}
      </svg>
    </div>
  )
}

/* ------------------------------------------------------------------ a line of animals */

function LineView({ task, kit, fb }: { task: LineTask; kit: LittleKit; fb: TaskFeedback }) {
  const { lang } = kit
  const w = task.n <= 3 ? 84 : 64
  return (
    <div className="flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4" data-testid="cmp-line" data-place={task.place}>
      <div className="flex w-full items-end justify-center gap-1 rounded-3xl bg-green-100 p-3 shadow-sm">
        {Array.from({ length: task.n }, (_, i) => {
          const right = i === task.answerIndex
          const id = `a${i}`
          const wiggle = fb.wiggles(id)
          return (
            <button
              key={`${id}-${wiggle ? fb.state.wiggleKey : 0}`}
              type="button"
              aria-label={`${task.animal.noun[lang].sg} ${i + 1}`}
              data-testid={`choice-${id}`}
              data-right={right ? 'true' : undefined}
              disabled={fb.state.solved && !right}
              onClick={() => (right ? fb.right(say.lineIs(task.animal, task.place, lang)) : fb.wrong(id))}
              style={{ width: w, minHeight: w }}
              className={`flex items-center justify-center rounded-3xl bg-white shadow-md active:scale-95 disabled:opacity-40 ${answerClass(fb, id, right)}`}
            >
              <Emoji emoji={task.animal.emoji} size={w * 0.62} />
            </button>
          )
        })}
        <span className="ml-1 flex flex-col items-center" aria-hidden="true">
          <Emoji emoji="🏠" size={44} />
          <span className="text-xl text-green-700">➜</span>
        </span>
      </div>
    </div>
  )
}

function TaskView({ task, kit, onDone }: LittleTaskProps<CompareTask>) {
  const fb = useTaskFeedback(kit, onDone)
  switch (task.kind) {
    case 'size':
      return <SizeView task={task} kit={kit} fb={fb} />
    case 'where':
      return <WhereView task={task} kit={kit} fb={fb} />
    case 'line':
      return <LineView task={task} kit={kit} fb={fb} />
  }
}

const game: LittleGameModule<CompareTask> = { makeRound, TaskView }
export default game
