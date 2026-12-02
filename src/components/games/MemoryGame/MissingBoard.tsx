import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MissingRound } from '@/memory/deck';
import { pictureName } from '@/memory/pictures';
import { playCorrect, playWrong } from '@/utils/sounds';

/** How long the pictures stay on screen: a few seconds, a little longer for more pictures */
export const missingShowMs = (pictures: number) => 2500 + pictures * 700;
/** The pause while the pictures are covered */
export const MISSING_COVER_MS = 900;
/** How long the answer is shown before the next round */
export const MISSING_FEEDBACK_MS = 1300;

type Phase = 'show' | 'cover' | 'ask' | 'feedback';

interface MissingBoardProps {
  round: MissingRound;
  /** Show each picture's name under it */
  showNames?: boolean;
  /** Half-screen layout of a two-on-one-phone game */
  compact?: boolean;
  /** Called once per round, after the answer has been shown */
  onAnswer: (correct: boolean) => void;
}

function columns(n: number, compact: boolean): number {
  /* a half of the two-on-one-phone screen: one or two rows of ~56 px pictures, the four answers in one row below */
  if (compact) return n <= 4 ? n : Math.ceil(n / 2);
  return n <= 5 ? n : n === 6 || n === 9 ? 3 : 4;
}

/**
 * "Ce lipsește?": N pictures are shown for a few seconds, covered, then shown again with one missing
 * (an empty "?" slot) and the child taps which picture it was among four. Pictures only. Mount it with a
 * `key` per round: it plays the round (show -> cover -> ask -> feedback) and reports the answer once.
 */
export default function MissingBoard({ round, showNames = false, compact = false, onAnswer }: MissingBoardProps) {
  const { t, i18n } = useTranslation();
  const [phase, setPhase] = useState<Phase>('show');
  const [picked, setPicked] = useState<string | null>(null);
  const answeredRef = useRef(false);
  const onAnswerRef = useRef(onAnswer);
  onAnswerRef.current = onAnswer;

  const n = round.shown.length;
  const gap = round.shown.indexOf(round.missing);
  const name = (emoji: string) => pictureName(emoji, i18n.language);

  /* show -> cover -> ask */
  useEffect(() => {
    if (phase === 'show') {
      const id = setTimeout(() => setPhase('cover'), missingShowMs(n));
      return () => clearTimeout(id);
    }
    if (phase === 'cover') {
      const id = setTimeout(() => setPhase('ask'), MISSING_COVER_MS);
      return () => clearTimeout(id);
    }
    if (phase === 'feedback') {
      const id = setTimeout(() => onAnswerRef.current(picked === round.missing), MISSING_FEEDBACK_MS);
      return () => clearTimeout(id);
    }
  }, [phase, n, picked, round.missing]);

  const choose = (emoji: string) => {
    if (phase !== 'ask' || answeredRef.current) return;
    answeredRef.current = true;
    setPicked(emoji);
    if (emoji === round.missing) playCorrect();
    else playWrong();
    setPhase('feedback');
  };

  const cols = columns(n, compact);
  const big = compact ? (showNames ? 'text-xl' : 'text-3xl') : n <= 6 ? 'text-5xl' : 'text-4xl';
  const slot = `aspect-square min-h-[44px] flex flex-col items-center justify-center rounded-xl`;
  const title =
    phase === 'show' ? t('memory.missing.remember') : phase === 'cover' ? t('memory.missing.covered') : t('memory.missing.which');

  return (
    <div className={`flex w-full flex-col items-center ${compact ? 'gap-1.5' : 'gap-3'}`} data-testid="missing-board" data-phase={phase}>
      <p className={`text-center font-extrabold text-ludiko-text ${compact ? 'text-sm' : 'text-lg'}`} role="status" aria-live="polite">
        {phase === 'feedback' ? (picked === round.missing ? t('game.correct') : t('memory.missing.itWas', { name: name(round.missing) })) : title}
      </p>

      <div
        className={`grid w-full ${compact ? 'mx-auto gap-1.5' : 'gap-2'}`}
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...(compact ? { maxWidth: cols * 64 } : {}) }}
        role="group"
        aria-label={t('memory.missing.pictures')}
      >
        {round.shown.map((emoji, i) => {
          const isGap = i === gap;
          if (phase === 'show') {
            return (
              <div key={emoji} className={`${slot} border-2 border-ludiko-blue bg-white`} data-testid="missing-shown" role="img" aria-label={name(emoji)}>
                <span className={big} aria-hidden="true">{emoji}</span>
                {showNames && <span className="px-0.5 text-center text-[10px] font-bold leading-tight sm:text-xs" aria-hidden="true">{name(emoji)}</span>}
              </div>
            );
          }
          if (phase === 'cover') {
            return (
              <div key={emoji} className={`${slot} bg-ludiko-purple`} aria-hidden="true">
                <span className="text-2xl text-white/60">?</span>
              </div>
            );
          }
          /* ask / feedback: the others are back, the missing one is a gap (revealed in the feedback) */
          if (isGap) {
            const revealed = phase === 'feedback';
            return (
              <div
                key={emoji}
                className={`${slot} border-2 border-dashed ${
                  revealed ? (picked === round.missing ? 'border-green-500 bg-ludiko-green/30' : 'border-red-400 bg-red-50') : 'border-ludiko-purple bg-ludiko-purple/10'
                }`}
                data-testid="missing-gap"
                role="img"
                aria-label={revealed ? name(emoji) : t('memory.missing.gap')}
              >
                <span className={revealed ? big : `${big} text-ludiko-purple`} aria-hidden="true">{revealed ? emoji : '?'}</span>
              </div>
            );
          }
          return (
            <div key={emoji} className={`${slot} border-2 border-ludiko-blue bg-white`} role="img" aria-label={name(emoji)}>
              <span className={big} aria-hidden="true">{emoji}</span>
              {showNames && <span className="px-0.5 text-center text-[10px] font-bold leading-tight sm:text-xs" aria-hidden="true">{name(emoji)}</span>}
            </div>
          );
        })}
      </div>

      {(phase === 'ask' || phase === 'feedback') && (
        <div className={`grid w-full gap-2 ${compact ? 'grid-cols-4 gap-1.5' : 'grid-cols-2'}`} role="group" aria-label={t('memory.missing.options')}>
          {round.options.map((emoji) => {
            const isRight = emoji === round.missing;
            const state =
              phase === 'feedback' && isRight
                ? 'border-green-500 bg-ludiko-green/30'
                : phase === 'feedback' && emoji === picked
                  ? 'border-red-400 bg-red-50'
                  : 'border-ludiko-blue bg-white';
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => choose(emoji)}
                disabled={phase !== 'ask'}
                aria-label={name(emoji)}
                data-testid="missing-option"
                className={`flex min-h-[3.5rem] flex-col items-center justify-center rounded-2xl px-1 transition-transform ${compact ? 'border-2 py-1' : 'border-4 py-2'} active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 ${state}`}
              >
                <span className={compact ? (showNames ? 'text-2xl' : 'text-3xl') : 'text-5xl'} aria-hidden="true">{emoji}</span>
                {showNames && <span className={`text-center font-bold leading-tight ${compact ? 'text-[10px]' : 'text-xs'}`} aria-hidden="true">{name(emoji)}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
