/**
 * Memory games: the small, always-cheap catalogue (ids, tile previews, i18n keys, variants).
 * The pictures and their names live in `pictures.ts` and are only loaded by the game itself.
 * Memory is "find the pairs" with PICTURES only (emoji + CSS): never school questions.
 */
import type { MemoryVariant } from '@/utils/types';

export const MEMORY_VARIANTS: readonly MemoryVariant[] = ['classic', 'timer', 'moves', 'missing'];

/** Themes: both cards of a pair are the same emoji (the classic game, with a chosen set of pictures) */
export const THEME_IDS = [
  'mixed', 'animals', 'fruits', 'vehicles', 'space', 'sea', 'sport', 'food', 'weather', 'music', 'clothes', 'insects', 'nature',
] as const;
/** Partner sets: the two cards of a pair are different pictures that belong together */
export const PARTNER_IDS = ['animalfood', 'shadows'] as const;

export type ThemeId = (typeof THEME_IDS)[number];
export type PartnerId = (typeof PARTNER_IDS)[number];
export type MemorySetId = ThemeId | PartnerId;

export const MEMORY_SET_IDS: readonly MemorySetId[] = [...THEME_IDS, ...PARTNER_IDS];
export const DEFAULT_THEME: MemorySetId = 'mixed';

export const isMemorySetId = (v: unknown): v is MemorySetId => typeof v === 'string' && (MEMORY_SET_IDS as readonly string[]).includes(v);
export const isPartnerSet = (id: string): id is PartnerId => (PARTNER_IDS as readonly string[]).includes(id);
export const isMemoryVariant = (v: unknown): v is MemoryVariant => typeof v === 'string' && (MEMORY_VARIANTS as readonly string[]).includes(v);

/** Tile in the "Ce imagini?" step: three preview emoji (the shadow set previews an emoji and its shadow) */
export const SET_PREVIEW: Record<MemorySetId, string[]> = {
  mixed: ['🎲', '🍎', '🚀'],
  animals: ['🐶', '🐱', '🦁'],
  fruits: ['🍎', '🍌', '🥕'],
  vehicles: ['🚗', '🚂', '✈️'],
  space: ['🌍', '🪐', '🚀'],
  sea: ['🐠', '🐙', '🦀'],
  sport: ['⚽', '🏀', '🎾'],
  food: ['🍕', '🍔', '🍦'],
  weather: ['☀️', '☔', '⛄'],
  music: ['🎸', '🎹', '🥁'],
  clothes: ['👕', '🧦', '🧢'],
  insects: ['🐝', '🐞', '🦋'],
  nature: ['🌳', '🌻', '🍄'],
  animalfood: ['🐰', '🥕', '🐒'],
  shadows: ['🐘', '🐘', '🦋'],
};

/* i18n: memory.theme.<id> (title); partner sets also memory.themeSub.<id> */
export const themeLabelKey = (id: MemorySetId) => `memory.theme.${id}`;
export const variantLabelKey = (v: MemoryVariant) => `memory.variant.${v}.title`;

/** Emoji of the variant tiles on the mode step */
export const VARIANT_EMOJI: Record<MemoryVariant, string> = { classic: '🃏', timer: '⏱️', moves: '👣', missing: '🕵️' };

/** "Ce lipsește?": pictures shown per round (the pairs setting), and how many rounds a game has */
export const MISSING_PICTURES = { min: 3, max: 9, default: 5 } as const;
export const MISSING_ROUNDS = 6;

/** Variants with a clock on screen (the others have none: moves and "Ce lipsește?" are not timed) */
export const variantUsesTimer = (v: MemoryVariant | undefined) => v === undefined || v === 'classic' || v === 'timer';

/**
 * "Contra cronometru": the time scales with the number of pairs (8 s per pair and a 12 s head start,
 * within the 30-300 s the room rules allow).
 */
export function memoryTimeFor(pairs: number): number {
  return Math.min(300, Math.max(30, Math.round(pairs * 8 + 12)));
}

/** Total time (seconds) of a memory game: derived from the pairs for "Contra cronometru", the setting otherwise */
export function memoryTimeLimit(variant: MemoryVariant | undefined, pairs: number, timePerRound: number): number {
  return variant === 'timer' ? memoryTimeFor(pairs) : timePerRound;
}
