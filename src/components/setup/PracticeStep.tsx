import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Grade } from '@/engine/types';
import SkillPicker from '@/components/play/SkillPicker';
import { PLAY_PRESETS, PRESET_SKILL_IDS } from '@/components/play/presets';
import { packsForSkills } from '@/engine/content/packs';
import { usePacks } from '@/ui/content/ContentGate';
import { skillUsable } from '@/services/itemGame';
import { resolveSkillNames } from '@/components/play/skillNames';
import OptionCard from './OptionCard';
import PaceChooser from './PaceChooser';
import {
  hasPracticePace,
  itemKindOf,
  practiceIssue,
  presetsForGrade,
  starterPresets,
  unplayableSkills,
  type SetupChoices,
  type SetupContext,
  type SetupMode,
} from './setupModel';

interface PracticeStepProps {
  context: SetupContext;
  choices: SetupChoices;
  onChange: (patch: Partial<SetupChoices>) => void;
  /** Grade of the active profile (presets are filtered to it); null without a profile */
  grade: Grade | null;
  showAll: boolean;
  onShowAll: (all: boolean) => void;
  picking: boolean;
  onPicking: (open: boolean) => void;
  /** Cursă / Sprint (rooms and teacher sessions only; absent = no choice, the game is a race) */
  onPace?: (mode: Extract<SetupMode, 'race' | 'sprint'>) => void;
}

/** Presets shown before "Arată toate" */
const PRESETS_SHOWN = 6;

/**
 * "Ce exersăm?" (Exerciții din materii): in online rooms first "Cum jucăm?" (Cursă / Sprint), then grade-filtered quick
 * presets or "Alege singur" (the skill picker). The classic games are tiles of "Ce jucăm?" with their own settings step.
 */
export default function PracticeStep({ context, choices, onChange, grade, showAll, onShowAll, picking, onPicking, onPace }: PracticeStepProps) {
  const { t, i18n } = useTranslation();
  const kind = itemKindOf(choices.mode, context);
  /* `skillUsable` is exact only once a skill's content pack is loaded (re-renders when they arrive) */
  usePacks(packsForSkills([...PRESET_SKILL_IDS, ...choices.skillIds]));
  const filtered = grade !== null && !showAll;
  /* a short list first (for the child's grade when there is a profile); "Arată toate" opens the rest */
  const base = useMemo(() => (grade !== null ? presetsForGrade(grade) : starterPresets()), [grade]);
  const presets = showAll ? [...PLAY_PRESETS] : base.slice(0, PRESETS_SHOWN);
  const canToggle = base.length > PRESETS_SHOWN || base.length < PLAY_PRESETS.length;
  const issue = practiceIssue(choices, context);
  const unplayable = unplayableSkills(choices, context);

  return (
    <div className="space-y-3">
      {onPace && hasPracticePace(context, choices) && <PaceChooser choices={choices} onPace={onPace} className="pb-1" />}

      {!picking && (grade !== null || canToggle) && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-ludiko-text">
            {filtered ? t('setup.practice.forGrade', { grade: t(`profiles.gradeLabels.${grade}`) }) : showAll ? t('setup.practice.allPresets') : ''}
          </p>
          {canToggle && (
            <button type="button" onClick={() => onShowAll(!showAll)} className="ml-auto min-h-[2.75rem] px-2 text-sm font-bold text-gray-600 underline">
              {showAll ? (grade !== null ? t('setup.practice.onlyMine') : t('setup.practice.fewer')) : t('setup.practice.showAll')}
            </button>
          )}
        </div>
      )}

      {issue === 'none' && (
        <p className="text-sm font-semibold text-gray-600" aria-live="polite">
          {t('setup.practice.chooseOne')}
        </p>
      )}

      {/* Quick presets (hidden while picking skills yourself: then the picker's list is the only choice) */}
      {!picking && (
      <div className="grid grid-cols-2 gap-3" role="group" aria-label={t('play.presets')}>
        {presets.map((p) => {
          const ids = p.skillIds.filter((id) => skillUsable(id, kind));
          const on = ids.length > 0 && ids.length === choices.skillIds.length && ids.every((id) => choices.skillIds.includes(id));
          return (
            <OptionCard
              key={p.id}
              layout="tile"
              emoji={p.emoji}
              title={t(p.labelKey)}
              sub={ids.length === 0 && context === 'duel' ? t('play.notPlayableDuel') : undefined}
              tone="green"
              selected={on}
              disabled={ids.length === 0}
              onClick={() => {
                onPicking(false);
                onChange(on ? { skillIds: [] } : { skillIds: ids });
              }}
            />
          );
        })}
      </div>
      )}

      {/* Pick the skills yourself */}
      <OptionCard
        emoji="🔎"
        title={t('setup.practice.pick')}
        sub={t('setup.practice.pickSub')}
        tone="blue"
        dashed
        selected={picking}
        onClick={() => {
          // switching between tiles and "pick yourself" starts from a clean selection either way
          onPicking(!picking);
          onChange({ skillIds: [] });
        }}
      />
      {picking && (
        <div className="rounded-2xl bg-white p-3 shadow">
          <SkillPicker value={choices.skillIds} onChange={(ids) => onChange({ skillIds: ids })} kind={kind} embedded />
        </div>
      )}

      {/* What blocks "Înainte" */}
      <div aria-live="polite">
        {issue === 'unplayable' && (
          <p role="alert" className="text-sm font-semibold text-red-600">
            {t(context === 'duel' ? 'play.unplayableDuel' : 'play.unplayable', { names: resolveSkillNames(unplayable, i18n.language) })}
          </p>
        )}
      </div>
    </div>
  );
}
