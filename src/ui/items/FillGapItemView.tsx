import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseNumeric } from '@/engine/items/check';
import { localize, type FillGapItem } from '@/engine/types';
import ItemShell from './ItemShell';
import Numpad from './Numpad';
import { ItemLayoutContext } from './itemFeedback';
import { useItemAnswer, type ItemRendererProps } from './useItemAnswer';

const GAP = '{{gap}}';

/** Sentence/equation with the gap shown inline as a box */
function Sentence({ template, gap, tone }: { template: string; gap: string; tone: string }) {
  const { t } = useTranslation();
  const compact = useContext(ItemLayoutContext) === 'compact';
  const parts = template.includes(GAP) ? template.split(GAP) : [template, ''];
  const box = (
    <span
      role="img"
      aria-label={gap !== '' ? gap : t('items.gap')}
      className={`mx-1 inline-flex items-center justify-center rounded-xl border-2 px-2 align-middle ${compact ? 'min-h-[44px] min-w-[48px]' : 'min-h-[48px] min-w-[56px]'} ${tone}`}
    >
      <span aria-hidden="true">{gap === '' ? '?' : gap}</span>
    </span>
  );
  return (
    <p className={`text-center font-extrabold text-ludiko-text ${compact ? 'text-2xl leading-snug' : 'mb-4 text-3xl leading-relaxed'}`}>
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 ? box : null}
        </span>
      ))}
    </p>
  );
}

export default function FillGapItemView({ item, onAnswer, disabled, feedbackMs }: ItemRendererProps<FillGapItem>) {
  const { t, i18n } = useTranslation();
  const { result, submit, proceed } = useItemAnswer(item, onAnswer, feedbackMs);
  const compact = useContext(ItemLayoutContext) === 'compact';
  const [value, setValue] = useState('');
  const locked = disabled || result !== null;
  const template = localize(item.template, i18n.language);
  const numeric = parseNumeric(item.correct) !== null;

  const tone =
    result === null
      ? 'border-ludiko-blue border-dashed bg-white'
      : result.correct
        ? 'border-green-500 bg-green-100 text-green-900'
        : 'border-amber-400 bg-amber-50 text-amber-900';

  const send = (v: string) => submit({ type: 'fill-gap', value: v });
  const hasOptions = !!item.options && item.options.length > 0;
  /* a number to type: the numpad goes next to the sentence in a duel half */
  const typedNumber = !hasOptions && numeric;

  return (
    <ItemShell
      item={item}
      result={result}
      onContinue={proceed}
      correctAnswer={<Sentence template={template} gap={item.correct} tone="border-green-500 bg-green-100 text-green-900" />}
      aside={typedNumber ? <Numpad value={value} onChange={setValue} onSubmit={() => send(value)} disabled={locked} /> : undefined}
      revealInPlace={hasOptions}
    >
      <Sentence template={template} gap={value} tone={tone} />

      {hasOptions ? (
        <div className={`grid grid-cols-2 ${compact ? 'mt-2 gap-1.5' : 'gap-3'}`}>
          {item.options?.map((o) => (
            <button
              key={o}
              type="button"
              disabled={locked}
              onClick={() => {
                setValue(o);
                send(o);
              }}
              className={`rounded-2xl border-2 border-ludiko-blue bg-white font-extrabold text-ludiko-text active:scale-95 active:bg-ludiko-blue/20 disabled:cursor-default disabled:opacity-60 ${compact ? 'min-h-[52px] px-2 py-1 text-xl' : 'min-h-[60px] px-3 py-2 text-2xl'}`}
            >
              {o}
            </button>
          ))}
        </div>
      ) : typedNumber ? null : (
        <form
          className={`flex gap-2 ${compact ? 'mt-2' : ''}`}
          onSubmit={(e) => {
            e.preventDefault();
            if (!locked && value.trim() !== '') send(value);
          }}
        >
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            disabled={locked}
            aria-label={t('items.typeAnswer')}
            placeholder={t('items.typeAnswer')}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            className="min-h-[56px] min-w-0 flex-1 rounded-xl border-2 border-ludiko-blue px-3 text-xl font-bold text-ludiko-text"
          />
          <button
            type="submit"
            disabled={locked || value.trim() === ''}
            className="min-h-[56px] rounded-xl bg-ludiko-green px-5 text-xl font-extrabold text-ludiko-text shadow-md active:scale-95 disabled:opacity-40"
          >
            {t('items.done')}
          </button>
        </form>
      )}
    </ItemShell>
  );
}
