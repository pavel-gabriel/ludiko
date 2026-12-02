import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { NumberInputItem } from '@/engine/types';
import ItemShell from './ItemShell';
import Numpad from './Numpad';
import { ItemLayoutContext } from './itemFeedback';
import { useItemAnswer, type ItemRendererProps } from './useItemAnswer';

export default function NumberInputItemView({
  item,
  onAnswer,
  disabled,
  feedbackMs,
}: ItemRendererProps<NumberInputItem>) {
  const { t } = useTranslation();
  const { result, submit, proceed } = useItemAnswer(item, onAnswer, feedbackMs);
  const compact = useContext(ItemLayoutContext) === 'compact';
  const [value, setValue] = useState('');
  const locked = disabled || result !== null;

  const tone = result === null ? 'border-ludiko-blue bg-white' : result.correct ? 'border-green-500 bg-green-100' : 'border-amber-400 bg-amber-50';

  return (
    <ItemShell
      item={item}
      result={result}
      onContinue={proceed}
      correctAnswer={String(item.correct)}
      aside={
        <Numpad
          value={value}
          onChange={setValue}
          onSubmit={() => submit({ type: 'number-input', value: Number(value) })}
          disabled={locked}
        />
      }
    >
      <output
        aria-label={t('items.yourAnswer')}
        aria-live="off"
        className={`mx-auto flex items-center justify-center rounded-2xl border-2 font-extrabold tracking-wider text-ludiko-text ${
          compact ? 'min-h-[56px] px-2 text-3xl' : 'mb-3 min-h-[64px] max-w-xs px-4 text-4xl'
        } ${tone}`}
      >
        {value === '' ? <span className="text-gray-300" aria-hidden="true">?</span> : value}
        {result?.correct && <span className="ml-2 text-green-700" aria-hidden="true">✓</span>}
      </output>
    </ItemShell>
  );
}
