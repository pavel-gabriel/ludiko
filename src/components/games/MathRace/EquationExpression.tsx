import { useTranslation } from 'react-i18next';
import type { Question } from '@/utils/types';
import { EQUATION_VARIABLE, opSymbol } from '@/utils/constants';
import { hasMixedPrecedence } from '@/services/mathExpression';
import ExpressionView, { UnknownBox } from './ExpressionView';

interface EquationExpressionProps {
  question: Question;
  /** Tailwind text size classes for the expression */
  className?: string;
  /** Show the "Find the value of a" hint under equations */
  showHint?: boolean;
}

/** Renders an equation question, e.g. "a + 4 = 7", with the unknown highlighted */
export default function EquationExpression({
  question,
  className = 'text-5xl',
  showHint = true,
}: EquationExpressionProps) {
  const { t } = useTranslation();

  /* several operations: "a + 4 − 2 = 9", the hidden number can be any of them */
  if (question.terms && question.ops) {
    return (
      <div>
        <ExpressionView
          terms={question.terms}
          ops={question.ops}
          hiddenIndex={question.unknownIndex}
          result={question.result}
          className={className}
          showHint={false}
        />
        {showHint && (
          <>
            <p className="mt-2 text-sm font-semibold text-ludiko-purple">{t('game.findValue', { variable: EQUATION_VARIABLE })}</p>
            {hasMixedPrecedence(question.ops) && (
              <p className="text-sm font-semibold text-ludiko-purple" data-testid="order-hint">
                {t('game.orderHint')}
              </p>
            )}
          </>
        )}
      </div>
    );
  }

  const left = question.unknown === 'a' ? <UnknownBox /> : <span>{question.a}</span>;
  const right = question.unknown === 'b' ? <UnknownBox /> : <span>{question.b}</span>;

  return (
    <div>
      <p
        className={`${className} font-extrabold text-ludiko-text inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1`}
        aria-live="polite"
      >
        {left}
        <span>{opSymbol(question.operation)}</span>
        {right}
        <span>=</span>
        <span>{question.result}</span>
      </p>
      {showHint && (
        <p className="mt-2 text-sm font-semibold text-ludiko-purple">
          {t('game.findValue', { variable: EQUATION_VARIABLE })}
        </p>
      )}
    </div>
  );
}
