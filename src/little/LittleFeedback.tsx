import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import Confetti from '@/components/ui/Confetti'
import { MascotSvg } from '@/ui/mascot/Mascot'
import { Emoji, Picture } from './art'
import type { TriesState } from './feedback'
import type { LittleInstruction } from './types'

/** Progress as pictures: `total` stars, `done` of them filled. The number is only for screen readers. */
export function StarsProgress({ done, total, label }: { done: number; total: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex items-center gap-1" data-testid="little-stars" data-done={done}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`text-3xl leading-none transition-all ${i < done ? 'little-pop' : 'opacity-30 grayscale'}`}
          style={{ fontFamily: '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif' }}
        >
          ⭐
        </span>
      ))}
    </div>
  )
}

/**
 * Classes for one answer: it wiggles after a wrong try on it; the right one glows once the hint is on.
 * `little-hint` has a still fallback for reduced motion (little.css).
 */
export function answerClass(fb: { state: TriesState; wiggles: (id: string) => boolean }, id: string, isRight: boolean): string {
  if (fb.wiggles(id)) return 'little-wiggle'
  if (isRight && fb.state.hint) return 'little-hint'
  if (isRight && fb.state.solved) return 'little-pop'
  return ''
}

/**
 * The instruction as a picture: small while the voice speaks, big with the word when the voice is off (sound off in
 * Settings, or no voice on the device), so nothing depends on reading or on hearing alone.
 */
export function InstructionCard({ instruction, big }: { instruction: LittleInstruction; big: boolean }) {
  if (instruction.picture.kind === 'none' && !big) return null
  return (
    <div
      className={`little-appear mb-2 flex items-center justify-center gap-3 rounded-3xl bg-white/80 px-4 shadow-sm ${big ? 'py-3' : 'py-1'}`}
      data-testid="little-instruction"
      data-big={big ? 'true' : 'false'}
    >
      <Picture picture={instruction.picture} size={big ? 84 : 48} />
      {big && instruction.word && <span className="text-4xl font-extrabold text-ludiko-text">{instruction.word}</span>}
      {/* the full sentence for screen readers (and for a parent reading along) */}
      <span className="sr-only" aria-live="polite">{instruction.say}</span>
    </div>
  )
}

/**
 * End of a round: the mascot cheers, confetti (skipped for reduced motion), the sticker just won, and two big picture
 * buttons: ▶ play again, 🏠 other games. Nothing to read.
 */
export function RoundCelebration({
  sticker,
  say,
  onAgain,
  onHome,
  reducedMotion,
}: {
  sticker: string
  say: () => void
  onAgain: () => void
  onHome: () => void
  reducedMotion: boolean
}) {
  const { t } = useTranslation()
  useEffect(() => {
    say()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-center gap-4 py-4" data-testid="little-celebration">
      {!reducedMotion && <Confetti />}
      <MascotSvg mood="cheer" size={140} animated={!reducedMotion} decorative />
      <div className="little-appear flex flex-col items-center rounded-3xl bg-white px-8 py-4 shadow-lg" role="img" aria-label={t('little.round.sticker')}>
        <Emoji emoji={sticker} size={96} className={reducedMotion ? '' : 'little-bounce'} />
      </div>
      <div className="mt-2 flex gap-6">
        <button
          type="button"
          onClick={onHome}
          aria-label={t('little.round.home')}
          data-testid="little-round-home"
          className="flex h-24 w-24 items-center justify-center rounded-full bg-ludiko-blue text-5xl shadow-lg active:scale-95"
        >
          <span aria-hidden="true">🏠</span>
        </button>
        <button
          type="button"
          onClick={onAgain}
          aria-label={t('little.round.again')}
          data-testid="little-round-again"
          className="flex h-24 w-24 items-center justify-center rounded-full bg-ludiko-green text-5xl shadow-lg active:scale-95"
        >
          <span aria-hidden="true">▶️</span>
        </button>
      </div>
    </div>
  )
}
