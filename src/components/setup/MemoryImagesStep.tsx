import { useTranslation } from 'react-i18next';
import HowToPlay from '@/ui/guide/HowToPlay';
import {
  PARTNER_IDS,
  SET_PREVIEW,
  THEME_IDS,
  isPartnerSet,
  themeLabelKey,
  type MemorySetId,
} from '@/memory/catalog';
import type { SetupChoices } from './setupModel';

const SHADOW_STYLE = { filter: 'brightness(0)' } as const;

interface SetTileProps {
  id: MemorySetId;
  title: string;
  sub?: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** A big tile: three preview pictures, the title and an optional hint (400px wide: two per row) */
function SetTile({ id, title, sub, selected, disabled = false, onClick }: SetTileProps) {
  const preview = SET_PREVIEW[id];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      data-testid={`memory-set-${id}`}
      className={`relative flex min-h-[7.5rem] w-full flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 py-3 text-center transition-all active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:cursor-not-allowed disabled:opacity-40 ${
        selected ? 'border-4 border-ludiko-purple shadow-md' : 'border-4 border-transparent shadow'
      }`}
    >
      <span aria-hidden="true" className="flex items-center justify-center gap-1 text-3xl leading-none">
        {preview.map((emoji, i) => (
          <span key={i} style={id === 'shadows' && i === 1 ? SHADOW_STYLE : undefined}>
            {emoji}
          </span>
        ))}
      </span>
      <span className="block text-sm font-extrabold leading-tight text-ludiko-text">{title}</span>
      {sub && <span className="block text-xs leading-snug text-gray-500">{sub}</span>}
      {selected && (
        <span aria-hidden="true" className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ludiko-purple text-sm font-extrabold text-white">
          ✓
        </span>
      )}
    </button>
  );
}

interface MemoryImagesStepProps {
  choices: SetupChoices;
  onChange: (patch: Partial<SetupChoices>) => void;
}

/**
 * "Ce imagini?" (memory only): theme tiles, partner-set tiles (pairs that belong together) and the "Arată numele"
 * toggle. Memory is pictures only: there is no skill picker here.
 */
export default function MemoryImagesStep({ choices, onChange }: MemoryImagesStepProps) {
  const { t } = useTranslation();
  const missing = choices.memoryVariant === 'missing';
  const partner = isPartnerSet(choices.memoryTheme);

  return (
    <div className="space-y-4">
      <section aria-labelledby="memory-themes">
        <h3 id="memory-themes" className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-500">
          {t('memory.themesTitle')}
        </h3>
        <div className="grid grid-cols-2 gap-3">
          {THEME_IDS.map((id) => (
            <SetTile
              key={id}
              id={id}
              title={t(themeLabelKey(id))}
              sub={id === 'mixed' ? t('memory.themeSub.mixed') : undefined}
              selected={choices.memoryTheme === id}
              onClick={() => onChange({ memoryTheme: id })}
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="memory-partners">
        <h3 id="memory-partners" className="mb-2 text-sm font-bold uppercase tracking-wide text-gray-500">
          {t('memory.partnersTitle')}
        </h3>
        {missing && <p className="mb-2 text-sm font-semibold text-gray-600">{t('memory.partnersMissingOff')}</p>}
        <div className="grid grid-cols-2 gap-3">
          {PARTNER_IDS.map((id) => (
            <SetTile
              key={id}
              id={id}
              title={t(themeLabelKey(id))}
              sub={t(`memory.themeSub.${id}`)}
              selected={choices.memoryTheme === id}
              disabled={missing}
              onClick={() => onChange({ memoryTheme: id })}
            />
          ))}
        </div>
        {partner && !missing && <HowToPlay topic="memoryPartners" className="mt-3" />}
      </section>

      <button
        type="button"
        role="switch"
        aria-checked={choices.memoryNames}
        onClick={() => onChange({ memoryNames: !choices.memoryNames })}
        data-testid="memory-names-toggle"
        className={`flex min-h-[3.5rem] w-full items-center gap-3 rounded-2xl border-4 bg-white px-4 py-2 text-left shadow-sm transition-colors ${
          choices.memoryNames ? 'border-ludiko-purple' : 'border-transparent'
        }`}
      >
        <span aria-hidden="true" className="text-2xl">🔤</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-extrabold text-ludiko-text">{t('memory.names.label')}</span>
          <span className="block text-xs text-gray-500">{t('memory.names.sub')}</span>
        </span>
        <span
          aria-hidden="true"
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors motion-reduce:transition-none ${choices.memoryNames ? 'bg-ludiko-purple' : 'bg-gray-300'}`}
        >
          <span
            className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all motion-reduce:transition-none ${choices.memoryNames ? 'left-[1.375rem]' : 'left-0.5'}`}
          />
        </span>
      </button>
    </div>
  );
}
