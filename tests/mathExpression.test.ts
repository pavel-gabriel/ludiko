import { describe, expect, it } from 'vitest'
import {
  evaluateExpression,
  evaluateLeftToRight,
  expressionRange,
  expressionText,
  generateExpression,
  hasMixedPrecedence,
  pickOperations,
  seededRng,
} from '@/services/mathExpression'
import {
  generateEquationQuestion,
  generateNumericQuestion,
  generateQuestion,
  isEquationValid,
} from '@/services/gameEngine'
import { DIFFICULTY_RANGES } from '@/utils/constants'
import type { Difficulty, Operation, Question } from '@/utils/types'

/* ------------------------------------------------------------------ */
/*  An independent evaluator: parses the TEXT of an expression, with   */
/*  the usual precedence (shunting-yard) and exact fractions, so it    */
/*  shares no code with the generator. It records every step.          */
/* ------------------------------------------------------------------ */

type Frac = { n: number; d: number }
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))
const frac = (n: number, d = 1): Frac => {
  const g = gcd(n, d) || 1
  return d < 0 ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g }
}
const PREC: Record<string, number> = { '+': 1, '−': 1, '×': 2, '÷': 2 }

interface Trace {
  value: Frac
  /** every value that appears while evaluating: results of each operation */
  steps: Frac[]
}

function evaluateText(text: string): Trace {
  const out: Frac[] = []
  const stack: string[] = []
  const steps: Frac[] = []
  const apply = (op: string) => {
    const b = out.pop()!
    const a = out.pop()!
    let r: Frac
    if (op === '+') r = frac(a.n * b.d + b.n * a.d, a.d * b.d)
    else if (op === '−') r = frac(a.n * b.d - b.n * a.d, a.d * b.d)
    else if (op === '×') r = frac(a.n * b.n, a.d * b.d)
    else r = frac(a.n * b.d, a.d * b.n)
    steps.push(r)
    out.push(r)
  }
  for (const tok of text.split(' ')) {
    if (PREC[tok]) {
      while (stack.length && PREC[stack[stack.length - 1]] >= PREC[tok]) apply(stack.pop()!)
      stack.push(tok)
    } else out.push(frac(Number(tok)))
  }
  while (stack.length) apply(stack.pop()!)
  return { value: out[0], steps }
}

const isWhole = (f: Frac) => f.d === 1
const ALL: Operation[] = ['+', '-', '×', '÷']
const SUBSETS: Operation[][] = []
for (let m = 1; m < 16; m++) SUBSETS.push(ALL.filter((_, i) => m & (1 << i)))
const DIFFS: Difficulty[] = ['easy', 'medium', 'hard']
const label = (d: Difficulty, n: number, ops: Operation[]) => `${d} / ${n} operations / ${ops.join(' ')}`
const unique = (ops: Operation[]) => [...new Set(ops)]

/** The widened combinations: only × alone or ÷ alone on "easy" (see expressionRange) */
const isWidened = (d: Difficulty, ops: Operation[]) => d === 'easy' && ops.length === 1 && (ops[0] === '×' || ops[0] === '÷')

describe('generateExpression: rules over many seeds', () => {
  const SEEDS = 400

  it('every expression is evaluated correctly with the order of operations, whole, never negative, within range', () => {
    const bad: string[] = []
    let checked = 0
    for (const d of DIFFS) {
      for (const n of [2, 3]) {
        for (const ops of SUBSETS) {
          const top = DIFFICULTY_RANGES[d].max
          const range = expressionRange(d, ops, n)
          expect(range === top || isWidened(d, ops), label(d, n, ops)).toBe(true)
          for (let seed = 0; seed < SEEDS; seed++) {
            const e = generateExpression(d, ops, n, seededRng(seed * 7 + n))
            const text = expressionText(e.terms, e.ops)
            const tag = `${label(d, n, ops)} seed ${seed}: ${text}`
            checked++
            if (e.ops.length !== n || e.terms.length !== n + 1) bad.push(`${tag}: size`)
            const t = evaluateText(text)
            /* the generator's own evaluation agrees with the independent one */
            const own = evaluateExpression(e.terms, e.ops)
            if (!own || t.value.d !== 1 || own.value !== t.value.n) bad.push(`${tag}: value`)
            /* every written number and every intermediate / final result: whole, 1..range */
            if (e.terms.some((x) => !Number.isInteger(x) || x < 1 || x > range)) bad.push(`${tag}: a number is out of range`)
            if (t.steps.some((s) => !isWhole(s))) bad.push(`${tag}: remainder`)
            if (t.steps.some((s) => s.n < 1)) bad.push(`${tag}: negative or zero`)
            if (t.steps.some((s) => s.n > range)) bad.push(`${tag}: result above the range`)
            if (own && JSON.stringify(own.steps.map((s) => s.result).sort()) !== JSON.stringify(t.steps.map((s) => s.n).sort())) bad.push(`${tag}: steps differ`)
          }
        }
      }
    }
    expect(checked).toBe(3 * 2 * 15 * SEEDS)
    expect(bad.slice(0, 5)).toEqual([])
  }, 120000)

  it('thousands of seeds for the headline combination (+ − × with 3 operations, and + − with 2) on every level', () => {
    for (const d of DIFFS) {
      for (const [ops, n] of [[['+', '-', '×'], 3], [['+', '-'], 2], [['+', '-', '×', '÷'], 3]] as [Operation[], number][]) {
        for (let seed = 0; seed < 4000; seed++) {
          const e = generateExpression(d, ops, n, seededRng(100000 + seed))
          const t = evaluateText(expressionText(e.terms, e.ops))
          expect(t.steps.every((s) => isWhole(s) && s.n >= 1 && s.n <= DIFFICULTY_RANGES[d].max)).toBe(true)
          expect(evaluateExpression(e.terms, e.ops)!.value).toBe(t.value.n)
        }
      }
    }
  }, 120000)

  it('the order of operations is respected: × and ÷ before + and −, left to right among equals', () => {
    expect(evaluateExpression([2, 3, 4], ['+', '×'])!.value).toBe(14)
    expect(evaluateExpression([4, 3, 2], ['×', '+'])!.value).toBe(14)
    expect(evaluateExpression([18, 3, 2], ['÷', '-'])!.value).toBe(4)
    expect(evaluateExpression([20, 4, 2], ['÷', '÷'])).toBeNull() /* 20 ÷ 4 = 5, 5 ÷ 2 leaves a remainder */
    expect(evaluateExpression([24, 4, 2], ['÷', '÷'])!.value).toBe(3)
    expect(evaluateExpression([7, 5, 3], ['+', '-'])!.value).toBe(9)
    expect(evaluateExpression([7, 9, 3], ['+', '-'])!.value).toBe(13)
    expect(evaluateExpression([3, 9, 2], ['-', '+'])).toBeNull() /* 3 − 9 would be negative on the way */
    /* what a child gets by ignoring the order */
    expect(evaluateLeftToRight([2, 3, 4], ['+', '×'])).toBe(20)
    expect(evaluateExpression([2, 3, 4], ['+', '×'])!.value).toBe(14)
    expect(hasMixedPrecedence(['+', '×'])).toBe(true)
    expect(hasMixedPrecedence(['+', '-'])).toBe(false)
    expect(hasMixedPrecedence(['×', '÷'])).toBe(false)
  })

  it('the chosen operations are mixed: as many different ones as fit, only chosen ones, in random order', () => {
    for (const ops of SUBSETS) {
      for (const n of [2, 3]) {
        const seen = new Set<Operation>()
        const orders = new Set<string>()
        for (let seed = 0; seed < 600; seed++) {
          const e = generateExpression('hard', ops, n, seededRng(seed))
          const used = unique(e.ops)
          expect(used.length, label('hard', n, ops)).toBe(Math.min(n, ops.length))
          for (const o of used) expect(ops, label('hard', n, ops)).toContain(o)
          used.forEach((o) => seen.add(o))
          orders.add(e.ops.join(''))
        }
        /* every chosen operation shows up over the seeds */
        expect([...seen].sort(), label('hard', n, ops)).toEqual([...ops].sort())
        /* the order varies: with two different operations in two slots both orders appear */
        if (ops.length >= 2 && n === 2) {
          expect(orders.size, label('hard', n, ops)).toBeGreaterThanOrEqual(ops.length * (ops.length - 1))
        }
      }
    }
  })

  it('pickOperations covers all chosen operations when there are at least as many slots', () => {
    for (let seed = 0; seed < 500; seed++) {
      const picked = pickOperations(['+', '-', '×'], 3, seededRng(seed))
      expect([...picked].sort()).toEqual(['+', '-', '×'].sort())
      expect(pickOperations(['+'], 3, seededRng(seed))).toEqual(['+', '+', '+'])
      expect(pickOperations(['+', '-'], 1, seededRng(seed))).toHaveLength(1)
    }
  })

  it('never × 1, ÷ 1 or + 0: factors and divisors are at least 2, a division never has a quotient of 1', () => {
    for (const d of DIFFS) {
      for (const n of [2, 3]) {
        for (const ops of SUBSETS) {
          for (let seed = 0; seed < 200; seed++) {
            const e = generateExpression(d, ops, n, seededRng(seed + 31))
            const steps = evaluateExpression(e.terms, e.ops)!.steps
            e.ops.forEach((o, i) => {
              expect(e.terms[i + 1], expressionText(e.terms, e.ops)).toBeGreaterThanOrEqual(1) /* no + 0 */
              if (o === '×' || o === '÷') expect(e.terms[i + 1], expressionText(e.terms, e.ops)).toBeGreaterThanOrEqual(2)
            })
            for (const s of steps) {
              if (s.op === '×') expect(s.left, expressionText(e.terms, e.ops)).toBeGreaterThanOrEqual(2)
              if (s.op === '÷') expect(s.result, expressionText(e.terms, e.ops)).toBeGreaterThanOrEqual(2)
            }
          }
        }
      }
    }
  })

  it('on the combinations that hardly fit the range, only × or only ÷ on easy, the range is widened (and nothing else)', () => {
    const widened: string[] = []
    for (const d of DIFFS) {
      for (const n of [2, 3]) {
        for (const ops of SUBSETS) {
          if (expressionRange(d, ops, n) !== DIFFICULTY_RANGES[d].max) widened.push(label(d, n, ops))
        }
      }
    }
    expect(widened.sort()).toEqual([
      'easy / 2 operations / ×',
      'easy / 2 operations / ÷',
      'easy / 3 operations / ×',
      'easy / 3 operations / ÷',
    ])
    /* and they still give a variety of expressions instead of always 2 × 2 × 2 */
    for (const ops of [['×'], ['÷']] as Operation[][]) {
      for (const n of [2, 3]) {
        const texts = new Set<string>()
        for (let seed = 0; seed < 300; seed++) {
          const e = generateExpression('easy', ops, n, seededRng(seed))
          texts.add(expressionText(e.terms, e.ops))
          expect(evaluateText(expressionText(e.terms, e.ops)).steps.every((s) => isWhole(s))).toBe(true)
        }
        expect(texts.size, label('easy', n, ops)).toBeGreaterThanOrEqual(12)
      }
    }
  })

  it('the text uses × ÷ and the real minus sign', () => {
    expect(expressionText([7, 5, 3], ['+', '-'])).toBe('7 + 5 − 3')
    expect(expressionText([4, 3, 2], ['×', '+'])).toBe('4 × 3 + 2')
    expect(expressionText([18, 3, 2], ['÷', '-'], 1)).toBe('18 ÷ a − 2')
    expect(expressionText([7, 5], ['+'], 0, 'x')).toBe('x + 5')
  })

  it('a single operation also works (only used as the last resort of the generator)', () => {
    for (let seed = 0; seed < 300; seed++) {
      const e = generateExpression('easy', ['×', '÷'], 1, seededRng(seed))
      expect(e.ops).toHaveLength(1)
      expect(evaluateExpression(e.terms, e.ops)).not.toBeNull()
    }
  })

  it('the same seed gives the same expression, different seeds give variety', () => {
    const a = generateExpression('medium', ['+', '-', '×', '÷'], 3, seededRng(42))
    expect(generateExpression('medium', ['+', '-', '×', '÷'], 3, seededRng(42))).toEqual(a)
    const texts = new Set<string>()
    for (let seed = 0; seed < 300; seed++) {
      const e = generateExpression('medium', ['+', '-', '×', '÷'], 3, seededRng(seed))
      texts.add(expressionText(e.terms, e.ops))
    }
    expect(texts.size).toBeGreaterThan(250)
  })
})

describe('generateQuestion with several operations', () => {
  it('one operation is exactly the game as it was (no terms / ops fields)', () => {
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion('medium', ['+', '-', '×', '÷'])
      expect(q.terms).toBeUndefined()
      expect(q.ops).toBeUndefined()
      expect(generateQuestion('easy', ['+'], 1).terms).toBeUndefined()
    }
  })

  const checkMath = (q: Question) => {
    expect(q.terms && q.ops).toBeTruthy()
    const text = expressionText(q.terms!, q.ops!)
    const t = evaluateText(text)
    expect(t.value.d).toBe(1)
    expect(q.correctAnswer, text).toBe(t.value.n)
    expect([q.a, q.operation, q.b]).toEqual([q.terms![0], q.ops![0], q.terms![1]])
    expect(q.options, text).toHaveLength(4)
    expect(new Set(q.options).size, text).toBe(4)
    expect(q.options, text).toContain(q.correctAnswer)
    for (const o of q.options) {
      expect(Number.isInteger(o), text).toBe(true)
      expect(o, text).toBeGreaterThanOrEqual(0)
    }
    expect(q.kind).toBeUndefined()
  }

  it('the stored answer matches an independent evaluation; options are 4 distinct whole numbers incl. the answer', () => {
    for (const d of DIFFS) {
      for (const n of [2, 3] as const) {
        for (const ops of SUBSETS) {
          for (let seed = 0; seed < 60; seed++) checkMath(generateQuestion(d, ops, n, seededRng(seed)))
        }
      }
    }
    for (let seed = 0; seed < 3000; seed++) checkMath(generateQuestion('hard', ['+', '-', '×'], 3, seededRng(9000 + seed)))
  })

  it('ignoring the order of operations is offered as a wrong answer when it differs', () => {
    let mixed = 0
    let withNaive = 0
    for (let seed = 0; seed < 2000; seed++) {
      const q = generateQuestion('medium', ['+', '×'], 2, seededRng(seed))
      const naive = evaluateLeftToRight(q.terms!, q.ops!)
      if (naive !== null && naive !== q.correctAnswer) {
        mixed++
        if (q.options.includes(naive)) withNaive++
      }
    }
    expect(mixed).toBeGreaterThan(500)
    expect(withNaive).toBe(mixed)
  })

  it('the question is plain JSON (arrays of numbers and strings, no undefined): safe to store with the room game', () => {
    for (let seed = 0; seed < 300; seed++) {
      for (const make of [generateQuestion, generateEquationQuestion]) {
        const q = make('medium', ['+', '-', '×', '÷'], 3, seededRng(seed))
        expect(JSON.parse(JSON.stringify(q))).toEqual(q)
        expect(Object.values(q).includes(undefined as never)).toBe(false)
      }
    }
  })

  it('is deterministic for a seed (the host generates once and stores it, so every player sees the same)', () => {
    expect(generateQuestion('easy', ['+', '-'], 2, seededRng(5))).toEqual(generateQuestion('easy', ['+', '-'], 2, seededRng(5)))
    expect(generateEquationQuestion('easy', ['+', '-'], 3, seededRng(5))).toEqual(generateEquationQuestion('easy', ['+', '-'], 3, seededRng(5)))
  })

  it('is routed by generateNumericQuestion per game', () => {
    const calc = generateNumericQuestion('mathRace', 'easy', ['+', '-'], 2, seededRng(1))
    expect(calc.kind).toBeUndefined()
    expect(calc.terms).toHaveLength(3)
    const eq = generateNumericQuestion('equations', 'easy', ['+', '-'], 3, seededRng(1))
    expect(eq.kind).toBe('equation')
    expect(eq.terms).toHaveLength(4)
    /* games without operations ignore the count */
    expect(generateNumericQuestion('countingGame', 'easy', ['+'], 3).kind).toBe('counting')
    expect(generateNumericQuestion('numberSequence', 'easy', ['+'], 3).kind).toBe('sequence')
    expect(generateNumericQuestion('mathRace', 'easy', ['+'], 1).terms).toBeUndefined()
  })
})

describe('equations with several operations', () => {
  /** Substitute x for the hidden number and evaluate the text with the independent evaluator */
  const solutions = (q: Question, maxX: number) => {
    const found: { whole: number[]; rational: number[] } = { whole: [], rational: [] }
    for (let x = 0; x <= maxX; x++) {
      const terms = q.terms!.map((v, i) => (i === q.unknownIndex ? x : v))
      const t = evaluateText(expressionText(terms, q.ops!))
      const equal = t.value.d === 1 && t.value.n === q.result
      if (equal) found.rational.push(x)
      if (equal && t.steps.every((s) => isWhole(s) && s.n >= 0)) found.whole.push(x)
    }
    return found
  }

  it('exactly one unknown, the equation is true, the answer is unique (over many seeds)', () => {
    for (const d of DIFFS) {
      for (const n of [2, 3] as const) {
        for (const ops of SUBSETS) {
          const range = expressionRange(d, ops, n)
          for (let seed = 0; seed < 40; seed++) {
            const q = generateEquationQuestion(d, ops, n, seededRng(seed * 13 + 1))
            const tag = `${label(d, n, ops)} seed ${seed}: ${expressionText(q.terms!, q.ops!, q.unknownIndex)} = ${q.result}`
            expect(q.kind, tag).toBe('equation')
            expect(q.terms, tag).toHaveLength(n + 1)
            expect(q.ops, tag).toHaveLength(n)
            expect(Number.isInteger(q.unknownIndex), tag).toBe(true)
            expect(q.unknownIndex!, tag).toBeGreaterThanOrEqual(0)
            expect(q.unknownIndex!, tag).toBeLessThanOrEqual(n)
            expect(q.correctAnswer, tag).toBe(q.terms![q.unknownIndex!])
            expect(isEquationValid(q), tag).toBe(true)
            /* the text has one hidden number and the others are real numbers */
            const text = expressionText(q.terms!, q.ops!, q.unknownIndex)
            expect(text.split(' ').filter((tok) => tok === 'a'), tag).toHaveLength(1)
            /* uniqueness: no other whole number (0..3x the range) makes it true, by whole steps or by any arithmetic */
            const sol = solutions(q, range * 3)
            expect(sol.whole, tag).toEqual([q.correctAnswer])
            expect(sol.rational, tag).toEqual([q.correctAnswer])
            /* options: 4 distinct, all at least 1, include the answer */
            expect(q.options, tag).toHaveLength(4)
            expect(new Set(q.options).size, tag).toBe(4)
            expect(q.options, tag).toContain(q.correctAnswer)
            expect(Math.min(...q.options), tag).toBeGreaterThanOrEqual(1)
            expect(q.result!, tag).toBeGreaterThanOrEqual(1)
          }
        }
      }
    }
  })

  it('the hidden number can be in any position (first, middle, last) and with any operation next to it', () => {
    for (const n of [2, 3] as const) {
      const positions = new Set<number>()
      const nextTo = new Set<string>()
      for (let seed = 0; seed < 600; seed++) {
        const q = generateEquationQuestion('hard', ['+', '-', '×', '÷'], n, seededRng(seed))
        positions.add(q.unknownIndex!)
        const i = q.unknownIndex!
        if (i > 0) nextTo.add(q.ops![i - 1])
        if (i < q.ops!.length) nextTo.add(q.ops![i])
      }
      expect([...positions].sort()).toEqual(Array.from({ length: n + 1 }, (_, i) => i))
      expect([...nextTo].sort()).toEqual(['+', '-', '×', '÷'].sort())
    }
  })

  it('isEquationValid sees through a wrong result for several operations too', () => {
    const q = generateEquationQuestion('easy', ['+', '-'], 2, seededRng(3))
    expect(isEquationValid(q)).toBe(true)
    expect(isEquationValid({ ...q, result: q.result! + 1 })).toBe(false)
  })

  it('one operation stays the equation game as it was (a op b = result, unknown "a" or "b")', () => {
    for (let seed = 0; seed < 100; seed++) {
      const q = generateEquationQuestion('medium', ['+', '-', '×', '÷'])
      expect(q.terms).toBeUndefined()
      expect(q.unknownIndex).toBeUndefined()
      expect(['a', 'b']).toContain(q.unknown)
      expect(isEquationValid(q)).toBe(true)
    }
  })
})
