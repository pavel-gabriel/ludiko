import { useTranslation } from 'react-i18next';
import HowToPlay from '@/ui/guide/HowToPlay';
import type { MemoryVariant } from '@/utils/types';
import OptionCard from './OptionCard';
import MemoryVariantPicker from './MemoryVariantPicker';
import { GAME_EMOJI, GAME_TONE, MODE_EMOJI, MODE_TONE, gameTitleKey } from './modes';
import { GAME_TILES, chosenGame, modesFor, type SetupChoices, type SetupContext, type SetupGame } from './setupModel';

interface GamePickerProps {
  context: SetupContext;
  choices: SetupChoices;
  onPick: (game: SetupGame) => void;
  onVariant: (variant: MemoryVariant) => void;
}

const heading = 'text-sm font-bold uppercase tracking-wide text-gray-500';

/**
 * "Ce jucăm?" in two clear groups: "Cu exerciții din materii" (Cursă, Sprint: the next step picks what to practise)
 * and "Jocuri" (Memorie, Calcule, Ecuații, Numărăm, Șirul numerelor, Forme: each is a game of its own). Under them,
 * the memory variants or "Cum se joacă?" for the chosen game. Shared by the game wizard and the teacher's session wizard.
 */
export default function GamePicker({ context, choices, onPick, onVariant }: GamePickerProps) {
  const { t } = useTranslation();
  const chosen = chosenGame(choices);
  return (
    <div className="space-y-5" role="group" aria-label={t('setup.step.mode')}>
      <section className="space-y-3" aria-labelledby="game-group-subjects" data-testid="group-subjects">
        <div>
          <h3 id="game-group-subjects" className={heading}>
            {t('setup.group.subjects')}
          </h3>
          <p className="text-xs text-gray-500">{t('setup.group.subjectsSub')}</p>
        </div>
        {modesFor(context).map((m) => (
          <OptionCard
            key={m}
            emoji={MODE_EMOJI[m]}
            title={t(`setup.mode.${m}.title`)}
            sub={t(`setup.mode.${m}.sub`)}
            tone={MODE_TONE[m]}
            selected={chosen === m}
            onClick={() => onPick(m)}
            testId={`game-${m}`}
          />
        ))}
      </section>

      <section className="space-y-3" aria-labelledby="game-group-games" data-testid="group-games">
        <div>
          <h3 id="game-group-games" className={heading}>
            {t('setup.group.games')}
          </h3>
          <p className="text-xs text-gray-500">{t('setup.group.gamesSub')}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {GAME_TILES.map((g) => (
            <OptionCard
              key={g}
              layout="tile"
              emoji={GAME_EMOJI[g]}
              title={t(gameTitleKey(g))}
              sub={t(g === 'memory' ? 'setup.mode.memory.sub' : `setup.game.${g}.sub`)}
              tone={GAME_TONE[g]}
              selected={chosen === g}
              onClick={() => onPick(g)}
              testId={`game-${g}`}
            />
          ))}
        </div>
      </section>

      {chosen === 'memory' ? (
        <MemoryVariantPicker value={choices.memoryVariant} onChange={onVariant} duel={context === 'duel'} />
      ) : (
        <HowToPlay key={chosen} topic={chosen} duel={context === 'duel'} />
      )}
    </div>
  );
}
