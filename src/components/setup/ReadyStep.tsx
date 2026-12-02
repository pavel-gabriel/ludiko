import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { opSymbol } from '@/utils/constants';
import { PLAY_PRESETS } from '@/components/play/presets';
import { resolveSkillNames } from '@/components/play/skillNames';
import { identityAvatar, identityName } from '@/utils/animalNames';
import {
  chosenGame,
  classicOptions,
  hasPracticePace,
  isClassicGame,
  isMemory,
  whoIssue,
  type SetupChoices,
  type SetupContext,
  type SetupStep,
} from './setupModel';
import { GAME_EMOJI, MODE_EMOJI, gameTitleKey } from './modes';
import { SET_PREVIEW, VARIANT_EMOJI, themeLabelKey, type MemorySetId } from '@/memory/catalog';
import AdvancedSettings from './AdvancedSettings';

interface ReadyStepProps {
  context: SetupContext;
  choices: SetupChoices;
  onChange: (patch: Partial<SetupChoices>) => void;
  onGoTo: (step: SetupStep) => void;
  advanced: boolean;
  onAdvanced: (open: boolean) => void;
}

export function Row({ label, onEdit, children }: { label: string; onEdit: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</span>
        <div className="mt-0.5 text-base font-bold leading-snug text-ludiko-text">{children}</div>
      </div>
      <button type="button" onClick={onEdit} aria-label={`${t('setup.change')}: ${label}`} className="min-h-[2.75rem] shrink-0 px-2 text-sm font-bold text-purple-700 underline">
        {t('setup.change')}
      </button>
    </li>
  );
}

/**
 * The summary rows about the game itself, shared with the teacher's session wizard: the game, then for memory the
 * variant and pictures, for a classic game its settings, otherwise what we practise. Each row jumps back to its step.
 */
export function SummaryRows({
  context,
  choices,
  onGoTo,
}: {
  context: SetupContext;
  choices: SetupChoices;
  onGoTo: (step: Extract<SetupStep, 'mode' | 'practice'>) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const game = chosenGame(choices) ?? 'race';
  const opts = classicOptions(context, choices);
  const hasSettings = opts.pace || opts.operations || opts.shapeMode;

  /* What we practise, in words (Cursă / Sprint) */
  let practice = '';
  if (choices.skillIds.length > 0) {
    const preset = PLAY_PRESETS.find((p) => p.skillIds.length === choices.skillIds.length && p.skillIds.every((id) => choices.skillIds.includes(id)));
    practice = preset ? t(preset.labelKey) : resolveSkillNames(choices.skillIds, lang);
  }

  return (
    <>
      <Row label={t('setup.summary.game')} onEdit={() => onGoTo('mode')}>
        <span aria-hidden="true">{GAME_EMOJI[game]} </span>
        {t(gameTitleKey(game))}
      </Row>
      {isMemory(choices) && (
        <>
          <Row label={t('memory.summary.how')} onEdit={() => onGoTo('mode')}>
            <span aria-hidden="true">{VARIANT_EMOJI[choices.memoryVariant]} </span>
            {t(`memory.variant.${choices.memoryVariant}.title`)}
          </Row>
          <Row label={t('memory.summary.images')} onEdit={() => onGoTo('practice')}>
            <span aria-hidden="true">{SET_PREVIEW[choices.memoryTheme as MemorySetId]?.[0]} </span>
            {t(themeLabelKey(choices.memoryTheme as MemorySetId))}
            {choices.memoryNames && <span className="text-sm font-semibold text-gray-500"> · {t('memory.names.on')}</span>}
          </Row>
        </>
      )}
      {!isMemory(choices) && !isClassicGame(choices) && (
        <Row label={t('setup.summary.practice')} onEdit={() => onGoTo('practice')}>
          <span className="line-clamp-2">{practice}</span>
        </Row>
      )}
      {hasPracticePace(context, choices) && (
        <Row label={t('setup.options.pace')} onEdit={() => onGoTo('practice')}>
          <span aria-hidden="true">{MODE_EMOJI[choices.mode === 'sprint' ? 'sprint' : 'race']} </span>
          {t(`setup.mode.${choices.mode === 'sprint' ? 'sprint' : 'race'}.title`)}
        </Row>
      )}
      {isClassicGame(choices) && hasSettings && (
        <Row label={t('setup.summary.settings')} onEdit={() => onGoTo('practice')}>
          {opts.operations && (
            <span className="block">
              <span aria-label={t('create.operations')}>{choices.operations.map((op) => opSymbol(op)).join(' ')}</span>
              <span className="text-sm font-semibold text-gray-600"> · {t(`setup.options.counts.${choices.operationCount}`)}</span>
            </span>
          )}
          {opts.shapeMode && <span className="block">{t(choices.shapeMode === 'word' ? 'create.shapeModeWord' : 'create.shapeModeImage')}</span>}
          {opts.pace && (
            <span className="block">
              <span aria-hidden="true">{MODE_EMOJI[choices.mode === 'sprint' ? 'sprint' : 'race']} </span>
              {t(`setup.mode.${choices.mode === 'sprint' ? 'sprint' : 'race'}.title`)}
            </span>
          )}
        </Row>
      )}
    </>
  );
}

/** "Gata?": a short summary (each row jumps back to its step) and the collapsed "Setări avansate" */
export default function ReadyStep({ context, choices, onChange, onGoTo, advanced, onAdvanced }: ReadyStepProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const players =
    context === 'duel'
      ? [choices.identity, choices.identity2]
      : [choices.identity];

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-gray-100 rounded-2xl bg-white px-4 shadow" aria-label={t('setup.step.ready')}>
        <SummaryRows context={context} choices={choices} onGoTo={onGoTo} />
        <Row label={t(context === 'duel' ? 'setup.summary.players' : 'setup.summary.player')} onEdit={() => onGoTo('who')}>
          {players.map((id) => (
            <span key={`${id.animal}-${id.adjective}`} className="block truncate">
              <span aria-hidden="true">{identityAvatar(id)} </span>
              {identityName(id, lang)}
            </span>
          ))}
        </Row>
      </ul>

      {whoIssue(context, choices) && (
        <p role="alert" className="text-center text-sm font-semibold text-red-600">
          {t('interactive.differentAvatars')}
        </p>
      )}

      <AdvancedSettings context={context} choices={choices} onChange={onChange} open={advanced} onToggle={onAdvanced} />
    </div>
  );
}
