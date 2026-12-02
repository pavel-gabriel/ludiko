import { createContext } from 'react';

/**
 * How an item reacts to an answer.
 * - 'full' (default): green "correct" / amber "let's look together" panel, then onAnswer.
 * - 'neutral' (exam simulations): no verdict, no right answer, no sound — onAnswer fires at once.
 */
export type ItemFeedbackMode = 'full' | 'neutral';

export const ItemFeedbackContext = createContext<ItemFeedbackMode>('full');

/**
 * Races with a per-question clock provide this: an answer asks to lock the question first and is ignored when
 * the clock already did (false). Absent everywhere else.
 */
export const ItemLockContext = createContext<(() => boolean) | null>(null);

/**
 * Contests (multiplayer rooms, two-on-one-phone): after a wrong answer the right answer shows for this many ms,
 * then the race moves on by itself (no "Mai departe" wait). Absent (null) everywhere else.
 */
export const ItemWrongAutoContext = createContext<number | null>(null);

/**
 * 'compact' = the item is drawn inside one half of the two-on-one-phone screen (docs/ENGINE.md "Duel layout"):
 * short prompt, smaller visuals, a compact numpad, controls in one row, the answer replaces the controls
 * instead of growing the card. 'normal' everywhere else.
 */
export type ItemLayout = 'normal' | 'compact';

export const ItemLayoutContext = createContext<ItemLayout>('normal');
