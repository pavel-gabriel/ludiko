import type { SetupGame, SetupMode } from './setupModel';

export const MODE_EMOJI: Record<SetupMode, string> = { race: '🏎️', sprint: '⏱️', memory: '🃏' };
export const MODE_TONE: Record<SetupMode, 'pink' | 'blue' | 'green'> = { race: 'pink', sprint: 'blue', memory: 'green' };

type Tone = 'pink' | 'blue' | 'green' | 'yellow' | 'purple' | 'orange';

/** Emoji and colour of every tile on "Ce jucăm?" (the classic games get their own: 🏎️ stays Cursă) */
export const GAME_EMOJI: Record<SetupGame, string> = {
  race: '🏎️',
  sprint: '⏱️',
  memory: '🃏',
  mathRace: '🧮',
  equations: '❓',
  countingGame: '🍎',
  numberSequence: '🔢',
  shapeMatch: '🔷',
};
export const GAME_TONE: Record<SetupGame, Tone> = {
  race: 'pink',
  sprint: 'blue',
  memory: 'green',
  mathRace: 'yellow',
  equations: 'purple',
  countingGame: 'orange',
  numberSequence: 'blue',
  shapeMatch: 'pink',
};

/** i18n key of a game's name ("Cursă", "Memorie", "Calcule"…) */
export const gameTitleKey = (game: SetupGame): string =>
  game === 'race' || game === 'sprint' || game === 'memory' ? `setup.mode.${game}.title` : `setup.game.${game}.title`;
