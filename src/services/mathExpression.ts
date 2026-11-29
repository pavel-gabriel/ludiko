/**
 * Calcule / Ecuații with 2 or 3 operations in one expression ("7 + 5 − 3", "4 × 3 + 2 − 5", "18 ÷ 3 − 2").
 * Pure (no React, no Firebase). The host generates every expression once and stores it with the question, so all
 * players of a room see the same one; `rng` only exists so tests can run thousands of seeds.
 *
 * Rules of every generated expression (tested in tests/mathExpression.test.ts):
 *  - the usual order of operations: × and ÷ before + and −, left to right among equals; no parentheses
 *  - every intermediate and final result is a whole number >= 1 (never negative, never a remainder, never 0)
 *  - every number written, and every result, is at most the level's top number (DIFFICULTY_RANGES: 10 / 50 / 100)
 *    — the only exception is a combination that hardly fits (see `expressionRange`: e.g. three ÷ in a row need 16 as the
 *    first number, so on "easy" the range is widened 2x, 4x or 8x) — and then it stays as small as the combination allows
 *  - never × 1, ÷ 1 or + 0: the factors and divisors are at least 2, and a division never has a quotient of 1
 *  - with 2 or 3 operations the chosen operations are mixed: as many different ones as fit, in random order
 *    (all of them when there are at least as many operations as chosen ones)
 */
import type { Difficulty, Operation } from '@/utils/types';
import { DIFFICULTY_RANGES } from '@/utils/constants';

/** A random number source in [0, 1): `Math.random`, or a seeded one in tests */
export type Rng = () => number;

/** A small seedable generator (mulberry32) for tests and reproducible runs */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Expression {
  /** The numbers in reading order; `terms.length === ops.length + 1` */
  terms: number[];
  ops: Operation[];
}

export interface EvalStep {
  left: number;
  op: Operation;
  right: number;
  result: number;
}

export interface Evaluation {
  value: number;
  /** In the order a child works them out: every × and ÷ first, then the + and − */
  steps: EvalStep[];
}

export const isHighOp = (op: Operation) => op === '×' || op === '÷';

/** True when the order of operations matters: × or ÷ together with + or − */
export const hasMixedPrecedence = (ops: readonly Operation[]) => ops.some(isHighOp) && ops.some((o) => !isHighOp(o));

/**
 * Evaluates with the order of operations. Returns null when a step is not allowed: a division that leaves a
 * remainder (or by 0), or a subtraction that goes below 0. This is also the independent check the tests use.
 */
export function evaluateExpression(terms: readonly number[], ops: readonly Operation[]): Evaluation | null {
  if (terms.length !== ops.length + 1) return null;
  const steps: EvalStep[] = [];
  const sums: number[] = [terms[0]];
  const signs: Operation[] = [];
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const right = terms[i + 1];
    if (isHighOp(op)) {
      const left = sums[sums.length - 1];
      if (op === '÷' && (right === 0 || left % right !== 0)) return null;
      const result = op === '×' ? left * right : left / right;
      steps.push({ left, op, right, result });
      sums[sums.length - 1] = result;
    } else {
      signs.push(op);
      sums.push(right);
    }
  }
  let total = sums[0];
  for (let j = 0; j < signs.length; j++) {
    const right = sums[j + 1];
    const result = signs[j] === '+' ? total + right : total - right;
    if (result < 0) return null;
    steps.push({ left: total, op: signs[j], right, result });
    total = result;
  }
  return { value: total, steps };
}

/** What a child gets by ignoring the order of operations (strictly left to right); null when a step is not whole or negative */
export function evaluateLeftToRight(terms: readonly number[], ops: readonly Operation[]): number | null {
  let total = terms[0];
  for (let i = 0; i < ops.length; i++) {
    const right = terms[i + 1];
    switch (ops[i]) {
      case '+': total += right; break;
      case '-': total -= right; break;
      case '×': total *= right; break;
      case '÷':
        if (right === 0 || total % right !== 0) return null;
        total /= right;
        break;
    }
    if (total < 0) return null;
  }
  return total;
}

/* ------------------------------------------------------------------ */
/*  Generation                                                        */
/* ------------------------------------------------------------------ */

const int = (rng: Rng, min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min;
const pick = <T,>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** The operations of one expression: as many different chosen ones as fit, in random order */
export function pickOperations(selected: readonly Operation[], count: number, rng: Rng): Operation[] {
  const unique = [...new Set(selected)];
  if (count <= 1) return [pick(rng, unique)];
  const pool =
    unique.length >= count
      ? shuffled(rng, unique).slice(0, count)
      : [...unique, ...Array.from({ length: count - unique.length }, () => pick(rng, unique))];
  return shuffled(rng, pool);
}

/** Divisors d of n with 2 <= d <= n / 2 (so the quotient is at least 2) */
function divisorsOf(n: number): number[] {
  const out: number[] = [];
  for (let d = 2; d * 2 <= n; d++) if (n % d === 0) out.push(d);
  return out;
}

/** True when n can be divided `times` times in a row (each divisor >= 2, each quotient >= 2): 16 ÷ 2 ÷ 2 ÷ 2 */
function canDivide(n: number, times: number): boolean {
  return times === 0 || divisorsOf(n).some((d) => canDivide(n / d, times - 1));
}

/**
 * One chain of × and ÷ ("4 × 3", "36 ÷ 6 × 2", or a single number) whose last value is at most `bound`
 * and whose intermediate values stay within `cap`. Null when the random choices led nowhere (the caller retries).
 */
function buildChain(high: readonly Operation[], bound: number, cap: number, rng: Rng): { operands: number[]; value: number } | null {
  if (high.length === 0) {
    if (bound < 1) return null;
    const v = int(rng, 1, bound);
    return { operands: [v], value: v };
  }
  const factorMax = Math.min(cap, 12);
  /* only × (no ÷ to bring the value back down): leave room for the factors still to come (each is at least 2) */
  const onlyTimes = high.every((o) => o === '×');
  const room = (limit: number, stillToCome: number) => (onlyTimes ? Math.floor(limit / 2 ** stillToCome) : limit);
  let first: number;
  const onlyDivide = high.every((o) => o === '÷');
  if (high[0] === '÷') {
    const candidates: number[] = [];
    for (let v = 4; v <= cap; v++) if (onlyDivide ? canDivide(v, high.length) : divisorsOf(v).length > 0) candidates.push(v);
    if (candidates.length === 0) return null;
    first = pick(rng, candidates);
  } else {
    const top = onlyTimes ? room(Math.min(bound, cap), high.length) : Math.floor(cap / 2);
    if (top < 2) return null;
    first = int(rng, 2, top);
  }
  const operands = [first];
  let cur = first;
  for (let k = 0; k < high.length; k++) {
    const limit = k === high.length - 1 ? bound : cap;
    if (high[k] === '×') {
      const maxFactor = Math.min(factorMax, Math.floor(room(limit, high.length - 1 - k) / cur));
      if (maxFactor < 2) return null;
      const f = int(rng, 2, maxFactor);
      operands.push(f);
      cur *= f;
    } else {
      let ds = divisorsOf(cur).filter((d) => cur / d <= limit && (!onlyDivide || canDivide(cur / d, high.length - 1 - k)));
      const small = ds.filter((d) => d <= factorMax);
      if (small.length > 0) ds = small;
      if (ds.length === 0) return null;
      const d = pick(rng, ds);
      operands.push(d);
      cur /= d;
    }
  }
  return cur >= 1 && cur <= bound ? { operands, value: cur } : null;
}

/** One attempt at an expression with `count` operations and numbers up to `cap` (null: try again) */
function tryBuild(selected: readonly Operation[], count: number, cap: number, rng: Rng): Expression | null {
  const ops = pickOperations(selected, count, rng);
  /* split at + and −: every chain of × and ÷ is a block whose value is added or subtracted */
  const chains: Operation[][] = [[]];
  const lows: Operation[] = [];
  for (const op of ops) {
    if (isHighOp(op)) chains[chains.length - 1].push(op);
    else {
      lows.push(op);
      chains.push([]);
    }
  }
  const terms: number[] = [];
  let total = 0;
  for (let j = 0; j < chains.length; j++) {
    const before = j === 0 ? null : lows[j - 1];
    /* the block's value must keep the running total within 1..cap */
    const bound = before === null ? cap : before === '+' ? cap - total : total - 1;
    const chain = buildChain(chains[j], bound, cap, rng);
    if (!chain) return null;
    terms.push(...chain.operands);
    total = before === null ? chain.value : before === '+' ? total + chain.value : total - chain.value;
  }
  const check = evaluateExpression(terms, ops);
  return check && check.value === total && total >= 1 ? { terms, ops } : null;
}

/** Distinct expressions in 300 tries below this make a combination "too narrow" at that range (e.g. only × on easy: always 2 × 2 × 2) */
const MIN_VARIETY = 12;
const rangeCache = new Map<string, number>();

/**
 * The top number (numbers written and every result) for this combination: the level's top number, widened 2x, 4x or 8x
 * only when the combination hardly fits (fewer than 12 different expressions): on "easy" (1-10) only × or only ÷
 * would otherwise always give 2 × 2 × 2, three ÷ in a row cannot exist (they need 16) and three × need 16 too.
 */
export function expressionRange(difficulty: Difficulty, operations: readonly Operation[], operationCount: number): number {
  const top = DIFFICULTY_RANGES[difficulty].max;
  const unique = [...new Set(operations)].sort();
  const count = Math.min(Math.max(Math.floor(operationCount), 1), 3);
  const key = `${top}|${unique.join('')}|${count}`;
  const known = rangeCache.get(key);
  if (known !== undefined) return known;
  let chosen = top * 8;
  for (const widen of [1, 2, 4, 8]) {
    const rng = seededRng(7919 * widen);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const e = tryBuild(unique, count, top * widen, rng);
      if (e) seen.add(expressionText(e.terms, e.ops));
    }
    if (seen.size >= MIN_VARIETY) {
      chosen = top * widen;
      break;
    }
  }
  rangeCache.set(key, chosen);
  return chosen;
}

/**
 * An expression with `operationCount` operations (1-3) from the chosen operations (at least one), at the
 * given difficulty. See the rules at the top of this file.
 */
export function generateExpression(
  difficulty: Difficulty,
  operations: readonly Operation[],
  operationCount: number,
  rng: Rng = Math.random,
): Expression {
  const selected = operations.length > 0 ? operations : (['+'] as Operation[]);
  /* the range of the combination (see expressionRange); a rare run of bad luck widens it, then one operation less */
  for (let count = Math.min(Math.max(Math.floor(operationCount), 1), 3); count >= 1; count--) {
    const start = expressionRange(difficulty, selected, count);
    for (const widen of [1, 2, 4]) {
      for (let attempt = 0; attempt < 150; attempt++) {
        const e = tryBuild(selected, count, start * widen, rng);
        if (e) return e;
      }
    }
  }
  /* unreachable in practice (a single operation always fits); keep the game going anyway */
  return { terms: [2, 2], ops: ['+'] };
}

/** The expression as text, e.g. "4 × 3 + 2" (the hidden number as `hidden`, e.g. "a") */
export function expressionText(terms: readonly number[], ops: readonly Operation[], hiddenIndex?: number, hidden = 'a'): string {
  const parts: string[] = [];
  terms.forEach((n, i) => {
    if (i > 0) parts.push(ops[i - 1] === '-' ? '−' : ops[i - 1]);
    parts.push(i === hiddenIndex ? hidden : String(n));
  });
  return parts.join(' ');
}
