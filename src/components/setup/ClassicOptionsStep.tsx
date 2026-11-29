import { useTranslation } from 'react-i18next';
import type { Operation, OperationCount, ShapeMode } from '@/utils/types';
import { OPERATIONS, opSymbol } from '@/utils/constants';
import { hasMixedPrecedence } from '@/services/mathExpression';
import OptionCard from './OptionCard';
import { MODE_EMOJI, MODE_TONE } from './modes';
import { classicOptions, practiceIssue, type SetupChoices, type SetupContext, type SetupMode } from './setupModel';

interface ClassicOptionsStepProps {
  context: SetupContext;
  choices: SetupChoices;
  onChange: (patch: Partial<SetupChoices>) => void;
  /** Cursă / Sprint (rooms): switching also moves the time to that mode's default */
  onPace: (mode: Extract<SetupMode, 'race' | 'sprint'>) => void;
}

const COUNTS: readonly OperationCount[] = [1, 2, 3];

const panel = 'space-y-2 rounded-2xl bg-white p-3 shadow';
const label = 'text-sm font-semibold';

/**
 * "Setări joc": what the chosen classic game asks before it starts. Calcule / Ecuații: the operations and how many
 * of them one expression has; Forme: find the shape or the word; online rooms (also the teacher's): Cursă or Sprint.
 * A game without any of these skips the step. Shared by the game wizard and the teacher's session wizard.
 */
export default function ClassicOptionsStep({ context, choices, onChange, onPace }: ClassicOptionsStepProps) {
  const { t } = useTranslation();
  const o = classicOptions(context, choices);
  const issue = practiceIssue(choices);
  const equations = choices.classicType === 'equations';
  const count = choices.operationCount;

  const toggleOp = (op: Operation) =>
    onChange({
      operations: choices.operations.includes(op) ? choices.operations.filter((x) => x !== op) : [...choices.operations, op],
    });

  return (
    <div className="space-y-4">
      {o.operations && (
        <>
          <div className={panel} role="group" aria-label={t('create.operations')}>
            <span className={label}>{t('create.operations')}</span>
            <div className="flex gap-2">
              {OPERATIONS.map((op) => (
                <button
                  key={op}
                  type="button"
                  aria-pressed={choices.operations.includes(op)}
                  onClick={() => toggleOp(op)}
                  data-testid={`op-${op}`}
                  className={`flex-1 min-h-[3.5rem] rounded-xl text-3xl font-bold transition-colors ${
                    choices.operations.includes(op) ? 'bg-ludiko-green text-ludiko-text' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  {opSymbol(op)}
                </button>
              ))}
            </div>
          </div>

          <div className={panel} role="group" aria-label={t('setup.options.countTitle')}>
            <span className={label}>{t('setup.options.countTitle')}</span>
            <div className="grid grid-cols-3 gap-2">
              {COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={count === n}
                  onClick={() => onChange({ operationCount: n })}
                  data-testid={`op-count-${n}`}
                  aria-label={t(`setup.options.counts.${n}`)}
                  className={`min-h-[3.5rem] rounded-xl text-2xl font-extrabold transition-colors ${
                    count === n ? 'bg-ludiko-purple text-ludiko-text' : 'bg-gray-100 hover:bg-gray-200'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="text-sm font-semibold text-gray-600" data-testid="op-count-example">
              {t(`setup.options.example.${equations ? 'equations' : 'math'}.${count}`)}
            </p>
            {count > 1 && hasMixedPrecedence(choices.operations) && (
              <p className="rounded-xl bg-ludiko-yellow/40 p-2 text-sm font-semibold text-ludiko-text" data-testid="order-tip">
                {t('setup.options.orderTip')}
              </p>
            )}
          </div>
        </>
      )}

      {o.shapeMode && (
        <div className={panel} role="group" aria-label={t('create.shapeMode')}>
          <span className={label}>{t('create.shapeMode')}</span>
          <div className="flex gap-2">
            {(['image', 'word'] as ShapeMode[]).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={choices.shapeMode === m}
                onClick={() => onChange({ shapeMode: m })}
                className={`min-h-[3.5rem] flex-1 rounded-xl px-2 py-2 text-base font-bold transition-colors ${
                  choices.shapeMode === m ? 'bg-ludiko-purple text-ludiko-text' : 'bg-gray-100 hover:bg-gray-200'
                }`}
              >
                {t(`create.shapeMode${m.charAt(0).toUpperCase() + m.slice(1)}`)}
              </button>
            ))}
          </div>
        </div>
      )}

      {o.pace && (
        <div role="group" aria-label={t('setup.options.pace')} className="space-y-2">
          <span className={label}>{t('setup.options.pace')}</span>
          <div className="grid grid-cols-2 gap-3">
            {(['race', 'sprint'] as const).map((m) => (
              <OptionCard
                key={m}
                layout="tile"
                emoji={MODE_EMOJI[m]}
                title={t(`setup.mode.${m}.title`)}
                sub={t(`setup.mode.${m}.sub`)}
                tone={MODE_TONE[m]}
                selected={choices.mode === m}
                onClick={() => onPace(m)}
                testId={`pace-${m}`}
              />
            ))}
          </div>
        </div>
      )}

      {/* What blocks "Înainte" */}
      <div aria-live="polite">
        {issue === 'operations' && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {t('setup.practice.operationsNeeded')}
          </p>
        )}
      </div>
    </div>
  );
}
