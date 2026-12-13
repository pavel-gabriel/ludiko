import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/ui/Button';
import CloseButton from '@/components/ui/CloseButton';
import AnimalNamePicker from '@/components/ui/AnimalNamePicker';
import { useProfileStore } from '@/store/profileStore';
import { identityAvatar, randomIdentity } from '@/utils/animalNames';
import StepDots from './StepDots';
import GamePicker from './GamePicker';
import PracticeStep from './PracticeStep';
import ClassicOptionsStep from './ClassicOptionsStep';
import MemoryImagesStep from './MemoryImagesStep';
import ReadyStep from './ReadyStep';
import {
  defaultChoices,
  firstBlockedStep,
  gameIssue,
  isClassicGame,
  isCustomSelection,
  practiceIssue,
  clearRememberedChoices,
  stepsFor,
  toRoomSettings,
  whoIssue,
  withFilter,
  withGame,
  withMode,
  withVariant,
  type GameFilter,
  type SetupChoices,
  type SetupContext,
  type SetupResult,
  type SetupStep,
} from './setupModel';

interface SetupWizardProps {
  context: SetupContext;
  /** Label of the final button, e.g. "Joacă" or "Creează" */
  startLabel: string;
  /** Called once with the finished choices; the wizard shows a busy state until it settles */
  onStart: (result: SetupResult) => Promise<void> | void;
}

/**
 * Game setup as a short wizard, one decision per screen:
 * "Ce jucăm?" (one games zone with filters) -> step 2 ("Ce exersăm?" with Cursă / Sprint in rooms, "Ce imagini?" for
 * memory or "Setări joc" for Calcule, Ecuații, Forme and rooms; a game without settings skips it) -> "Cine ești?" -> "Gata?".
 * Used by single player, new rooms and the duel. Starts fresh on every visit (nothing is remembered between visits).
 */
export default function SetupWizard({ context, startLabel, onStart }: SetupWizardProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const activeProfile = useProfileStore((s) => s.activeProfile);
  const profilesLoaded = useProfileStore((s) => s.loaded);
  const loadProfiles = useProfileStore((s) => s.load);
  useEffect(() => {
    /* a reload on /singleplayer etc. starts without the profile list */
    if (!profilesLoaded) void loadProfiles().catch(() => {});
  }, [profilesLoaded, loadProfiles]);
  const grade = activeProfile?.grade ?? null;

  const [choices, setChoices] = useState<SetupChoices>(() => {
    const first = randomIdentity();
    /* every visit (also after Back or a reload) starts from a clean wizard: nothing is remembered */
    return defaultChoices(first, randomIdentity([identityAvatar(first)]));
  });
  const [stepIndex, setStepIndex] = useState(0);
  /* the games filter lives for this visit only (like every other choice here) */
  const [filter, setFilterState] = useState<GameFilter>('all');
  const [showAllPresets, setShowAllPresets] = useState(false);
  /* custom skills (not a preset) reopen the picker */
  const [picking, setPicking] = useState(() => isCustomSelection(choices, context));
  const [advanced, setAdvanced] = useState(false);
  const [loading, setLoading] = useState(false);
  const [startFailed, setStartFailed] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  /* memory (pictures): the second step is "Ce imagini?", a classic game's is "Setări joc" (or none); else "Ce exersăm?" */
  const steps = stepsFor(context, choices)
  const memory = choices.mode === 'memory'
  const classic = isClassicGame(choices)
  const step: SetupStep = steps[Math.min(stepIndex, steps.length - 1)];
  const update = (patch: Partial<SetupChoices>) => setChoices((c) => ({ ...c, ...patch }));

  /* drop what older versions remembered between visits */
  useEffect(() => clearRememberedChoices(context), [context]);
  useEffect(() => {
    if (stepIndex > 0) headingRef.current?.focus();
  }, [stepIndex]);

  const setGame = (game: Parameters<typeof withGame>[2]) => {
    /* "Cei mici" (3–6 ani) has its own area: big pictures and voice instead of the wizard's next steps */
    if (game === 'little') {
      navigate('/mici');
      return;
    }
    setChoices((c) => withGame(context, c, game));
  };
  const setFilter = (f: GameFilter) => {
    setFilterState(f);
    /* a filter that hides the chosen game un-chooses it */
    setChoices((c) => withFilter(c, f));
  };
  const setPace = (mode: 'race' | 'sprint') => setChoices((c) => withMode(context, c, mode));
  const setVariant = (variant: SetupChoices['memoryVariant']) => setChoices((c) => withVariant(context, c, variant));

  /* Why "Înainte" is off on this step */
  const blocked =
    step === 'mode' ? gameIssue(choices) !== null : step === 'practice' ? practiceIssue(choices, context) !== null : step === 'who' ? whoIssue(context, choices) !== null : false;
  const canStart = firstBlockedStep(context, choices) === null && !loading;
  const last = stepIndex === steps.length - 1;

  /* Arriving at "Ce exersăm?" from any other step (Înainte, Înapoi or "Schimbă") starts it over: no skills,
     no tile, picker closed — nothing hidden stays chosen. (A classic game's "Setări joc" shows all its choices at
     once, so it keeps them.) */
  const enter = (target: number) => {
    if (target !== stepIndex && steps[target] === 'practice' && !memory && !classic) {
      update({ skillIds: [] });
      setPicking(false);
      setShowAllPresets(false);
    }
    setStepIndex(target);
  };
  const go = (s: SetupStep) => {
    const target = steps.indexOf(s);
    if (target >= 0) enter(target);
  };
  const next = () => {
    if (!blocked && !last) enter(stepIndex + 1);
  };
  const back = () => enter(Math.max(0, stepIndex - 1));

  const start = async () => {
    const stop = firstBlockedStep(context, choices);
    if (loading) return;
    if (stop) {
      go(stop);
      return;
    }
    setLoading(true);
    setStartFailed(false);
    try {
      await onStart({ settings: toRoomSettings(context, choices), identity: choices.identity, identity2: choices.identity2 });
    } catch (err) {
      /* rooms live in Firebase: without a connection (or without the online setup) the game cannot start, say so */
      console.error('start failed', err);
      setStartFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const avatar1 = identityAvatar(choices.identity);
  const avatar2 = identityAvatar(choices.identity2);

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-md flex-col px-4 pt-4" role="main">
      <CloseButton />

      <header className="pr-10">
        <p className="text-xs font-bold uppercase tracking-wide text-purple-600">{t(`setup.contexts.${context}`)}</p>
        <div className="mt-1.5">
          <StepDots index={stepIndex} total={steps.length} />
        </div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="mt-4 text-3xl font-extrabold leading-tight text-ludiko-text focus:outline-none"
        >
          {t(
            step === 'who' && context === 'duel'
              ? 'setup.step.whoDuel'
              : step === 'practice' && memory
                ? 'memory.step.images'
                : step === 'practice' && classic
                  ? 'setup.step.options'
                  : `setup.step.${step}`,
          )}
        </h2>
      </header>

      <div className="mt-4 flex-1 pb-6">
        {step === 'mode' && (
          <GamePicker context={context} choices={choices} filter={filter} onFilter={setFilter} onPick={setGame} onVariant={setVariant} />
        )}

        {step === 'practice' && memory && <MemoryImagesStep choices={choices} onChange={update} />}

        {step === 'practice' && classic && (
          <ClassicOptionsStep context={context} choices={choices} onChange={update} onPace={setPace} />
        )}

        {step === 'practice' && !memory && !classic && (
          <PracticeStep
            context={context}
            choices={choices}
            onChange={update}
            grade={grade}
            showAll={showAllPresets}
            onShowAll={setShowAllPresets}
            picking={picking}
            onPicking={setPicking}
            onPace={context === 'room' ? setPace : undefined}
          />
        )}

        {step === 'who' && (
          <div className="space-y-4">
            {context === 'duel' ? (
              <>
                <div className="rounded-2xl bg-white p-3 shadow" role="group" aria-label={t('interactive.player1')}>
                  <h3 className="mb-2 text-sm font-bold text-purple-600">{t('interactive.player1')}</h3>
                  <AnimalNamePicker
                    value={choices.identity}
                    onChange={(identity) => update({ identity })}
                    exclude={[avatar2]}
                    accent="blue"
                    label={t('rooms.yourName')}
                    className=""
                  />
                </div>
                <div className="rounded-2xl bg-white p-3 shadow" role="group" aria-label={t('interactive.player2')}>
                  <h3 className="mb-2 text-sm font-bold text-pink-600">{t('interactive.player2')}</h3>
                  <AnimalNamePicker
                    value={choices.identity2}
                    onChange={(identity2) => update({ identity2 })}
                    exclude={[avatar1]}
                    accent="pink"
                    label={t('rooms.yourName')}
                    className=""
                  />
                </div>
                {whoIssue(context, choices) && (
                  <p className="text-center text-sm font-semibold text-red-600" role="alert" aria-live="polite">
                    {t('interactive.differentAvatars')}
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-2xl bg-white p-3 shadow">
                <AnimalNamePicker value={choices.identity} onChange={(identity) => update({ identity })} className="" />
              </div>
            )}
          </div>
        )}

        {step === 'ready' && (
          <ReadyStep
            context={context}
            choices={choices}
            onChange={update}
            onGoTo={go}
            advanced={advanced}
            onAdvanced={setAdvanced}
          />
        )}
      </div>

      {startFailed && (
        <p role="alert" className="mb-2 rounded-2xl bg-ludiko-orange/60 p-3 text-center text-sm font-bold" data-testid="start-failed">
          {t('setup.startFailed')}
        </p>
      )}

      {/* Back / Next (always at the bottom, where thumbs are) */}
      <footer className="sticky bottom-0 -mx-4 flex gap-3 border-t border-black/5 bg-ludiko-bg/95 px-4 py-3 backdrop-blur">
        {stepIndex > 0 && (
          <Button variant="yellow" size="lg" onClick={back} className="shrink-0 !px-5">
            <span aria-hidden="true">←</span> <span>{t('setup.back')}</span>
          </Button>
        )}
        {last ? (
          <Button variant="green" size="lg" onClick={start} disabled={!canStart} className="flex-1" data-testid="setup-start">
            {startLabel}
          </Button>
        ) : (
          <Button variant="green" size="lg" onClick={next} disabled={blocked} className="flex-1" data-testid="setup-next">
            {t('setup.next')} <span aria-hidden="true">→</span>
          </Button>
        )}
      </footer>
    </div>
  );
}
