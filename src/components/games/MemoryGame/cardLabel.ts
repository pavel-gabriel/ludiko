import type { MemoryCard } from '@/utils/types';
import { pictureName } from '@/memory/pictures';

/** Name of a card's picture in the UI language (text faces of item-based memory are their own name) */
export function cardName(card: Pick<MemoryCard, 'emoji' | 'isText'>, lang: string): string {
  return card.isText ? card.emoji : pictureName(card.emoji, lang);
}

/** Spoken label of a turned-up card; a silhouette says so ("umbra: elefant") */
export function cardAriaLabel(card: MemoryCard, lang: string, shadowOf: (name: string) => string): string {
  const name = cardName(card, lang);
  return card.shadow ? shadowOf(name) : name;
}

/** CSS for the silhouette of an emoji: the picture drawn flat black (alpha is kept) */
export const SHADOW_STYLE = { filter: 'brightness(0)' } as const;
