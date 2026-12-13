import type { GameFilter, SetupGame, SetupMode } from './setupModel';

export const MODE_EMOJI: Record<SetupMode, string> = { race: '🏎️', sprint: '⏱️', memory: '🃏' };
export const MODE_TONE: Record<SetupMode, 'pink' | 'blue' | 'green'> = { race: 'pink', sprint: 'blue', memory: 'green' };

type Tone = 'pink' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

/** Emoji and colour of every tile on "Ce jucăm?" (🏎️ = the subject exercises; the classic games get their own) */
export const GAME_EMOJI: Record<SetupGame, string> = {
  race: '🏎️',
  memory: '🃏',
  mathRace: '🧮',
  equations: '❓',
  countingGame: '🍎',
  numberSequence: '🔢',
  shapeMatch: '🔷',
  little: '🧸',
};
export const GAME_TONE: Record<SetupGame, Tone> = {
  race: 'pink',
  memory: 'green',
  mathRace: 'yellow',
  equations: 'purple',
  countingGame: 'orange',
  numberSequence: 'blue',
  shapeMatch: 'pink',
  little: 'yellow',
};

/** i18n key of a game's name ("Exerciții din materii", "Memorie", "Calcule"…) */
export const gameTitleKey = (game: SetupGame): string => (game === 'memory' ? 'setup.mode.memory.title' : `setup.game.${game}.title`);

/** i18n key of a game's one-line hint */
export const gameSubKey = (game: SetupGame): string => (game === 'memory' ? 'setup.mode.memory.sub' : `setup.game.${game}.sub`);

/** Icon of each filter chip */
export const FILTER_EMOJI: Record<GameFilter, string> = { all: '🎮', math: '🧮', subjects: '📚', memory: '🧠', little: '🧸' };
