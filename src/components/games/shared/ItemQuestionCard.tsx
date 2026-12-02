import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Item, ItemResult } from '@/engine/types';
import ItemView from '@/ui/items/ItemView';
import { ItemLayoutContext, ItemLockContext, ItemWrongAutoContext } from '@/ui/items/itemFeedback';
import { buildReportSnapshot } from '@/services/reportSnapshot';
import { playWrong } from '@/utils/sounds';

interface ItemQuestionCardProps {
  item: Item;
  questionNumber: number;
  totalQuestions: number;
  /** Seconds left for this question (race); omitted in a sprint (the clock is global) */
  timeRemaining?: number;
  /** Fires once per item, after the feedback: `correct` is what scores a point */
  onResult: (correct: boolean, result: ItemResult) => void;
  /** A half of the two-on-one-phone screen: compact item layout, no header row (the half's name bar shows the counter) */
  compact?: boolean;
  /** How long the green "correct" feedback shows before the next item (default 500 ms) */
  feedbackMs?: number;
  /** The time ran out: the item locks and the right answer shows (counts as wrong) */
  expired?: boolean;
  /** An answer asks to lock the question; false = the clock already did */
  onLock?: () => boolean;
  /** Contest (rooms, duel): a wrong answer shows the right one this long, then moves on by itself */
  wrongAutoMs?: number;
}

/**
 * One item in a race / sprint / duel round: a small header (question n/total + timer) over the shared
 * `ItemView` (`compact`: drawn for one half of the two-on-one-phone screen, see ItemLayoutContext). A correct answer moves on by itself; a wrong one waits for "Mai departe", so the child
 * can read the right answer (ItemView's own flow).
 */
export default function ItemQuestionCard({
  item,
  questionNumber,
  totalQuestions,
  timeRemaining,
  onResult,
  compact = false,
  feedbackMs = 500,
  expired = false,
  onLock,
  wrongAutoMs,
}: ItemQuestionCardProps) {
  const { t } = useTranslation();
  useEffect(() => {
    if (expired) playWrong();
  }, [expired]);
  /* The right answer in words, the same text the "report a problem" snapshot keeps */
  const correctText = useMemo(
    () => (expired ? (buildReportSnapshot(item, 'game')?.correct ?? '') : ''),
    [expired, item],
  );
  return (
    <div className="w-full" data-compact={compact ? 'true' : undefined} role="region" aria-label={`${t('game.question')} ${questionNumber}/${totalQuestions}`}>
      {/* in a duel half the counter and the clock live in the half's name bar (DuelHalf) */}
      {!compact && (
        <div className="mb-2 mt-8 flex items-center justify-between px-1">
          <span className="text-sm font-semibold text-gray-500">{`${t('game.question')} ${questionNumber}/${totalQuestions}`}</span>
          {timeRemaining != null && (
            <span
              className={`rounded-full px-3 py-1 text-sm font-bold ${
                timeRemaining <= 5 ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-600'
              }`}
              aria-live="off"
            >
              {timeRemaining}s
            </span>
          )}
        </div>
      )}
      <ItemLayoutContext.Provider value={compact ? 'compact' : 'normal'}>
        <ItemLockContext.Provider value={onLock ?? null}>
          <ItemWrongAutoContext.Provider value={wrongAutoMs ?? null}>
            <ItemView
              item={item}
              feedbackMs={feedbackMs}
              disabled={expired}
              onAnswer={(result) => onResult(result.correct, result)}
            />
          </ItemWrongAutoContext.Provider>
        </ItemLockContext.Provider>
      </ItemLayoutContext.Provider>
      {expired && (
        <p
          role="status"
          aria-live="assertive"
          data-testid="time-expired"
          className={`rounded-2xl border-2 border-green-500 bg-green-100 text-center font-extrabold text-green-800 ${compact ? 'mt-1.5 px-2 py-1.5 text-sm' : 'mt-3 px-4 py-3 text-lg'}`}
        >
          {correctText ? t('game.timeUpItem', { answer: correctText }) : t('game.timeUpRevealNoAnswer')}
        </p>
      )}
    </div>
  );
}
