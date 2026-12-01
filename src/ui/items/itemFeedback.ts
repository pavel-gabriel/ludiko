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
