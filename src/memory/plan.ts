/**
 * Memory games: what a room's memory settings turn into (cards for the board, or the rounds of
 * "Ce lipsește?"). Loaded on demand by services/gameState.ts, so solo classic games never pull it in.
 */
import type { GameSettings, MemoryCard } from '@/utils/types';
import { buildDeck, buildMissingRounds, resolveSet, type MissingRound } from './deck';

export interface MemoryPlan {
  /** Board cards (every variant but "Ce lipsește?") */
  cards: MemoryCard[];
  /** Rounds of "Ce lipsește?" */
  missingRounds?: MissingRound[];
}

export function buildMemoryPlan(settings: GameSettings): MemoryPlan {
  const set = resolveSet(settings.memoryTheme);
  if (settings.memoryVariant === 'missing') {
    return { cards: [], missingRounds: buildMissingRounds(set, settings.rounds) };
  }
  return { cards: buildDeck(set, settings.rounds) };
}
