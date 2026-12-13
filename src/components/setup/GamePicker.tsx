import { useTranslation } from 'react-i18next';
import HowToPlay from '@/ui/guide/HowToPlay';
import FilterChips from '@/ui/common/FilterChips';
import type { MemoryVariant } from '@/utils/types';
import OptionCard from './OptionCard';
import MemoryVariantPicker from './MemoryVariantPicker';
import { FILTER_EMOJI, GAME_EMOJI, GAME_TONE, gameSubKey, gameTitleKey } from './modes';
import {
  chosenGame,
  filtersFor,
  tilesFor,
  type GameFilter,
  type SetupChoices,
  type SetupContext,
  type SetupGame,
} from './setupModel';

interface GamePickerProps {
  context: SetupContext;
  choices: SetupChoices;
  /** Kept by the wizard for the current visit only (nothing is remembered between visits) */
  filter: GameFilter;
  /** The wizard also clears the chosen game when the new filter hides it (`withFilter`) */
  onFilter: (filter: GameFilter) => void;
  onPick: (game: SetupGame) => void;
  onVariant: (variant: MemoryVariant) => void;
}

/**
 * "Ce jucăm?": one games zone. Filter chips (Toate / Matematică / Toate materiile / Memorie și atenție) above a single
 * grid of equal tiles: Exerciții din materii (step 2 picks what to practise), Memorie, Calcule, Ecuații, Numărăm,
 * Șirul numerelor, Forme, and in single player "Cei mici" (3–6 ani: `onPick('little')`, the wizard opens /mici). Under
 * it, the memory variants or "Cum se joacă?" for the chosen game. Shared by the game wizard and the teacher's session
 * wizard (which, like rooms and the duel, has no "Cei mici").
 */
export default function GamePicker({ context, choices, filter, onFilter, onPick, onVariant }: GamePickerProps) {
  const { t } = useTranslation();
  const chosen = chosenGame(choices);
  return (
    <div className="space-y-4" role="group" aria-label={t('setup.step.mode')}>
      <FilterChips
        label={t('setup.filter.label')}
        testId="game-filter"
        value={filter}
        onChange={onFilter}
        options={filtersFor(context).map((f) => ({ value: f, label: t(`setup.filter.${f}`), icon: FILTER_EMOJI[f] }))}
      />

      <div className="grid grid-cols-2 gap-3" data-testid="game-grid">
        {tilesFor(filter, context).map((g) => (
          <OptionCard
            key={g}
            layout="tile"
            emoji={GAME_EMOJI[g]}
            title={t(gameTitleKey(g))}
            sub={t(gameSubKey(g))}
            tone={GAME_TONE[g]}
            selected={chosen === g}
            onClick={() => onPick(g)}
            testId={`game-${g}`}
          />
        ))}
      </div>

      <div>
        {chosen === null ? (
          <p className="text-sm font-semibold text-gray-600" aria-live="polite" data-testid="game-choose-one">
            {t('setup.chooseGame')}
          </p>
        ) : chosen === 'memory' ? (
          <MemoryVariantPicker value={choices.memoryVariant} onChange={onVariant} duel={context === 'duel'} />
        ) : (
          <HowToPlay key={chosen} topic={chosen} duel={context === 'duel'} />
        )}
      </div>
    </div>
  );
}
