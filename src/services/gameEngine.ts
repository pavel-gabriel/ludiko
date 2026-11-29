import type { Difficulty, Operation, OperationCount, Question, ShapeQuestion, MemoryCard } from '@/utils/types';
import { DIFFICULTY_RANGES, SHAPES, MEMORY_EMOJIS, COUNTING_EMOJIS } from '@/utils/constants';
import { evaluateExpression, evaluateLeftToRight, generateExpression, type Rng } from '@/services/mathExpression';

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

/* every helper takes an optional random source (default `Math.random`): only the tests pass a seeded one */
function randomInt(min: number, max: number, rng: Rng = Math.random): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[], rng: Rng = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uid(rng: Rng = Math.random): string {
  return rng().toString(36).substring(2, 8);
}

/* ------------------------------------------------------------------ */
/*  Math question generation                                          */
/* ------------------------------------------------------------------ */

function computeAnswer(a: number, b: number, op: Operation): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return Math.round(a / b);
  }
}

function generateOperands(
  difficulty: Difficulty,
  operation: Operation,
  rng: Rng = Math.random,
): { a: number; b: number } {
  const { min, max } = DIFFICULTY_RANGES[difficulty];

  if (operation === '÷') {
    /* Keep the dividend within the difficulty range: pick b, then a
       quotient small enough that a = b × quotient stays <= max */
    const b = randomInt(Math.max(min, 2), Math.min(max, 12), rng);
    const maxQuotient = Math.max(1, Math.floor(max / b));
    const quotient = randomInt(1, maxQuotient, rng);
    return { a: b * quotient, b };
  }

  if (operation === '-') {
    const a = randomInt(min, max, rng);
    const b = randomInt(min, a, rng);
    return { a, b };
  }

  if (operation === '×') {
    const limit = difficulty === 'easy' ? 10 : difficulty === 'medium' ? 12 : max;
    return { a: randomInt(min, limit, rng), b: randomInt(min, limit, rng) };
  }

  return { a: randomInt(min, max, rng), b: randomInt(min, max, rng) };
}

function generateWrongAnswers(correct: number, count: number, minValue = 0, rng: Rng = Math.random, avoid: readonly number[] = []): number[] {
  const wrongs = new Set<number>();
  const range = Math.max(5, Math.abs(correct));

  while (wrongs.size < count) {
    const offset = randomInt(1, range, rng);
    const wrong = Math.round(correct + (rng() > 0.5 ? offset : -offset));
    if (avoid.includes(wrong)) continue;
    if (wrong !== correct && wrong >= minValue) {
      wrongs.add(wrong);
    }
  }

  return [...wrongs];
}

/**
 * Answers for an expression with more than one operation: the usual slips come first (ignoring the order of
 * operations gives a different, whole number), then numbers near the right one. `minValue` keeps equation answers >= 1.
 */
function expressionWrongAnswers(correct: number, naive: number | null, minValue: number, rng: Rng): number[] {
  const wrongs: number[] = [];
  if (naive !== null && naive !== correct && naive >= minValue) wrongs.push(naive);
  return [...wrongs, ...generateWrongAnswers(correct, 3 - wrongs.length, minValue, rng, wrongs)];
}

/** Generate a single math question; with `operationCount` 2 or 3 the chosen operations are mixed in one expression */
export function generateQuestion(
  difficulty: Difficulty,
  operations: Operation[],
  operationCount: OperationCount | number = 1,
  rng: Rng = Math.random,
): Question {
  if (operationCount > 1) {
    const { terms, ops } = generateExpression(difficulty, operations, operationCount, rng);
    const correctAnswer = evaluateExpression(terms, ops)!.value;
    const wrongAnswers = expressionWrongAnswers(correctAnswer, evaluateLeftToRight(terms, ops), 0, rng);
    const options = shuffle([correctAnswer, ...wrongAnswers], rng);
    return { id: uid(rng), a: terms[0], b: terms[1], operation: ops[0], correctAnswer, options, terms, ops };
  }
  const operation = operations[Math.floor(rng() * operations.length)];
  const { a, b } = generateOperands(difficulty, operation, rng);
  const correctAnswer = computeAnswer(a, b, operation);

  const wrongAnswers = generateWrongAnswers(correctAnswer, 3, 0, rng);
  const options = shuffle([correctAnswer, ...wrongAnswers], rng);

  return { id: uid(rng), a, b, operation, correctAnswer, options };
}

/** Check if an answer is correct */
export function checkAnswer(question: Question, answer: number): boolean {
  return answer === question.correctAnswer;
}

/* ------------------------------------------------------------------ */
/*  Counting question generation                                      */
/* ------------------------------------------------------------------ */

/**
 * Wrong answers close to the correct one (±1..3) so players must
 * actually count/compute rather than eliminate absurd options.
 */
function generateCloseWrongAnswers(correct: number, count: number, minValue = 0): number[] {
  const wrongs = new Set<number>();
  let spread = 3;
  while (wrongs.size < count) {
    const offset = randomInt(1, spread);
    const wrong = correct + (Math.random() > 0.5 ? offset : -offset);
    if (wrong !== correct && wrong >= minValue) wrongs.add(wrong);
    /* Widen the spread if we can't find enough close values (e.g. correct=0) */
    spread++;
  }
  return [...wrongs];
}

/**
 * Generate a counting question: "How many 🍎?" with an emoji group.
 * Easy: 1-5 of one emoji. Medium: 3-10. Hard: 4-12 mixed with distractor emojis.
 */
export function generateCountingQuestion(difficulty: Difficulty): Question {
  const [min, max] =
    difficulty === 'easy' ? [1, 5] : difficulty === 'medium' ? [3, 10] : [4, 12];
  const count = randomInt(min, max);

  const pool = shuffle(COUNTING_EMOJIS);
  const target = pool[0];
  let emojis: string[] = Array(count).fill(target);

  /* Hard: mix in distractor emojis the player must NOT count */
  if (difficulty === 'hard') {
    const distractor = pool[1];
    const distractorCount = randomInt(2, 5);
    emojis = shuffle([...emojis, ...Array(distractorCount).fill(distractor)]);
  }

  const options = shuffle([count, ...generateCloseWrongAnswers(count, 3, 0)]);

  return {
    id: uid(),
    a: count,
    b: 0,
    operation: '+',
    correctAnswer: count,
    options,
    kind: 'counting',
    emojis,
    targetEmoji: target,
  };
}

/* ------------------------------------------------------------------ */
/*  Number sequence question generation                               */
/* ------------------------------------------------------------------ */

/**
 * Generate a missing-number question over an arithmetic sequence,
 * e.g. "2, 4, ?, 8, 10". Difficulty controls start/step ranges;
 * hard sequences may descend.
 */
export function generateSequenceQuestion(difficulty: Difficulty): Question {
  const step =
    difficulty === 'easy' ? randomInt(1, 2) : difficulty === 'medium' ? randomInt(2, 5) : randomInt(2, 9);
  const start =
    difficulty === 'easy' ? randomInt(0, 10) : difficulty === 'medium' ? randomInt(0, 20) : randomInt(0, 50);
  const descending = difficulty === 'hard' && Math.random() > 0.5;

  const LENGTH = 5;
  const terms = Array.from({ length: LENGTH }, (_, i) =>
    descending ? start + (LENGTH - 1 - i) * step : start + i * step,
  );

  /* Hide an inner term so context exists on both sides */
  const missingIndex = randomInt(1, LENGTH - 2);
  const correctAnswer = terms[missingIndex];
  const prompt = terms.map((v, i) => (i === missingIndex ? '?' : String(v))).join(', ');

  /* Plausible wrongs: off-by-step and off-by-one mistakes */
  const wrongs = new Set<number>();
  for (const candidate of [
    correctAnswer + step,
    correctAnswer - step,
    correctAnswer + 1,
    correctAnswer - 1,
    correctAnswer + 2 * step,
  ]) {
    if (wrongs.size < 3 && candidate !== correctAnswer && candidate >= 0) wrongs.add(candidate);
  }
  for (const extra of generateCloseWrongAnswers(correctAnswer, 3, 0)) {
    if (wrongs.size < 3 && !wrongs.has(extra)) wrongs.add(extra);
  }

  const options = shuffle([correctAnswer, ...wrongs]);

  return {
    id: uid(),
    a: start,
    b: step,
    operation: '+',
    correctAnswer,
    options,
    kind: 'sequence',
    prompt,
  };
}

/* ------------------------------------------------------------------ */
/*  Equation question generation                                      */
/* ------------------------------------------------------------------ */

/**
 * Generate an equation with one missing operand, e.g.
 * "a + 7 = 15", "20 - a = 12", "a × 4 = 28", "36 ÷ a = 9".
 * Operands come from the same ranges as Math Race, so the hidden
 * number is always a whole, non-negative number.
 *
 * With `operationCount` 2 or 3 the left side has several operations ("a + 4 − 2 = 9", "18 ÷ a − 2 = 4"): the
 * hidden number can be any of them, and since it appears once the answer is the only one that fits.
 */
export function generateEquationQuestion(
  difficulty: Difficulty,
  operations: Operation[],
  operationCount: OperationCount | number = 1,
  rng: Rng = Math.random,
): Question {
  if (operationCount > 1) {
    const { terms, ops } = generateExpression(difficulty, operations, operationCount, rng);
    const result = evaluateExpression(terms, ops)!.value;
    const unknownIndex = randomInt(0, terms.length - 1, rng);
    const correctAnswer = terms[unknownIndex];
    /* every number of these expressions is at least 1: keep the distractors there too */
    const wrongAnswers = generateWrongAnswers(correctAnswer, 3, 1, rng);
    return {
      id: uid(rng),
      a: terms[0],
      b: terms[1],
      operation: ops[0],
      correctAnswer,
      options: shuffle([correctAnswer, ...wrongAnswers], rng),
      kind: 'equation',
      unknown: unknownIndex === 0 ? 'a' : 'b',
      result,
      terms,
      ops,
      unknownIndex,
    };
  }
  const operation = operations[Math.floor(rng() * operations.length)];
  const { a, b } = generateOperands(difficulty, operation, rng);
  const result = computeAnswer(a, b, operation);
  const unknown: 'a' | 'b' = rng() < 0.5 ? 'a' : 'b';
  const correctAnswer = unknown === 'a' ? a : b;

  /* Missing factors / dividends / divisors are never 0 — keep distractors ≥ 1 */
  const minValue = operation === '×' || operation === '÷' ? 1 : 0;
  const options = shuffle([correctAnswer, ...generateWrongAnswers(correctAnswer, 3, minValue, rng)], rng);

  return {
    id: uid(rng),
    a,
    b,
    operation,
    correctAnswer,
    options,
    kind: 'equation',
    unknown,
    result,
  };
}

/** Check whether an equation question is consistent (a op b = result, or the whole expression for several operations) */
export function isEquationValid(q: Question): boolean {
  if (q.kind !== 'equation' || q.result == null) return false;
  if (q.terms && q.ops) return evaluateExpression(q.terms, q.ops)?.value === q.result;
  return computeAnswer(q.a, q.b, q.operation) === q.result;
}

/**
 * Generate one question for any numeric game type.
 * Math Race and Equations use operations; Counting/Sequence only use difficulty.
 */
export function generateNumericQuestion(
  gameType: string,
  difficulty: Difficulty,
  operations: Operation[],
  operationCount: OperationCount | number = 1,
  rng: Rng = Math.random,
): Question {
  if (gameType === 'countingGame') return generateCountingQuestion(difficulty);
  if (gameType === 'numberSequence') return generateSequenceQuestion(difficulty);
  if (gameType === 'equations') return generateEquationQuestion(difficulty, operations, operationCount, rng);
  return generateQuestion(difficulty, operations, operationCount, rng);
}

/* ------------------------------------------------------------------ */
/*  Shape question generation                                         */
/* ------------------------------------------------------------------ */

/**
 * Generate a shape question: "Tap the [shape]" with 4 shape options.
 * Difficulty controls how many shapes are in the pool.
 */
export function generateShapeQuestion(difficulty: Difficulty): ShapeQuestion {
  /* Harder difficulties use more shapes so distractors are harder */
  const poolSize = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 6 : SHAPES.length;
  const pool = shuffle(SHAPES.slice(0, poolSize));

  const target = pool[0];
  const distractors = pool.slice(1, 4);

  const options = shuffle([
    { shape: target.name, color: target.color, label: target.labelKey },
    ...distractors.map((s) => ({
      shape: s.name,
      color: s.color,
      label: s.labelKey,
    })),
  ]);

  const correctIndex = options.findIndex((o) => o.shape === target.name);

  return {
    id: uid(),
    targetShape: target.name,
    targetLabel: target.labelKey,
    options,
    correctIndex,
  };
}

/* ------------------------------------------------------------------ */
/*  Memory card generation                                            */
/* ------------------------------------------------------------------ */

/**
 * Generate a shuffled grid of memory cards (pairs of emojis).
 * @param pairCount Number of unique pairs (3+, capped to available emojis)
 */
export function generateMemoryCards(pairCount: number): MemoryCard[] {
  const clampedPairs = Math.min(Math.max(pairCount, 3), MEMORY_EMOJIS.length);
  const emojis = shuffle(MEMORY_EMOJIS).slice(0, clampedPairs);

  const cards: MemoryCard[] = [];
  for (const emoji of emojis) {
    const pairId = uid();
    cards.push({ id: uid(), pairId, emoji, flipped: false, matched: false });
    cards.push({ id: uid(), pairId, emoji, flipped: false, matched: false });
  }

  return shuffle(cards);
}
