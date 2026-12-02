import { useTranslation } from 'react-i18next';
import OptionCard from './OptionCard';
import { MODE_EMOJI, MODE_TONE } from './modes';
import type { SetupChoices, SetupMode } from './setupModel';

interface PaceChooserProps {
  choices: Pick<SetupChoices, 'mode'>;
  /** Switching also moves the time to that mode's default */
  onPace: (mode: Extract<SetupMode, 'race' | 'sprint'>) => void;
  className?: string;
}

/** "Cum jucăm?": Cursă / Sprint, for the games of online rooms (and the teacher's sessions) that can be played both ways */
export default function PaceChooser({ choices, onPace, className = '' }: PaceChooserProps) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('setup.options.pace')} className={`space-y-2 ${className}`}>
      <span className="text-sm font-semibold">{t('setup.options.pace')}</span>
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
  );
}
