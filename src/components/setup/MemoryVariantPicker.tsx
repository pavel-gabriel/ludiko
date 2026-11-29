import { useTranslation } from 'react-i18next';
import HowToPlay, { type HowToPlayTopic } from '@/ui/guide/HowToPlay';
import { MEMORY_VARIANTS, VARIANT_EMOJI } from '@/memory/catalog';
import type { MemoryVariant } from '@/utils/types';
import OptionCard from './OptionCard';

/** "Cum se joacă?" topic of each variant */
export const VARIANT_TOPIC: Record<MemoryVariant, HowToPlayTopic> = {
  classic: 'memory',
  timer: 'memoryTimer',
  moves: 'memoryMoves',
  missing: 'memoryMissing',
};

const TONE = { classic: 'green', timer: 'blue', moves: 'yellow', missing: 'pink' } as const;

interface MemoryVariantPickerProps {
  value: MemoryVariant;
  onChange: (variant: MemoryVariant) => void;
  duel: boolean;
}

/** Under "Memorie" on the mode step: Clasic / Contra cronometru / Mutări / Ce lipsește? as four tiles, then how to play it */
export default function MemoryVariantPicker({ value, onChange, duel }: MemoryVariantPickerProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3" data-testid="memory-variants">
      <h3 id="memory-variant-title" className="text-sm font-bold uppercase tracking-wide text-gray-500">
        {t('memory.variantTitle')}
      </h3>
      <div className="grid grid-cols-2 gap-3" role="group" aria-labelledby="memory-variant-title">
        {MEMORY_VARIANTS.map((v) => (
          <OptionCard
            key={v}
            layout="tile"
            emoji={VARIANT_EMOJI[v]}
            title={t(`memory.variant.${v}.title`)}
            sub={t(`memory.variant.${v}.sub`)}
            tone={TONE[v]}
            selected={value === v}
            onClick={() => onChange(v)}
            testId={`memory-variant-${v}`}
          />
        ))}
      </div>
      <HowToPlay key={value} topic={VARIANT_TOPIC[value]} duel={duel} />
    </div>
  );
}
