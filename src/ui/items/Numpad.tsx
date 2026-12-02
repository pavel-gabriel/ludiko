import { useContext, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ItemLayoutContext } from './itemFeedback';

interface NumpadProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  maxLength?: number;
}

const fullKeyClass =
  'min-h-[56px] rounded-xl border-2 border-ludiko-blue bg-white text-2xl font-extrabold text-ludiko-text shadow-sm active:scale-95 active:bg-ludiko-blue/20 disabled:cursor-not-allowed disabled:opacity-40';
/* inside one half of the two-on-one-phone screen: 48px keys (4 rows = 210px), no physical-keyboard shortcuts */
const compactKeyClass =
  'min-h-[48px] rounded-xl border-2 border-ludiko-blue bg-white text-xl font-extrabold text-ludiko-text shadow-sm active:scale-95 active:bg-ludiko-blue/20 disabled:cursor-not-allowed disabled:opacity-40';

/**
 * On-screen calculator-style numpad (no OS keyboard). Also accepts a physical keyboard:
 * number keys, Backspace and Enter (not in a duel half: two numpads would both take the same key press).
 */
export default function Numpad({ value, onChange, onSubmit, disabled, maxLength = 6 }: NumpadProps) {
  const { t } = useTranslation();
  const compact = useContext(ItemLayoutContext) === 'compact';
  const latest = useRef({ value, onChange, onSubmit, disabled, maxLength });
  latest.current = { value, onChange, onSubmit, disabled, maxLength };

  const press = (d: string) => {
    const cur = latest.current;
    if (cur.disabled || cur.value.length >= cur.maxLength) return;
    cur.onChange(cur.value === '0' ? d : cur.value + d);
  };
  const erase = () => {
    const cur = latest.current;
    if (!cur.disabled) cur.onChange(cur.value.slice(0, -1));
  };
  const submit = () => {
    const cur = latest.current;
    if (!cur.disabled && cur.value !== '') cur.onSubmit();
  };

  useEffect(() => {
    if (compact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') erase();
      else if (e.key === 'Enter' && target?.tagName !== 'BUTTON') submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  const keyClass = compact ? compactKeyClass : fullKeyClass;
  return (
    <div className={`mx-auto grid grid-cols-3 ${compact ? 'gap-1.5' : 'max-w-xs gap-2'}`} data-testid="numpad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
        <button key={d} type="button" disabled={disabled} onClick={() => press(d)} className={keyClass}>
          {d}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled || value === ''}
        onClick={erase}
        className={keyClass}
        aria-label={t('items.delete')}
      >
        <span aria-hidden="true">⌫</span>
      </button>
      <button type="button" disabled={disabled} onClick={() => press('0')} className={keyClass}>
        0
      </button>
      <button
        type="button"
        disabled={disabled || value === ''}
        onClick={submit}
        className={`rounded-xl bg-ludiko-green font-extrabold text-ludiko-text shadow-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${compact ? 'min-h-[48px] text-base' : 'min-h-[56px] text-xl'}`}
      >
        {t('items.done')}
      </button>
    </div>
  );
}
