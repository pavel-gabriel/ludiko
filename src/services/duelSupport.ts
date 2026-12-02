/**
 * What can be played on one half of a phone ("Doi pe același telefon", docs/ENGINE.md "Duel layout").
 *
 * This is the ONE place that says what a duel cannot show. The wizard (context 'duel') greys out skills that have
 * nothing playable left ("Nu se poate juca pe jumătate de ecran"), and duel item generation (`buildGameItems` with
 * kind 'duel') skips these items, picking other items of the same skill, so a skill is only lost when none of its
 * items fits. Pure: no React, no Firebase.
 */
import type { Item, ItemType } from '@/engine/types';
import { parseNumeric } from '@/engine/items/check';

/**
 * Item types that never go into a duel: a passage plus sub-questions needs the whole screen to read, and an audio
 * prompt would play twice at once. (`allowedTypes` keeps both out of every race, too: they are slow.)
 */
export const DUEL_UNSUPPORTED_ITEM_TYPES: readonly ItemType[] = ['read-and-answer', 'listen-and-answer'];

/** Games (wizard tiles) that cannot be played in a duel at all. None today: every game has a half-screen layout. */
export const DUEL_UNSUPPORTED_GAMES: readonly string[] = [];

/** Order cards that still fit one half (the cards, the slots and the buttons are all on screen) */
export const DUEL_MAX_ORDER_CARDS = 8;

/** Sort cards that still fit one half of a 360 x 740 phone (with three groups: at most 4) */
export const DUEL_MAX_SORT_CARDS = 6;
export const DUEL_MAX_SORT_CARDS_3_GROUPS = 4;

/** Longest text (characters) of a match cell that still fits: longer sentences wrap to 4+ lines in a half-width column */
export const DUEL_MAX_MATCH_TEXT = 45;

/** Memory pairs that fit one half with cards of at least 44 px on a 360 px wide phone (7 x 6 cards) */
export const DUEL_MAX_MEMORY_PAIRS = 20;

/** The game tile (`SetupGame`) can be played in a duel */
export function duelSupported(game: string): boolean {
  return !DUEL_UNSUPPORTED_GAMES.includes(game);
}

/**
 * A typed text answer needs the on-screen keyboard, which would cover one player's half (and a turned half cannot be
 * typed into). Numbers have the numpad and options have buttons, so only free text is out.
 */
export function isTypedTextItem(item: Item): boolean {
  return item.type === 'fill-gap' && !(item.options && item.options.length > 0) && parseNumeric(item.correct) === null;
}

/** The item has a layout in a duel half */
export function duelItemSupported(item: Item): boolean {
  if (DUEL_UNSUPPORTED_ITEM_TYPES.includes(item.type)) return false;
  if (isTypedTextItem(item)) return false;
  if (item.type === 'order' && item.cards.length > DUEL_MAX_ORDER_CARDS) return false;
  if (item.type === 'sort') {
    const max = item.categories.length >= 3 ? DUEL_MAX_SORT_CARDS_3_GROUPS : DUEL_MAX_SORT_CARDS;
    if (item.cards.length > max) return false;
  }
  if (item.type === 'match') {
    const long = (c: { text?: { ro: string } }) => (c.text?.ro.length ?? 0) > DUEL_MAX_MATCH_TEXT;
    if (item.pairs.some((p) => long(p.left) || long(p.right))) return false;
  }
  return true;
}
