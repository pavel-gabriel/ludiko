import { useTranslation } from 'react-i18next';
import type { MemoryCard } from '@/utils/types';
import { cardAriaLabel, cardName, SHADOW_STYLE } from './cardLabel';

interface MemoryBoardProps {
  cards: MemoryCard[];
  flippedIndices: number[];
  matchedIndices: Set<number>;
  onFlip: (index: number) => void;
  disabled: boolean;
  /** Show each picture's name under it (reading aid, off by default) */
  showNames?: boolean;
}

/** Compute optimal column count based on total cards */
function getGridCols(cardCount: number): number {
  if (cardCount <= 8) return 4;
  if (cardCount <= 12) return 4;
  if (cardCount <= 20) return 5;
  if (cardCount <= 30) return 6;
  if (cardCount <= 48) return 8;
  return 10;
}

/** Compute emoji size class based on card count */
function getEmojiSize(cardCount: number): string {
  if (cardCount <= 12) return 'text-3xl sm:text-4xl';
  if (cardCount <= 24) return 'text-2xl sm:text-3xl';
  if (cardCount <= 48) return 'text-xl sm:text-2xl';
  return 'text-lg sm:text-xl';
}

/** Text faces (item-based memory: "3 + 4", "ve-ve-ri-ță") are smaller than emoji and may wrap */
function textFaceClass(text: string, cardCount: number): string {
  const small = cardCount > 24 || text.length > 9;
  return `${small ? 'text-xs sm:text-sm' : 'text-base sm:text-lg'} font-extrabold leading-tight text-ludiko-text break-words text-center px-0.5`;
}

export default function MemoryBoard({
  cards,
  flippedIndices,
  matchedIndices,
  onFlip,
  disabled,
  showNames = false,
}: MemoryBoardProps) {
  const { t, i18n } = useTranslation();
  const cols = getGridCols(cards.length);
  const emojiSize = getEmojiSize(cards.length);
  const isLarge = cards.length > 24;

  return (
    <div
      className="grid gap-1 sm:gap-1.5 w-full max-w-lg mx-auto"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
      role="grid"
      aria-label={t('a11y.memoryGrid')}
    >
      {cards.map((card, i) => {
        const isFlipped = flippedIndices.includes(i);
        const isMatched = matchedIndices.has(i);
        const showFace = isFlipped || isMatched;

        return (
          <button
            key={card.id}
            onClick={() => onFlip(i)}
            disabled={disabled || isMatched || isFlipped}
            aria-label={
              showFace
                ? cardAriaLabel(card, i18n.language, (name) => t('memory.shadowOf', { name }))
                : t('memory.hiddenCard')
            }
            className={`aspect-square min-h-[44px] font-bold flex flex-col items-center justify-center
              transition-all duration-300 transform motion-reduce:transition-none motion-reduce:transform-none
              ${isLarge ? 'rounded-lg' : 'rounded-xl'}
              ${showFace ? 'rotate-y-0 scale-100' : 'bg-ludiko-purple hover:bg-ludiko-purple/80'}
              ${isMatched ? 'bg-ludiko-green/30 ring-2 ring-green-400' : showFace ? 'bg-white border-2 border-ludiko-blue' : ''}
              ${!disabled && !isMatched && !isFlipped ? 'active:scale-95 hover:scale-105 cursor-pointer' : ''}
            `}
          >
            {showFace ? (
              <>
                <span
                  className={card.isText ? textFaceClass(card.emoji, cards.length) : emojiSize}
                  style={card.shadow ? SHADOW_STYLE : undefined}
                  aria-hidden="true"
                >
                  {card.emoji}
                </span>
                {showNames && !card.isText && (
                  <span className="block max-w-full break-words px-0.5 text-center text-[10px] font-bold leading-tight text-ludiko-text/80 sm:text-xs" aria-hidden="true">
                    {cardName(card, i18n.language)}
                  </span>
                )}
              </>
            ) : (
              <span className={`${isLarge ? 'text-lg' : 'text-2xl'} text-white/60`}>?</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
