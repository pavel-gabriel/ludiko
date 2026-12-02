import { useState, useCallback, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { MemoryCard } from '@/utils/types';
import { cardsMatch } from '@/memory/deck';
import { playCorrect, playWrong } from '@/utils/sounds';
import { cardAriaLabel, cardName, SHADOW_STYLE } from '@/components/games/MemoryGame/cardLabel';

interface InteractiveMemoryPanelProps {
  cards: MemoryCard[];
  totalPairs: number;
  matchedCount: number;
  onMatchFound: () => void;
  colorAccent: 'blue' | 'pink';
  /** Show each picture's name under it */
  showNames?: boolean;
  /** "Mutări": the counter is called moves */
  movesLabel?: boolean;
}

const GAP = 4;
/** Cards never get smaller than a finger (the duel allows at most 20 pairs so that 44 px fit in a 360 px half) */
export const MEMORY_MIN_CARD = 44;
const MEMORY_MAX_CARD = 88;

/**
 * The column count (and card size in px) that makes the biggest square cards fit `count` cards into a `w` x `h` box.
 * Pure, so the layout of every board size is testable without a browser.
 */
export function bestMemoryGrid(count: number, w: number, h: number, gap = GAP): { cols: number; size: number } {
  let best = { cols: Math.min(count, 4), size: 0 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols);
    const size = Math.floor(Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows));
    if (size > best.size) best = { cols, size };
  }
  return { cols: best.cols, size: Math.min(best.size, MEMORY_MAX_CARD) };
}

export default function InteractiveMemoryPanel({
  cards,
  totalPairs,
  matchedCount,
  onMatchFound,
  colorAccent,
  showNames = false,
  movesLabel = false,
}: InteractiveMemoryPanelProps) {
  const { t, i18n } = useTranslation();
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedIndices, setMatchedIndices] = useState<Set<number>>(new Set());
  const [tries, setTries] = useState(0);
  const lockRef = useRef(false);
  /* the room the board has inside this half: the grid is sized from it, so every card stays at least 44 px */
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setArea((a) => (a && a.w === w && a.h === h ? a : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const bgColor = colorAccent === 'blue' ? 'bg-ludiko-blue' : 'bg-ludiko-pink';
  /* before the first measure (and without ResizeObserver: tests) a plain 4-6 column grid of square cards */
  const measured = area && area.w > 0 && area.h > 0 ? bestMemoryGrid(cards.length, area.w, area.h) : null;
  const grid = measured ?? { cols: cards.length <= 12 ? 4 : cards.length <= 30 ? 6 : 8, size: 0 };
  const size = measured ? measured.size : 40;

  const handleFlip = useCallback(
    (index: number) => {
      if (lockRef.current || matchedIndices.has(index) || flippedIndices.includes(index)) return;

      const newFlipped = [...flippedIndices, index];
      setFlippedIndices(newFlipped);

      if (newFlipped.length === 2) {
        lockRef.current = true;
        setTries((prev) => prev + 1);
        const [first, second] = newFlipped;
        const isMatch = cardsMatch(cards[first], cards[second]);

        setTimeout(() => {
          if (isMatch) {
            playCorrect();
            setMatchedIndices((prev) => {
              const next = new Set(prev);
              next.add(first);
              next.add(second);
              return next;
            });
            onMatchFound();
          } else {
            playWrong();
          }
          setFlippedIndices([]);
          lockRef.current = false;
        }, 600);
      }
    },
    [flippedIndices, matchedIndices, cards, onMatchFound],
  );

  const allMatched = matchedCount >= totalPairs;
  /* picture and name sizes follow the card */
  const pictureSize = Math.round(size * (showNames ? 0.42 : 0.55));
  const textSize = Math.max(10, Math.min(15, Math.round(size * 0.24)));

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="duel-memory">
      {/* Stats row */}
      <div className="flex shrink-0 items-center justify-between px-1 pb-1">
        <span className="text-xs font-semibold text-gray-600">
          {t('game.matchesFound')}: {matchedCount}/{totalPairs}
        </span>
        <span className="text-xs text-gray-500">
          {movesLabel ? t('game.moves') : t('game.tries')}: {tries}
        </span>
      </div>

      {/* Card grid */}
      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center">
        {allMatched ? (
          <p className="text-lg font-bold text-ludiko-green">{t('game.finished')}</p>
        ) : (
          <div
            className={`grid ${measured ? '' : 'w-full'}`}
            style={{
              gridTemplateColumns: measured ? `repeat(${grid.cols}, ${size}px)` : `repeat(${grid.cols}, minmax(0, 1fr))`,
              ...(measured ? { gridAutoRows: `${size}px` } : {}),
              gap: GAP,
            }}
            role="grid"
          >
            {cards.map((card, i) => {
              const isFlipped = flippedIndices.includes(i);
              const isMatched = matchedIndices.has(i);
              const showFace = isFlipped || isMatched;

              return (
                <button
                  key={card.id}
                  onClick={() => handleFlip(i)}
                  disabled={lockRef.current || isMatched || isFlipped}
                  aria-label={
                    showFace
                      ? cardAriaLabel(card, i18n.language, (name) => t('memory.shadowOf', { name }))
                      : t('memory.hiddenCard')
                  }
                  className={`flex w-full flex-col items-center justify-center overflow-hidden rounded-lg transition-all ${measured ? 'h-full' : 'aspect-square'} duration-200 motion-reduce:transition-none
                    ${showFace ? '' : `${bgColor} hover:opacity-80`}
                    ${isMatched ? 'bg-ludiko-green/30 ring-1 ring-green-400' : showFace ? 'bg-white border border-gray-300' : ''}
                    ${!isMatched && !isFlipped ? 'active:scale-95 cursor-pointer' : ''}
                  `}
                >
                  {showFace ? (
                    <>
                      <span
                        className={card.isText ? 'break-words text-center font-extrabold leading-tight text-ludiko-text' : 'leading-none'}
                        style={{
                          fontSize: card.isText ? textSize : pictureSize,
                          ...(card.shadow ? SHADOW_STYLE : {}),
                        }}
                        aria-hidden="true"
                      >
                        {card.emoji}
                      </span>
                      {showNames && !card.isText && (
                        <span className="block max-w-full break-words text-center text-[9px] font-bold leading-none text-ludiko-text/80" aria-hidden="true">
                          {cardName(card, i18n.language)}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-sm text-white/60">?</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
