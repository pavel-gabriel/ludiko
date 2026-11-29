import { useTranslation } from 'react-i18next';
import type { Operation } from '@/utils/types';
import { EQUATION_VARIABLE, opSymbol } from '@/utils/constants';
import { hasMixedPrecedence } from '@/services/mathExpression';

/** The hidden number of an equation: a dashed box with the letter */
export function UnknownBox() {
  const { t } = useTranslation();
  return (
    <span
      className="inline-flex items-center justify-center min-w-[1.4em] px-1 rounded-xl border-4 border-dashed border-ludiko-purple bg-ludiko-purple/10 text-ludiko-purple italic"
      aria-label={t('game.unknownValue', { variable: EQUATION_VARIABLE })}
    >
      {EQUATION_VARIABLE}
    </span>
  );
}

interface ExpressionViewProps {
  terms: readonly number[];
  ops: readonly Operation[];
  /** Equation: position of the hidden number in `terms` */
  hiddenIndex?: number;
  /** After "=": the result (equation) or "?" when absent */
  result?: number;
  /** Tailwind text size classes; defaults to a size that fits the number of terms on a phone */
  className?: string;
  /** Show "Întâi × și ÷, apoi + și −" under expressions where the order of operations matters */
  showHint?: boolean;
}

/**
 * An expression with several operations ("7 + 5 − 3 = ?", "a × 3 + 2 = 14"): each number and sign is its own
 * piece so a long one wraps between them instead of overflowing a 400px screen.
 */
export default function ExpressionView({ terms, ops, hiddenIndex, result, className, showHint = true }: ExpressionViewProps) {
  const { t } = useTranslation();
  const size = className ?? (terms.length <= 3 ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl');
  return (
    <div data-testid="expression">
      <p
        className={`${size} font-extrabold text-ludiko-text inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1`}
        aria-live="polite"
      >
        {terms.map((n, i) => (
          <span key={i} className="contents">
            {i > 0 && <span>{opSymbol(ops[i - 1])}</span>}
            {i === hiddenIndex ? <UnknownBox /> : <span>{n}</span>}
          </span>
        ))}
        <span>=</span>
        <span>{result ?? '?'}</span>
      </p>
      {showHint && hasMixedPrecedence(ops) && (
        <p className="mt-2 text-sm font-semibold text-ludiko-purple" data-testid="order-hint">
          {t('game.orderHint')}
        </p>
      )}
    </div>
  );
}
