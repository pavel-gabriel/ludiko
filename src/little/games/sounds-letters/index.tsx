/**
 * "Sunete și litere" ('sounds-letters'): the game module (docs/LITTLE.md). The round generator is pure
 * (generator.ts); this file draws one task: hear a word, clap syllables, first sound, letters, big/small letters.
 */
import { useState, type ReactNode } from 'react'
import { useSettingsStore } from '@/store/settingsStore'
import { Emoji } from '../../art'
import BigChoice from '../../ui/BigChoice'
import { useTaskFeedback, type TaskFeedback } from '../../useTaskFeedback'
import type { LittleGameModule, LittleKit, LittleTaskProps } from '../../types'
import { lexiconFor, wordById } from './data'
import { makeRound, say, type CaseTask, type ClapTask, type HearTask, type LetterTask, type SoundLetterTask, type SoundPicTask, type SoundsLettersTask } from './generator'

/* ------------------------------------------------------------------ the drum (own Web Audio sound; follows the sound switch) */

let ctx: AudioContext | null = null
function playDrum(): void {
  if (!useSettingsStore.getState().soundEnabled || typeof window === 'undefined') return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    const t = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(190, t)
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.16)
    gain.gain.setValueAtTime(0.5, t)
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.22)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t)
    osc.stop(t + 0.24)
  } catch {
    /* no audio: the drum is still a drum */
  }
}

/* ------------------------------------------------------------------ small parts */

/** a big letter as an answer or as the thing shown */
function BigLetter({ children, size = 64 }: { children: ReactNode; size?: number }) {
  return (
    <span aria-hidden="true" className="font-extrabold leading-none text-ludiko-text" style={{ fontSize: size }}>
      {children}
    </span>
  )
}

/** the "hear it again" button: says `text` (always, like 🔊) */
function HearButton({ kit, text, label, children }: { kit: LittleKit; text: string; label: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={() => kit.say(text)} className="rounded-3xl bg-white p-3 shadow-md active:scale-95" data-testid="sl-hear">
      {children}
    </button>
  )
}

function PictureChoices({ task, fb, kit }: { task: HearTask | SoundPicTask; fb: TaskFeedback; kit: LittleKit }) {
  return (
    <>
      {task.options.map((o) => {
        const right = o.id === task.answer
        return (
          <BigChoice
            key={o.id}
            id={o.id}
            label={o.word.text}
            isRight={right}
            fb={fb}
            onTap={() => (right ? fb.right(task.kind === 'hear' ? say.named(o.word) : say.startsWith(o.word, task.letter, kit.lang)) : fb.wrong(o.id, say.named(o.word)))}
          >
            <Emoji emoji={o.word.emoji} size={task.options.length > 2 ? 72 : 88} />
          </BigChoice>
        )
      })}
    </>
  )
}

function LetterChoices({ task, fb, kit, lower }: { task: LetterTask | SoundLetterTask | CaseTask; fb: TaskFeedback; kit: LittleKit; lower?: boolean }) {
  const lex = lexiconFor(kit.lang)
  return (
    <>
      {task.options.map((o) => {
        const right = o.id === task.answer
        const shown = lower ? o.letter.lower : o.letter.id
        const praise = task.kind === 'sound-letter' ? say.startsWith(task.word, task.letter, kit.lang) : say.letterExample(o.letter, wordById(lex, o.letter.wordId), kit.lang)
        return (
          <BigChoice
            key={o.id}
            id={o.id}
            label={o.letter.name}
            isRight={right}
            fb={fb}
            onTap={() => (right ? fb.right(praise) : fb.wrong(o.id, say.thisLetter(o.letter, kit.lang)))}
          >
            <span className="flex h-[88px] min-w-[88px] items-center justify-center">
              <BigLetter size={72}>{shown}</BigLetter>
            </span>
          </BigChoice>
        )
      })}
    </>
  )
}

/* ------------------------------------------------------------------ clap the syllables */

function ClapView({ task, kit, fb }: { task: ClapTask; kit: LittleKit; fb: TaskFeedback }) {
  const [taps, setTaps] = useState(0)
  const [stage, setStage] = useState<'drum' | 'choose'>('drum')
  const n = task.word.syl.length
  const tap = () => {
    playDrum()
    kit.sayTap(task.word.syl[taps % n])
    setTaps(taps + 1)
  }
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-5" data-testid="sl-clap" data-syllables={n}>
      <div className="flex flex-col items-center gap-2">
        <Emoji emoji={task.word.emoji} size={96} />
        <div className="flex flex-wrap justify-center gap-2" aria-label={task.word.text} data-testid="sl-syllables">
          {task.word.syl.map((s, k) => (
            <span
              key={k}
              className={`rounded-2xl px-3 py-1 text-2xl font-extrabold transition-colors ${k < taps ? 'bg-ludiko-yellow text-ludiko-text' : 'bg-white text-ludiko-text/60'}`}
              data-lit={k < taps ? 'true' : 'false'}
            >
              {s}
            </span>
          ))}
        </div>
      </div>

      {stage === 'drum' ? (
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            aria-label={kit.lang === 'ro' ? 'Toba' : 'Drum'}
            onClick={tap}
            data-testid="drum"
            className="little-drag flex h-36 w-36 items-center justify-center rounded-full bg-amber-300 shadow-lg ring-8 ring-amber-200 active:scale-90"
            style={{ touchAction: 'manipulation' }}
          >
            <Emoji emoji="🥁" size={76} />
          </button>
          <div className="flex min-h-[40px] flex-wrap justify-center gap-1" aria-hidden="true" data-testid="sl-claps" data-taps={taps}>
            {Array.from({ length: Math.min(taps, 8) }, (_, k) => (
              <span key={k} className={kit.reducedMotion ? '' : 'little-pop'}>
                <Emoji emoji="👏" size={34} />
              </span>
            ))}
          </div>
          {taps > 0 && (
            <button
              type="button"
              aria-label={kit.lang === 'ro' ? 'Gata' : 'Done'}
              data-testid="drum-done"
              onClick={() => {
                setStage('choose')
                kit.sayTap(say.howMany(kit.lang))
              }}
              className="flex h-[72px] min-w-[120px] items-center justify-center rounded-3xl bg-green-400 text-4xl shadow-md active:scale-95"
            >
              <span aria-hidden="true">✔️</span>
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3" data-testid="sl-count-choices">
          <div className="flex flex-wrap justify-center gap-4">
            {task.options.map((k) => {
              const right = k === n
              const id = `n${k}`
              return (
                <BigChoice
                  key={id}
                  id={id}
                  label={String(k)}
                  isRight={right}
                  fb={fb}
                  size="md"
                  onTap={() => (right ? fb.right(say.syllables(task.word, kit.lang)) : fb.wrong(id, `${task.word.syl.join(', ')}.`))}
                >
                  <span className="flex flex-col items-center gap-1">
                    <BigLetter size={44}>{k}</BigLetter>
                    <span aria-hidden="true" className="text-lg">{'👏'.repeat(k)}</span>
                  </span>
                </BigChoice>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ the module */

function TaskView({ task, kit, onDone }: LittleTaskProps<SoundsLettersTask>) {
  const fb = useTaskFeedback(kit, onDone)
  const ear = kit.lang === 'ro' ? 'Ascultă din nou' : 'Listen again'

  switch (task.kind) {
    case 'hear':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="sl-hear-task">
          <HearButton kit={kit} text={task.instruction.say} label={ear}>
            <Emoji emoji="👂" size={72} />
          </HearButton>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <PictureChoices task={task} fb={fb} kit={kit} />
          </div>
        </div>
      )

    case 'clap':
      return <ClapView task={task} kit={kit} fb={fb} />

    case 'sound-pic':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="sl-sound-pic">
          <HearButton kit={kit} text={task.instruction.say} label={ear}>
            <Emoji emoji={task.word.emoji} size={96} />
          </HearButton>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <PictureChoices task={task} fb={fb} kit={kit} />
          </div>
        </div>
      )

    case 'sound-letter':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="sl-sound-letter">
          <HearButton kit={kit} text={task.instruction.say} label={ear}>
            <Emoji emoji={task.word.emoji} size={96} />
          </HearButton>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <LetterChoices task={task} fb={fb} kit={kit} />
          </div>
        </div>
      )

    case 'letter':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="sl-letter">
          <HearButton kit={kit} text={task.instruction.say} label={ear}>
            <Emoji emoji="👂" size={72} />
          </HearButton>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <LetterChoices task={task} fb={fb} kit={kit} />
          </div>
        </div>
      )

    case 'case':
      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-6" data-testid="sl-case" data-shown={task.shown}>
          <HearButton kit={kit} text={task.instruction.say} label={ear}>
            <span className="flex h-[132px] min-w-[132px] items-center justify-center px-4">
              <BigLetter size={116}>{task.shown === 'upper' ? task.letter.id : task.letter.lower}</BigLetter>
            </span>
          </HearButton>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <LetterChoices task={task} fb={fb} kit={kit} lower={task.shown === 'upper'} />
          </div>
        </div>
      )
  }
}

const game: LittleGameModule<SoundsLettersTask> = { makeRound, TaskView }
export default game
