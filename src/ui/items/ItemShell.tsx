import { useContext, useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { localize, type CardContent, type Item, type ItemResult } from '@/engine/types';
import ReadAloudButton from '@/ui/speech/ReadAloudButton';
import { useProfileStore } from '@/store/profileStore';
import { ageBand } from '@/older/ageBand';
import { itemEnglishSpeech } from '@/ui/speech/englishSpeech';
import ItemTypeGuide, { useItemGuide } from '@/ui/guide/ItemTypeGuide';
import VisualSlot from './VisualSlot';
import { ItemLayoutContext, ItemWrongAutoContext } from './itemFeedback';

/** Text + optional visual of one card/option */
export function CardFace({ card, className = '' }: { card: CardContent; className?: string }) {
  const { i18n } = useTranslation();
  const compact = useContext(ItemLayoutContext) === 'compact';
  return (
    <span className={`flex flex-col items-center justify-center gap-1 ${className}`}>
      {card.visual && <VisualSlot spec={card.visual} size={compact ? 'xs' : 'sm'} />}
      {card.text && <span className="break-words text-center">{localize(card.text, i18n.language)}</span>}
    </span>
  );
}

/** Plain-text label of a card (for ARIA and the "correct answer" summaries) */
export function cardLabel(card: CardContent, lang: string): string {
  return localize(card.text, lang) || card.id;
}

function AudioButton({ src }: { src: string }) {
  const { t } = useTranslation();
  const play = () => {
    try {
      void new Audio(src).play()?.catch(() => {});
    } catch {
      /* audio is optional */
    }
  };
  return (
    <button
      type="button"
      onClick={play}
      className="min-h-[48px] min-w-[48px] rounded-full bg-ludiko-blue/40 px-4 text-lg font-bold active:scale-95"
      aria-label={t('items.listen')}
    >
      <span aria-hidden="true">🔊</span>
    </button>
  );
}

interface ItemShellProps {
  item: Item;
  result: ItemResult | null;
  onContinue: () => void;
  /** Rendered inside the "Hai să vedem împreună" panel after a wrong answer */
  correctAnswer: ReactNode;
  /** Short how-to line under the prompt (for multi-step types) */
  hint?: string;
  /** Skip the small narration button (the renderer provides its own big one) */
  hideAudio?: boolean;
  /**
   * A second block that sits under `children` (normal layout) or to the right of them (duel half): the numpad of
   * the number-input / fill-gap types, so the prompt, the answer box and the keys fit in a half screen.
   */
  aside?: ReactNode;
  /**
   * Duel half only: the options stay on screen after the answer (the right one turns green), so no extra panel is
   * needed. Types without it (order, sort, match, number-input, fill-gap) show the verdict *instead of* their controls,
   * so the card never grows past its half.
   */
  revealInPlace?: boolean;
  children: ReactNode;
}

/** The "what do I do" line under the prompt: the friendly guide the first few times, else the plain hint (never in a duel half) */
function GuideOrHint({ item, hint }: { item: Item; hint?: string }) {
  const guide = useItemGuide(item.type, item.id);
  return guide ? <ItemTypeGuide type={item.type} /> : hint ? <p className="text-sm font-semibold text-gray-500">{hint}</p> : null;
}

const CONTINUE_CLASS = 'mt-2 min-h-[48px] w-full rounded-xl bg-ludiko-blue px-4 text-base font-bold text-ludiko-text shadow active:scale-95';

/** Card frame: prompt, optional visual/audio, the interaction, and the feedback panel */
export default function ItemShell({ item, result, onContinue, correctAnswer, hint, hideAudio, aside, revealInPlace, children }: ItemShellProps) {
  const { t, i18n } = useTranslation();
  const promptId = useId();
  const band = ageBand(useProfileStore((s) => s.activeProfile?.grade));
  const continueRef = useRef<HTMLButtonElement>(null);
  const compact = useContext(ItemLayoutContext) === 'compact';
  const wrongAutoMs = useContext(ItemWrongAutoContext);
  const wrong = result !== null && !result.correct;
  // English subject, grades 0-II: «…» in the prompt are spoken with an English voice (docs/ENGINE.md)
  const englishText = itemEnglishSpeech(item.skillId, localize(item.prompt, i18n.language));

  useEffect(() => {
    if (wrong && !compact) continueRef.current?.focus();
  }, [wrong, compact]);

  if (compact) {
    /* Duel half: short prompt, small visual, no narration (two children, one speaker), the verdict replaces the controls */
    const replaced = result !== null && !revealInPlace;
    /* with an aside (numpad) the prompt and the answer box take the left column, the keys the right one */
    const split = !!aside && !replaced;
    const promptBlock = (
      <div className="mb-1.5 flex flex-col items-center gap-1 text-center">
        <h2 id={promptId} className="text-base font-extrabold leading-tight text-ludiko-text">
          {localize(item.prompt, i18n.language)}
        </h2>
        {item.visual && <VisualSlot spec={item.visual} size="xs" />}
        {hint && <p className="sr-only">{hint}</p>}
      </div>
    );
    return (
      <section
        className={`w-full rounded-xl bg-white p-2 shadow-sm ${result?.correct ? 'ring-2 ring-green-500' : ''}`}
        aria-labelledby={promptId}
        data-item-type={item.type}
        data-compact="true"
      >
        {!split && promptBlock}

        {split ? (
          <div className="grid grid-cols-2 items-start gap-2" role="group" aria-labelledby={promptId}>
            <div>
              {promptBlock}
              {children}
            </div>
            <div>{aside}</div>
          </div>
        ) : replaced ? (
          <div aria-live="polite">
            {result.correct ? (
              <p role="status" className="rounded-xl border-2 border-green-500 bg-green-100 px-3 py-3 text-center text-lg font-extrabold text-green-800">
                <span aria-hidden="true">✓ </span>
                {t('items.correct')}
              </p>
            ) : (
              <div role="status" className="rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                <p className="text-center text-sm font-extrabold">
                  <span aria-hidden="true">💡 </span>
                  {t('items.correctAnswerIs')}:
                </p>
                <div className="mt-1 text-center text-base font-extrabold">{correctAnswer}</div>
                {wrongAutoMs == null && (
                  <button ref={continueRef} type="button" onClick={onContinue} className={CONTINUE_CLASS}>
                    {t('items.next')}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div role="group" aria-labelledby={promptId}>
            {children}
          </div>
        )}

        {revealInPlace && result !== null && (
          <p role="status" className="sr-only">
            {result.correct ? t('items.correct') : t('items.wrongTitle')}
          </p>
        )}
        {revealInPlace && wrong && wrongAutoMs == null && (
          <button ref={continueRef} type="button" onClick={onContinue} className={CONTINUE_CLASS}>
            {t('items.next')}
          </button>
        )}
      </section>
    );
  }

  return (
    <section
      className="mx-auto w-full max-w-md rounded-2xl bg-white p-4 shadow-md sm:p-6"
      aria-labelledby={promptId}
      data-item-type={item.type}
    >
      <div className="mb-4 flex flex-col items-center gap-3 text-center">
        <div className="flex items-start justify-center gap-2">
          <h2 id={promptId} className="text-xl font-extrabold leading-snug text-ludiko-text sm:text-2xl">
            {localize(item.prompt, i18n.language)}
          </h2>
          {item.audio && !hideAudio && <AudioButton src={item.audio.src} />}
        </div>
        <ReadAloudButton text={localize(item.prompt, i18n.language)} band={band} />
        {englishText && <ReadAloudButton text={englishText} lang="en" band={band} />}
        {item.visual && <VisualSlot spec={item.visual} />}
        <GuideOrHint item={item} hint={hint} />
      </div>

      <div role="group" aria-labelledby={promptId}>
        {children}
        {aside}
      </div>

      <div aria-live="polite" className="mt-4 empty:mt-0">
        {result?.correct && (
          <p
            role="status"
            className="rounded-2xl border-2 border-green-500 bg-green-100 px-4 py-3 text-center text-lg font-extrabold text-green-800"
          >
            <span aria-hidden="true">✓ </span>
            {t('items.correct')}
          </p>
        )}
        {wrong && (
          <div role="status" className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-amber-900">
            <p className="text-center text-lg font-extrabold">
              <span aria-hidden="true">💡 </span>
              {t('items.wrongTitle')}
            </p>
            <div className="mt-2 text-center">
              <p className="text-sm font-semibold">{t('items.correctAnswerIs')}:</p>
              <div className="mt-1 text-lg font-extrabold">{correctAnswer}</div>
            </div>
            <button
              ref={continueRef}
              type="button"
              onClick={onContinue}
              className="mt-3 min-h-[52px] w-full rounded-xl bg-ludiko-blue px-6 text-lg font-bold text-ludiko-text shadow active:scale-95"
            >
              {t('items.next')}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/** Undo / Reset / Gata controls shared by the multi-step types (order, sort, match) */
export function MultiStepControls({
  locked,
  canUndo,
  canDone,
  onUndo,
  onReset,
  onDone,
}: {
  locked: boolean;
  canUndo: boolean;
  canDone: boolean;
  onUndo: () => void;
  onReset: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const compact = useContext(ItemLayoutContext) === 'compact';
  const tool =
    'min-h-[48px] flex-1 rounded-xl border-2 border-gray-300 bg-white px-3 text-base font-bold text-ludiko-text active:scale-95 disabled:cursor-not-allowed disabled:opacity-40';
  if (compact) {
    /* one row: Înapoi · De la început · Gata */
    return (
      <div className="flex gap-1.5">
        <button type="button" onClick={onUndo} disabled={locked || !canUndo} className={`${tool} !px-1`} aria-label={t('items.undo')}>
          <span aria-hidden="true">↶</span>
        </button>
        <button type="button" onClick={onReset} disabled={locked || !canUndo} className={`${tool} !px-1`} aria-label={t('items.reset')}>
          <span aria-hidden="true">⟲</span>
        </button>
        <button
          type="button"
          onClick={onDone}
          disabled={locked || !canDone}
          className="min-h-[48px] flex-[3] rounded-xl bg-ludiko-green px-3 text-lg font-extrabold text-ludiko-text shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('items.done')}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <button type="button" onClick={onUndo} disabled={locked || !canUndo} className={tool}>
          <span aria-hidden="true">↶ </span>
          {t('items.undo')}
        </button>
        <button type="button" onClick={onReset} disabled={locked || !canUndo} className={tool}>
          <span aria-hidden="true">⟲ </span>
          {t('items.reset')}
        </button>
      </div>
      <button
        type="button"
        onClick={onDone}
        disabled={locked || !canDone}
        className="min-h-[56px] w-full rounded-xl bg-ludiko-green px-6 text-xl font-extrabold text-ludiko-text shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {t('items.done')}
      </button>
    </div>
  );
}
