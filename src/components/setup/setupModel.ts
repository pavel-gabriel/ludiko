/**
 * Game setup wizard: pure model (no React, no Firebase).
 *
 * One flow serves three screens: single player (`single`), a new online room (`room`) and the
 * two-players-one-phone duel (`duel`). The wizard collects a `SetupChoices`, and `toRoomSettings` turns it
 * into the room settings the pages hand to `buildRoom` (same shape the old long forms produced).
 */
import { getSkill } from '@/engine/content/registry';
import type { Grade } from '@/engine/types';
import { ADJECTIVES, ANIMALS, type AnimalIdentity } from '@/utils/animalNames';
import { DEFAULT_GAME_SETTINGS } from '@/utils/constants';
import type { Difficulty, GameMode, GameSettings, GameType, MemoryVariant, Operation, OperationCount, ShapeMode } from '@/utils/types';
import {
  DEFAULT_THEME,
  MISSING_PICTURES,
  isMemorySetId,
  isMemoryVariant,
  isPartnerSet,
  memoryTimeFor,
  variantUsesTimer,
} from '@/memory/catalog';
import { skillUsable, type ItemGameKind } from '@/services/itemGame';
import { DUEL_MAX_MEMORY_PAIRS } from '@/services/duelSupport';
import { effectiveGameType, skillSettings, PLAY_PRESETS, type PlayPreset } from '@/components/play/presets';

export type SetupContext = 'single' | 'room' | 'duel';
/** How the game is played: Cursă / Sprint (questions from school subjects) or Memorie; the games below also pick race or sprint (rooms only) */
export type SetupMode = 'race' | 'sprint' | 'memory';
export type SetupStep = 'mode' | 'practice' | 'who' | 'ready';

export const STEPS: readonly SetupStep[] = ['mode', 'practice', 'who', 'ready'];

/** The v1 games, now tiles of their own on "Ce jucăm?" (Calcule, Ecuații, Numărăm, Șirul numerelor, Forme) */
export const CLASSIC_TYPES: readonly GameType[] = ['mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch'];

/**
 * Everything step 1 can pick, all tiles of one games zone: `race` = "Exerciții din materii" (step 2 picks the subject
 * and lesson; rooms also pick Cursă or Sprint there), Memorie, or one of the classic games
 */
export type SetupGame = 'race' | 'memory' | 'mathRace' | 'equations' | 'countingGame' | 'numberSequence' | 'shapeMatch' | 'little';

/**
 * The tiles of "Ce jucăm?", in order: the subject exercises first, then the games, then "Cei mici" (3–6 ani: tapping it
 * opens the little-kids area /mici instead of step 2; single player only, see `tilesFor`)
 */
export const GAME_TILES: readonly SetupGame[] = ['race', 'memory', ...(CLASSIC_TYPES as readonly SetupGame[]), 'little'];

/** Filters above the tiles ("Toate" shows every tile) */
export type GameFilter = 'all' | 'math' | 'subjects' | 'memory' | 'little';
export const GAME_FILTERS: readonly GameFilter[] = ['all', 'math', 'subjects', 'memory', 'little'];

/** The little-kids games are solo only (no rooms, duel or teacher sessions in this wave) */
export const littleAllowed = (context: SetupContext = 'single'): boolean => context === 'single';

/** The filter chips a screen shows ("Cei mici" only where its tile can be played) */
export const filtersFor = (context: SetupContext = 'single'): GameFilter[] =>
  GAME_FILTERS.filter((f) => f !== 'little' || littleAllowed(context));

/** Which filters a tile belongs to (besides "Toate"): maths covers the subject exercises too, Forme is also attention */
export const GAME_TAGS: Record<SetupGame, readonly Exclude<GameFilter, 'all'>[]> = {
  race: ['math', 'subjects'],
  memory: ['memory'],
  mathRace: ['math'],
  equations: ['math'],
  countingGame: ['math'],
  numberSequence: ['math'],
  shapeMatch: ['math', 'memory'],
  little: ['little'],
};

/** The tiles a filter shows on a screen, in tile order ("Cei mici" only in single player) */
export const tilesFor = (filter: GameFilter, context: SetupContext = 'single'): SetupGame[] =>
  GAME_TILES.filter((g) => (filter === 'all' || GAME_TAGS[g].includes(filter)) && (g !== 'little' || littleAllowed(context)));

/** Cursă / Sprint: the sprint is only for online rooms (single player and the duel race to the finish) */
export function modesFor(context: SetupContext): SetupMode[] {
  return context === 'room' ? ['race', 'sprint'] : ['race'];
}

/** What step 2 asks for the chosen classic game (it has no step 2 when all three are false) */
export interface ClassicOptions {
  /** Cursă / Sprint (online rooms only) */
  pace: boolean;
  /** + − × ÷ and how many operations (Calcule, Ecuații) */
  operations: boolean;
  /** Find the shape / find the word (Forme) */
  shapeMode: boolean;
}

export const isClassicGame = (c: Pick<SetupChoices, 'mode' | 'classic'>) => c.mode !== 'memory' && c.classic;

export function classicOptions(context: SetupContext, c: Pick<SetupChoices, 'mode' | 'classic' | 'classicType' | 'skillIds'>): ClassicOptions {
  if (!isClassicGame(c) || c.skillIds.length > 0) return { pace: false, operations: false, shapeMode: false };
  return {
    pace: context === 'room',
    operations: c.classicType === 'mathRace' || c.classicType === 'equations',
    shapeMode: c.classicType === 'shapeMatch',
  };
}

/** True when the chosen classic game has settings to ask for on step 2 ("Setări joc") */
export function hasOptionsStep(context: SetupContext, c: Pick<SetupChoices, 'mode' | 'classic' | 'classicType' | 'skillIds'>): boolean {
  const o = classicOptions(context, c);
  return o.pace || o.operations || o.shapeMode;
}

/**
 * The steps of a game: "Ce jucăm?" -> step 2 -> "Cine ești?" -> "Gata?". Step 2 is "Ce exersăm?" (subject exercises),
 * "Ce imagini?" (memory) or "Setări joc" (a classic game); a classic game without settings skips it.
 */
export function stepsFor(context: SetupContext, c: Pick<SetupChoices, 'mode' | 'classic' | 'classicType' | 'skillIds'>): readonly SetupStep[] {
  return isClassicGame(c) && !hasOptionsStep(context, c) ? STEPS.filter((s) => s !== 'practice') : STEPS;
}

export interface SetupChoices {
  /** False after a filter hid the chosen game: nothing is chosen on "Ce jucăm?" until a tile is tapped */
  gamePicked: boolean;
  mode: SetupMode;
  /** v2 skills (up to MAX_SKILLS); empty with `classic` off means "nothing chosen yet" */
  skillIds: string[];
  /** One of the classic games (Calcule, Ecuații, Numărăm, Șirul numerelor, Forme): the v1 generators instead of skills */
  classic: boolean;
  classicType: GameType;
  operations: Operation[];
  /** Calcule / Ecuații: operations per expression, 1 (as always), 2 or 3 */
  operationCount: OperationCount;
  shapeMode: ShapeMode;
  /** Memory only: the picture set (a theme or a partner set, see src/memory/catalog.ts) */
  memoryTheme: string;
  /** Memory only: Clasic / Contra cronometru / Mutări / Ce lipsește? */
  memoryVariant: MemoryVariant;
  /** Memory only: show the picture names under the pictures */
  memoryNames: boolean;
  difficulty: Difficulty;
  rounds: number;
  timePerRound: number;
  identity: AnimalIdentity;
  /** Duel only */
  identity2: AnimalIdentity;
}

/** What the page needs to build the room */
export interface SetupResult {
  settings: GameSettings;
  identity: AnimalIdentity;
  identity2: AnimalIdentity;
}

/** The item game a mode (and screen) plays: the duel has its own kind, since only what fits a half screen is played */
export const itemKindOf = (mode: SetupMode, context?: SetupContext): ItemGameKind =>
  context === 'duel' ? 'duel' : mode === 'sprint' ? 'sprint' : 'race';

/** The game type that goes into the room: skills only pick race vs memory, the classic game picks its own */
export function gameTypeOf(c: Pick<SetupChoices, 'mode' | 'skillIds' | 'classic' | 'classicType'>): GameType {
  if (c.mode === 'memory') return 'memoryGame';
  if (c.skillIds.length > 0) return effectiveGameType(c.skillIds, 'mathRace');
  return c.classicType;
}

export const isMemory = (c: Pick<SetupChoices, 'mode'>) => c.mode === 'memory';

/** The tile that is chosen on step 1 (null while nothing is chosen); Cursă and Sprint are both the subject exercises */
export function chosenGame(c: Pick<SetupChoices, 'gamePicked' | 'mode' | 'classic' | 'classicType'>): Exclude<SetupGame, 'little'> | null {
  if (!c.gamePicked) return null;
  if (c.mode === 'memory') return 'memory';
  return c.classic ? (c.classicType as Exclude<SetupGame, 'little'>) : 'race';
}

/** Cursă / Sprint is asked on "Ce exersăm?" for the subject exercises of online rooms (and teacher sessions) */
export const hasPracticePace = (context: SetupContext, c: Pick<SetupChoices, 'mode' | 'classic'>) =>
  context === 'room' && c.mode !== 'memory' && !c.classic;

/** Step 1 is done once a tile is chosen */
export const gameIssue = (c: Pick<SetupChoices, 'gamePicked'>): 'none' | null => (c.gamePicked ? null : 'none');

/** The choices after a filter changed: a chosen game the filter hides is no longer chosen */
export function withFilter(c: SetupChoices, filter: GameFilter): SetupChoices {
  const g = chosenGame(c);
  return g !== null && !tilesFor(filter).includes(g) ? { ...c, gamePicked: false } : c;
}
/** The +, −, ×, ÷ setting applies to the classic math games */
export const showsOperations = (c: Pick<SetupChoices, 'mode' | 'skillIds' | 'classic' | 'classicType'>) =>
  c.mode !== 'memory' && c.skillIds.length === 0 && c.classic && (c.classicType === 'mathRace' || c.classicType === 'equations');
export const showsShapeMode = (c: Pick<SetupChoices, 'mode' | 'skillIds' | 'classic' | 'classicType'>) =>
  c.mode !== 'memory' && c.skillIds.length === 0 && c.classic && c.classicType === 'shapeMatch';

/** Skills chosen that cannot be played in the chosen mode (e.g. text comprehension in a race) */
export function unplayableSkills(c: Pick<SetupChoices, 'mode' | 'skillIds'>, context?: SetupContext): string[] {
  if (c.mode === 'memory') return [];
  const kind = itemKindOf(c.mode, context);
  return c.skillIds.filter((id) => !skillUsable(id, kind));
}

/** Step 2 is done once skills or the classic game are chosen (and the choice works in this mode) */
export function practiceIssue(c: SetupChoices, context?: SetupContext): 'none' | 'unplayable' | 'operations' | null {
  if (isMemory(c)) return null;
  if (c.skillIds.length === 0 && !c.classic) return 'none';
  if (unplayableSkills(c, context).length > 0) return 'unplayable';
  if (showsOperations(c) && c.operations.length === 0) return 'operations';
  return null;
}

/** Step 3 in a duel: the two animals must differ (they are also the avatars) */
export function whoIssue(context: SetupContext, c: Pick<SetupChoices, 'identity' | 'identity2'>): 'sameAvatar' | null {
  if (context === 'duel' && ANIMALS[c.identity.animal]?.emoji === ANIMALS[c.identity2.animal]?.emoji) return 'sameAvatar';
  return null;
}

/** First step that blocks starting, or null: the Start button is only enabled when this is null */
export function firstBlockedStep(context: SetupContext, c: SetupChoices): SetupStep | null {
  if (gameIssue(c)) return 'mode';
  if (practiceIssue(c, context)) return 'practice';
  if (whoIssue(context, c)) return 'who';
  return null;
}

/* ------------------------------------------------------------------ */
/*  Limits (same as the old forms)                                    */
/* ------------------------------------------------------------------ */

export function roundsLimits(context: SetupContext, mode: SetupMode, variant: MemoryVariant = 'classic') {
  if (mode === 'memory' && variant === 'missing') return { min: MISSING_PICTURES.min, max: MISSING_PICTURES.max };
  /* a duel half fits 20 pairs with 44 px cards (src/services/duelSupport.ts) */
  return mode === 'memory' ? { min: context === 'room' ? 2 : 3, max: context === 'duel' ? DUEL_MAX_MEMORY_PAIRS : 50 } : { min: 5, max: 30 };
}
export function timeLimits(mode: SetupMode) {
  return { min: 5, max: mode === 'memory' || mode === 'sprint' ? 300 : 60 };
}
/** Sensible time default per mode (seconds per round / total for sprint and memory) */
export const TIME_DEFAULT: Record<SetupMode, number> = { race: DEFAULT_GAME_SETTINGS.timePerRound, sprint: 60, memory: 90 };
const clamp = (v: number, { min, max }: { min: number; max: number }) => (!v || v < min ? min : v > max ? max : v);

/** The choices after switching to `mode`: a time still at the old mode's default follows, rounds stay in range, memory drops skills */
export function withMode(context: SetupContext, c: SetupChoices, mode: SetupMode): SetupChoices {
  const limits = roundsLimits(context, mode, c.memoryVariant);
  return {
    ...c,
    mode,
    /* memory is pictures only: no skills, no classic toggle */
    ...(mode === 'memory' && { skillIds: [], classic: false }),
    timePerRound: c.timePerRound === TIME_DEFAULT[c.mode] ? TIME_DEFAULT[mode] : c.timePerRound,
    rounds: Math.min(Math.max(c.rounds, limits.min), limits.max),
  };
}

/**
 * The choices after tapping a tile on "Ce jucăm?". The subject exercises go on to "Ce exersăm?" (rooms pick Cursă or
 * Sprint there); a classic game starts as a race (rooms can switch to the sprint on its settings step) and drops
 * skills; Memorie is pictures only.
 */
export function withGame(context: SetupContext, c: SetupChoices, game: SetupGame): SetupChoices {
  /* "Cei mici" is not set up here: the page opens /mici (nothing is chosen) */
  if (game === 'little') return c;
  if (game === 'race') return { ...withMode(context, c, 'race'), gamePicked: true, classic: false };
  if (game === 'memory') return { ...withMode(context, c, 'memory'), gamePicked: true };
  return { ...withMode(context, c, 'race'), gamePicked: true, classic: true, classicType: game, skillIds: [] };
}

/**
 * The choices after picking a memory variant: "Ce lipsește?" plays with themes only (partner sets are for the
 * card board) and counts pictures per round (3-9, default 5) where the others count pairs.
 */
export function withVariant(context: SetupContext, c: SetupChoices, variant: MemoryVariant): SetupChoices {
  const to = roundsLimits(context, 'memory', variant);
  const switching = (c.memoryVariant === 'missing') !== (variant === 'missing');
  const rounds = switching && c.rounds > to.max ? MISSING_PICTURES.default : Math.min(Math.max(c.rounds, to.min), to.max);
  return {
    ...c,
    memoryVariant: variant,
    memoryTheme: variant === 'missing' && isPartnerSet(c.memoryTheme) ? DEFAULT_THEME : c.memoryTheme,
    rounds,
  };
}

/** True when the chosen skills are not exactly one of the quick presets (the skill picker then opens by itself) */
export function isCustomSelection(c: Pick<SetupChoices, 'mode' | 'skillIds'>, context?: SetupContext): boolean {
  if (c.skillIds.length === 0) return false;
  const kind = itemKindOf(c.mode, context);
  return !PLAY_PRESETS.some((p) => {
    const ids = p.skillIds.filter((id) => skillUsable(id, kind));
    return ids.length === c.skillIds.length && ids.every((id) => c.skillIds.includes(id));
  });
}

/** The room settings a finished setup stands for (numbers clamped, nothing `undefined`) */
export function toRoomSettings(context: SetupContext, c: SetupChoices): GameSettings {
  const mathy = showsOperations(c);
  const rounds = clamp(c.rounds, roundsLimits(context, c.mode, c.memoryVariant));
  /* Memory: "Contra cronometru" derives its time from the pairs; "Mutări" and "Ce lipsește?" have no clock
     (the longest time the rules allow stays as a safety net for rooms); "Clasic" keeps the chosen total time */
  const memoryTime =
    c.memoryVariant === 'timer' ? memoryTimeFor(rounds) : variantUsesTimer(c.memoryVariant) ? clamp(c.timePerRound, timeLimits(c.mode)) : timeLimits('memory').max;
  return {
    gameType: gameTypeOf(c),
    /* two on one phone: items are limited to what has a half-screen layout */
    ...(context === 'duel' && { duel: true }),
    gameMode: c.mode === 'sprint' ? 'timedSprint' : ('raceToFinish' as GameMode),
    difficulty: c.difficulty,
    operations: mathy ? c.operations : ['+'],
    /* only 2 and 3 are stored: absent means 1, the game as it always was */
    ...(mathy && (c.operationCount === 2 || c.operationCount === 3) && { operationCount: c.operationCount }),
    rounds,
    timePerRound: isMemory(c) ? memoryTime : clamp(c.timePerRound, timeLimits(c.mode)),
    ...(showsShapeMode(c) && { shapeMode: c.shapeMode }),
    /* memory = pictures: never skills; the picture set, the variant and the names toggle instead */
    ...(isMemory(c)
      ? {
          memoryTheme: isMemorySetId(c.memoryTheme) ? c.memoryTheme : DEFAULT_THEME,
          memoryVariant: isMemoryVariant(c.memoryVariant) ? c.memoryVariant : 'classic',
          memoryNames: c.memoryNames === true,
        }
      : skillSettings(c.skillIds)),
  };
}

/* ------------------------------------------------------------------ */
/*  Presets filtered by grade                                         */
/* ------------------------------------------------------------------ */

/** Lowest and highest grade of a preset's skills (null when none of them is in the registry) */
export function presetGrades(p: PlayPreset): { min: Grade; max: Grade } | null {
  const grades = p.skillIds.map((id) => getSkill(id)?.grade).filter((g): g is Grade => g !== undefined);
  if (grades.length === 0) return null;
  return { min: Math.min(...grades) as Grade, max: Math.max(...grades) as Grade };
}

/**
 * Presets for a child of `grade`: those with skills within one grade of it (grade ± 1), the ones covering the grade first. Without a grade
 * (no profile) every preset is returned. If the filter leaves nothing (e.g. a high grade) every preset is
 * returned too, so there is always something to tap.
 */
export function presetsForGrade(grade: Grade | null | undefined, all: readonly PlayPreset[] = PLAY_PRESETS): PlayPreset[] {
  if (grade === null || grade === undefined) return [...all];
  /* how far the preset's grades are from the child's grade (0 = it covers the grade) */
  const gap = (p: PlayPreset) => {
    const g = presetGrades(p);
    return g === null ? Infinity : grade < g.min ? g.min - grade : grade > g.max ? grade - g.max : 0;
  };
  const fit = all.filter((p) => gap(p) <= 1).sort((a, b) => gap(a) - gap(b));
  return fit.length > 0 ? fit : [...all];
}

/** Without a profile: a short, varied first list (maths and Romanian); "Arată toate" opens the rest */
export const STARTER_PRESET_IDS = ['addTo20', 'subTo20', 'mulTable', 'clock', 'syllables', 'wordPictures'];
export function starterPresets(all: readonly PlayPreset[] = PLAY_PRESETS): PlayPreset[] {
  return STARTER_PRESET_IDS.map((id) => all.find((p) => p.id === id)).filter((p): p is PlayPreset => !!p);
}

/* ------------------------------------------------------------------ */
/*  Remembered choices (localStorage, never required)                 */
/* ------------------------------------------------------------------ */

const KEY = (context: SetupContext) => `ludiko.setup.v1.${context}`;

type Remembered = Omit<SetupChoices, 'identity' | 'identity2'> & { identity?: AnimalIdentity; identity2?: AnimalIdentity };

/** Removes choices remembered by older versions (the wizard now starts fresh on every visit) */
export function clearRememberedChoices(context: SetupContext): void {
  try {
    localStorage.removeItem(KEY(context));
  } catch {
    /* blocked storage: nothing to clear */
  }
}

export function saveChoices(context: SetupContext, c: SetupChoices): void {
  try {
    localStorage.setItem(KEY(context), JSON.stringify(c));
  } catch {
    /* private mode / blocked storage: the wizard works without it */
  }
}

const isIdentity = (v: unknown): v is AnimalIdentity => {
  const o = v as AnimalIdentity | null;
  return !!o && Number.isInteger(o.animal) && Number.isInteger(o.adjective)
    && o.animal >= 0 && o.animal < ANIMALS.length && o.adjective >= 0 && o.adjective < ADJECTIVES.length;
};

/** Last choices for this screen, checked field by field (anything odd falls back to `defaults`) */
export function loadChoices(context: SetupContext, defaults: SetupChoices): SetupChoices {
  let raw: Partial<Remembered> | null = null;
  try {
    const text = localStorage.getItem(KEY(context));
    raw = text ? (JSON.parse(text) as Partial<Remembered>) : null;
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== 'object') return defaults;

  const next: SetupChoices = { ...defaults };
  if (raw.mode === 'memory' || (raw.mode && modesFor(context).includes(raw.mode))) next.mode = raw.mode;
  if (Array.isArray(raw.skillIds)) {
    next.skillIds = raw.skillIds.filter((id): id is string => typeof id === 'string' && !!getSkill(id)).slice(0, 5);
  }
  if (next.mode === 'memory') next.skillIds = [];
  if (typeof raw.classic === 'boolean') next.classic = raw.classic && next.skillIds.length === 0;
  if (raw.classicType && CLASSIC_TYPES.includes(raw.classicType)) next.classicType = raw.classicType;
  if (raw.operationCount === 1 || raw.operationCount === 2 || raw.operationCount === 3) next.operationCount = raw.operationCount;
  if (Array.isArray(raw.operations)) {
    const ops = raw.operations.filter((o): o is Operation => ['+', '-', '×', '÷'].includes(o as string));
    if (ops.length > 0) next.operations = ops;
  }
  if (raw.shapeMode === 'image' || raw.shapeMode === 'word') next.shapeMode = raw.shapeMode;
  if (isMemorySetId(raw.memoryTheme)) next.memoryTheme = raw.memoryTheme;
  if (isMemoryVariant(raw.memoryVariant)) next.memoryVariant = raw.memoryVariant;
  if (typeof raw.memoryNames === 'boolean') next.memoryNames = raw.memoryNames;
  if (raw.difficulty === 'easy' || raw.difficulty === 'medium' || raw.difficulty === 'hard') next.difficulty = raw.difficulty;
  if (Number.isFinite(raw.rounds)) next.rounds = clamp(raw.rounds as number, roundsLimits(context, next.mode, next.memoryVariant));
  if (Number.isFinite(raw.timePerRound)) next.timePerRound = clamp(raw.timePerRound as number, timeLimits(next.mode));
  if (isIdentity(raw.identity)) next.identity = raw.identity;
  if (context === 'duel' && isIdentity(raw.identity2) && ANIMALS[raw.identity2.animal].emoji !== ANIMALS[next.identity.animal].emoji) {
    next.identity2 = raw.identity2;
  }
  return next;
}

export function defaultChoices(identity: AnimalIdentity, identity2: AnimalIdentity): SetupChoices {
  return {
    gamePicked: true,
    mode: 'race',
    skillIds: [],
    classic: false,
    classicType: DEFAULT_GAME_SETTINGS.gameType,
    operations: [...DEFAULT_GAME_SETTINGS.operations],
    operationCount: 1,
    shapeMode: 'image',
    memoryTheme: DEFAULT_THEME,
    memoryVariant: 'classic',
    memoryNames: false,
    difficulty: DEFAULT_GAME_SETTINGS.difficulty,
    rounds: DEFAULT_GAME_SETTINGS.rounds,
    timePerRound: DEFAULT_GAME_SETTINGS.timePerRound,
    identity,
    identity2,
  };
}
