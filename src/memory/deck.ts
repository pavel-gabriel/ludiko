/**
 * Memory games: pure deck / round builders (no React, no Firebase, no storage).
 * The host builds a deck once and publishes it with the game state, so every phone of a room (and both
 * players of a duel) sees the same board; with a `seed` the same deck can also be rebuilt anywhere (tests).
 */
import type { MemoryCard } from '@/utils/types';
import { ANIMAL_FOOD_PAIRS, SHADOW_PICTURES, THEME_PICTURES } from './pictures';
import { isPartnerSet, isMemorySetId, MISSING_PICTURES, MISSING_ROUNDS, type MemorySetId, type ThemeId } from './catalog';

/** Small seeded random generator (mulberry32): the same seed always gives the same sequence */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Random = () => number;

/** Fisher-Yates on a copy */
export function shuffled<T>(items: readonly T[], rnd: Random = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** The set id a room's settings name (anything unknown plays as "Amestecat") */
export function resolveSet(id: string | undefined): MemorySetId {
  return isMemorySetId(id) ? id : 'mixed';
}

/** How many pairs a set can give at most */
export function maxPairs(set: MemorySetId): number {
  if (set === 'animalfood') return ANIMAL_FOOD_PAIRS.length;
  if (set === 'shadows') return SHADOW_PICTURES.length;
  return THEME_PICTURES[set as ThemeId].length;
}

/** Pairs a board will really have for `wanted` (at least 3, at most what the set has) */
export function pairsFor(set: MemorySetId, wanted: number): number {
  return Math.min(Math.max(Math.floor(wanted) || 0, 3), maxPairs(set));
}

const card = (id: string, pairId: string, emoji: string, shadow = false): MemoryCard => ({
  id,
  pairId,
  emoji,
  /* RTDB drops `undefined`, so `shadow` is only present when it is true */
  ...(shadow ? { shadow: true } : {}),
  flipped: false,
  matched: false,
});

/**
 * A shuffled board for a set:
 *  - theme: two identical cards per picture;
 *  - "Mâncarea animalelor": an animal card and its food card (different pictures, same pairId);
 *  - "Umbre": a picture card and its silhouette card (same emoji, the second one is `shadow`).
 * Card ids are `p<n>a` / `p<n>b`, so a seeded deck is fully reproducible.
 */
export function buildDeck(setId: string | undefined, wantedPairs: number, rnd: Random = Math.random): MemoryCard[] {
  const set = resolveSet(setId);
  const n = pairsFor(set, wantedPairs);
  const cards: MemoryCard[] = [];
  if (set === 'animalfood') {
    shuffled(ANIMAL_FOOD_PAIRS, rnd).slice(0, n).forEach(([animal, food], i) => {
      cards.push(card(`p${i}a`, `p${i}`, animal), card(`p${i}b`, `p${i}`, food));
    });
  } else if (set === 'shadows') {
    shuffled(SHADOW_PICTURES, rnd).slice(0, n).forEach((emoji, i) => {
      cards.push(card(`p${i}a`, `p${i}`, emoji), card(`p${i}b`, `p${i}`, emoji, true));
    });
  } else {
    shuffled(THEME_PICTURES[set as ThemeId], rnd).slice(0, n).forEach((emoji, i) => {
      cards.push(card(`p${i}a`, `p${i}`, emoji), card(`p${i}b`, `p${i}`, emoji));
    });
  }
  return shuffled(cards, rnd);
}

/** True when two different cards belong together (the same pair: identical, partner or picture-and-shadow) */
export function cardsMatch(a: Pick<MemoryCard, 'id' | 'pairId'>, b: Pick<MemoryCard, 'id' | 'pairId'>): boolean {
  return a.id !== b.id && a.pairId === b.pairId;
}

/** True for boards whose two cards of a pair are not identical (partner sets): the "how to" hint is different */
export const isPartnerBoard = (set: string | undefined) => isPartnerSet(resolveSet(set));

/* ------------------------------------------------------------------ */
/*  "Ce lipsește?"                                                    */
/* ------------------------------------------------------------------ */

/** One round: the pictures shown, the one that is missing afterwards, and the choices (RTDB-safe: plain strings) */
export interface MissingRound {
  shown: string[];
  missing: string;
  options: string[];
}

/** Pictures per round the set allows (there must be 3 other pictures to offer as wrong choices) */
export function missingPictureLimits(setId: string | undefined): { min: number; max: number } {
  const set = resolveSet(setId);
  const pool = isPartnerSet(set) ? THEME_PICTURES.mixed.length : THEME_PICTURES[set as ThemeId].length;
  return { min: MISSING_PICTURES.min, max: Math.min(MISSING_PICTURES.max, pool - 3) };
}

/**
 * The rounds of a "Ce lipsește?" game: `pictures` emoji of the theme per round (partner sets use the mixed pool:
 * their pairs are for the card board), one of them missing at the end, four choices (the missing picture and three
 * that were not shown).
 */
export function buildMissingRounds(
  setId: string | undefined,
  pictures: number,
  rounds: number = MISSING_ROUNDS,
  rnd: Random = Math.random,
): MissingRound[] {
  const set = resolveSet(setId);
  const pool = isPartnerSet(set) ? THEME_PICTURES.mixed : THEME_PICTURES[set as ThemeId];
  const { min, max } = missingPictureLimits(set);
  const n = Math.min(Math.max(Math.floor(pictures) || 0, min), max);
  const out: MissingRound[] = [];
  let lastMissing = '';
  for (let r = 0; r < rounds; r++) {
    const order = shuffled(pool, rnd);
    const shown = order.slice(0, n);
    const others = order.slice(n);
    /* not the same missing picture twice in a row */
    const candidates = shown.filter((e) => e !== lastMissing);
    const missing = candidates[Math.floor(rnd() * candidates.length)];
    lastMissing = missing;
    out.push({ shown, missing, options: shuffled([missing, ...others.slice(0, 3)], rnd) });
  }
  return out;
}
