/**
 * Memory games: personal records, kept on this device only (localStorage, never sent anywhere).
 * One best (lowest) value per variant x theme x pairs: fewest moves for "Mutări", fastest seconds for
 * "Contra cronometru". Storage can be blocked or full (private window): everything works without it.
 */
import type { MemoryVariant } from '@/utils/types';

const KEY = 'ludiko.memory.best.v1';

/** Variants that keep a record, and what the number means */
export const RECORD_UNIT: Partial<Record<MemoryVariant, 'moves' | 'seconds'>> = { moves: 'moves', timer: 'seconds' };

export const recordKey = (variant: MemoryVariant, theme: string, pairs: number) => `${variant}|${theme}|${pairs}`;

function readAll(): Record<string, number> {
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as unknown) : null;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(data)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
    return out;
  } catch {
    return {};
  }
}

/** The best (lowest) value saved for this variant, theme and board size, or null */
export function getRecord(variant: MemoryVariant, theme: string, pairs: number): number | null {
  const v = readAll()[recordKey(variant, theme, pairs)];
  return v === undefined ? null : v;
}

export interface RecordResult {
  /** Value of this game */
  value: number;
  /** The record before this game (null = first game on this board) */
  previous: number | null;
  /** The best now (this game's value when it beat the record) */
  best: number;
  /** True for the first game on this board and for every game that beat the old record */
  isNew: boolean;
}

/** Save `value` when it beats the stored record (lower is better) and say what happened */
export function submitRecord(variant: MemoryVariant, theme: string, pairs: number, value: number): RecordResult {
  const previous = getRecord(variant, theme, pairs);
  const isNew = previous === null || value < previous;
  if (isNew) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...readAll(), [recordKey(variant, theme, pairs)]: value }));
    } catch {
      /* blocked or full: the celebration still happens, the record just is not kept */
    }
  }
  return { value, previous, best: isNew ? value : (previous as number), isNew };
}
