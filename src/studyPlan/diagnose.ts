/**
 * "De ce?": a short, kind guess at WHY an answer was wrong, from what the child answered and the right answer.
 * Pure and language-free: it returns a `kind` plus parameters; the UI turns it into a sentence (`studyPlan.why.<kind>`
 * in the lazy i18n bundle). It works on the compact text form of an answered item (the evaluation log entry), so a
 * stored plan can be diagnosed again later without the item.
 *
 * Rules, in order (the first that fits wins; never blames the child):
 *  number answers (typed or chosen), reading the calculation from the prompt when there is one
 *    - order of operations: the answer is what you get working left to right (or ignoring the parentheses)
 *    - wrong operation: the answer is what another operation gives on two numbers of the task (+ − × :)
 *    - the answer is one of the numbers of the task
 *    - carry / borrow: off by 10, 100, ... in an addition (less) or subtraction (more); other places: off by a place
 *    - column subtraction "smaller from bigger" in each column (borrowing forgotten)
 *    - two digits swapped
 *    - off by one
 *    - one step off in the times table
 *    - remainder ignored in a division with remainder
 *    - the opposite sign
 *  true / false: a calculation that was wrong (or right) with the real value; order of operations when it fits
 *  choice / hotspot / listen: the chosen option and the right one (the UI adds the skill's explanation)
 *  typed words: missing Romanian diacritics, a small spelling slip
 *  order: swapped neighbours, everything reversed, which positions were wrong
 *  sort / match / reading: which cards, pairs or questions were wrong
 *  anything else: "you haven't practised this enough yet"
 * The items carry no per-distractor misconception metadata (content/items, engine/types.ts), so there is none to use.
 */
import {
  evaluate,
  evaluateLeftToRight,
  extractExpression,
  formatNumber,
  isPlain,
  numbersIn,
  operands,
  parseNumber,
  type Op,
  type Tok,
} from './expr'
import type { StudyAnswer } from './types'

export type DiagnosisKind =
  | 'no-answer'
  | 'order-of-ops'
  | 'parens-ignored'
  | 'wrong-op'
  | 'echo-operand'
  | 'carry'
  | 'borrow'
  | 'off-by-place'
  | 'zeros'
  | 'column-swap'
  | 'swapped-digits'
  | 'off-by-one'
  | 'table-step'
  | 'remainder'
  | 'sign'
  | 'number-other'
  | 'tf-math-false'
  | 'tf-math-true'
  | 'tf-said-true'
  | 'tf-said-false'
  | 'chosen'
  | 'diacritics'
  | 'spelling'
  | 'text-other'
  | 'order-swap'
  | 'order-reversed'
  | 'order-positions'
  | 'sort'
  | 'match'
  | 'reading'
  | 'fallback'

export interface Diagnosis {
  kind: DiagnosisKind
  /**
   * Short plain values for the sentence. Always `ans` and `cor` (what the child answered / the right answer);
   * `did` / `should` hold an operation symbol (+ − × :).
   */
  params: Record<string, string | number>
}

type Input = Pick<StudyAnswer, 'type' | 'prompt' | 'correctText' | 'answerText'> & { options?: string[] }

const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

const make = (kind: DiagnosisKind, ans: string, cor: string, extra: Record<string, string | number> = {}): Diagnosis => ({
  kind,
  params: { ans: clip(ans), cor: clip(cor), ...extra },
})

/** Render tokens the way a child reads them: "13 + 8 × 7" */
export function renderExpression(tokens: readonly Tok[]): string {
  return tokens
    .map((t) => (typeof t === 'number' ? formatNumber(t) : t))
    .join(' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')')
}

export const stripDiacritics = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[șş]/g, 's').replace(/[țţ]/g, 't')

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = up
    }
  }
  return prev[b.length]
}

const PLACE_NAMES = ['unități', 'zeci', 'sute', 'mii', 'zeci de mii', 'sute de mii', 'milioane']

/** 10^k (k >= 1) when `n` is exactly that, else 0 */
function powerOfTenPlace(n: number): number {
  const a = Math.abs(n)
  for (let k = 1; k <= 6; k++) if (a === 10 ** k) return k
  return 0
}

/** Two digits of `a` swapped gives `b` (same length, a != b) */
function isSwap(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) return false
  const x = String(a)
  const y = String(b)
  if (x.length !== y.length || x.length < 2) return false
  const at = [...x].map((c, i) => (c !== y[i] ? i : -1)).filter((i) => i >= 0)
  return at.length === 2 && x[at[0]] === y[at[1]] && x[at[1]] === y[at[0]]
}

/** Column subtraction where each column takes the smaller digit from the bigger one (no borrowing) */
function columnSwapResult(a: number, b: number): number | undefined {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < b || b < 0) return undefined
  const x = String(a)
  const y = String(b).padStart(x.length, '0')
  let out = ''
  for (let i = 0; i < x.length; i++) out += Math.abs(Number(x[i]) - Number(y[i]))
  return Number(out)
}

/** What the four operations give on two numbers (order-free for − and :), skipping trivial identities */
function pairValues(x: number, y: number): { op: Op; value: number }[] {
  const out: { op: Op; value: number }[] = []
  if (x !== 0 && y !== 0) out.push({ op: '+', value: x + y })
  out.push({ op: '−', value: Math.abs(x - y) })
  if (x !== 0 && y !== 0 && x !== 1 && y !== 1) out.push({ op: '×', value: x * y })
  const hi = Math.max(x, y)
  const lo = Math.min(x, y)
  if (lo > 1 && hi % lo === 0) out.push({ op: ':', value: hi / lo })
  return out
}

function diagnoseNumber(a: Input, ans: number, cor: number): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  const expr = extractExpression(a.prompt)
  const tokens = expr?.tokens
  const nums = expr ? [...operands(expr.tokens), ...(expr.result !== undefined ? [expr.result] : [])] : numbersIn(a.prompt)
  const diff = ans - cor

  // 1. order of operations / parentheses (a calculation with three or more numbers)
  if (expr && tokens && !expr.unknownInside && operands(tokens).length >= 3) {
    const leftToRight = evaluateLeftToRight(tokens)
    if (leftToRight === ans && leftToRight !== cor) return make('order-of-ops', A, C, { expr: renderExpression(tokens) })
    if (tokens.includes('(') && evaluate(tokens, { ignoreParens: true }) === ans) return make('parens-ignored', A, C, { expr: renderExpression(tokens) })
  }

  // 2. wrong operation: the answer is what another operation gives on two numbers of the task
  if (nums.length >= 2 && nums.length <= 4) {
    for (let i = 0; i < nums.length; i++) {
      for (let j = i + 1; j < nums.length; j++) {
        const [x, y] = [nums[i], nums[j]]
        const did = pairValues(x, y).find((p) => p.value === ans)
        if (!did) continue
        const should = pairValues(x, y).find((p) => p.value === cor && p.op !== did.op)
        // a plain "x op y" task: the right operation is the written one
        const written = expr && isPlain(expr.tokens) && operands(expr.tokens).length === 2 ? (expr.tokens[1] as Op) : undefined
        if (written && did.op === written) continue
        if (written || should) return make('wrong-op', A, C, { did: did.op, should: written ?? should!.op, a: formatNumber(x), b: formatNumber(y) })
      }
    }
  }

  // 3. the answer repeats a number of the task
  if (nums.includes(ans) && Math.abs(diff) !== 1) return make('echo-operand', A, C, { n: formatNumber(ans) })

  // 4. carry / borrow and other off-by-a-place slips
  const place = powerOfTenPlace(diff)
  if (place > 0) {
    const op = tokens && isPlain(tokens) && operands(tokens).length === 2 ? (tokens[1] as Op) : undefined
    const placeName = PLACE_NAMES[place] ?? ''
    if (op === '+' && diff < 0) return make('carry', A, C, { place: placeName })
    if (op === '−' && diff > 0) return make('borrow', A, C, { place: placeName })
    return make('off-by-place', A, C, { place: placeName, more: diff > 0 ? 1 : 0 })
  }


  // 4b. a zero too many or too few (a power of ten between the two answers)
  if (cor !== 0 && ans !== 0 && Number.isInteger(Math.log10(Math.abs(ans / cor))) && ans / cor > 0) {
    return make('zeros', A, C, { more: Math.abs(ans) > Math.abs(cor) ? 1 : 0 })
  }

  // 5. column subtraction: the smaller digit taken from the bigger one in each column
  if (tokens && isPlain(tokens) && operands(tokens).length === 2 && tokens[1] === '−') {
    const swapped = columnSwapResult(tokens[0] as number, tokens[2] as number)
    if (swapped !== undefined && swapped === ans && swapped !== cor) return make('column-swap', A, C)
  }

  // 5b. division with a remainder: only the whole part (or only the remainder) was given
  if (tokens && isPlain(tokens) && operands(tokens).length === 2 && tokens[1] === ':' && /\brest\b/i.test(a.prompt)) {
    const [x, y] = operands(tokens)
    if (y !== 0 && (ans === Math.floor(x / y) || ans === Math.ceil(x / y))) return make('remainder', A, C)
  }

  // 6. two digits swapped
  if (isSwap(cor, ans)) return make('swapped-digits', A, C)

  // 7. off by one
  if (Math.abs(diff) === 1) return make('off-by-one', A, C, { more: diff > 0 ? 1 : 0 })

  // 8. one step off in the times table
  if (tokens && isPlain(tokens) && operands(tokens).length === 2 && tokens[1] === '×') {
    const [x, y] = operands(tokens)
    if (Math.abs(diff) === x) return make('table-step', A, C, { n: x, other: y })
    if (Math.abs(diff) === y) return make('table-step', A, C, { n: y, other: x })
  }

  // 10. the opposite sign
  if (cor !== 0 && ans === -cor) return make('sign', A, C)

  return make('number-other', A, C)
}

function diagnoseTrueFalse(a: Input): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  const saidTrue = /adevărat/i.test(A)
  const expr = extractExpression(a.prompt)
  if (expr && expr.result !== undefined && !expr.unknownInside) {
    const real = evaluate(expr.tokens)
    if (Number.isFinite(real)) {
      const text = renderExpression(expr.tokens)
      if (saidTrue) {
        const leftToRight = evaluateLeftToRight(expr.tokens)
        if (operands(expr.tokens).length >= 3 && leftToRight === expr.result && leftToRight !== real) return make('order-of-ops', A, C, { expr: text })
        return make('tf-math-false', A, C, { expr: text, real: formatNumber(real), claimed: formatNumber(expr.result) })
      }
      return make('tf-math-true', A, C, { expr: text, real: formatNumber(real) })
    }
  }
  return make(saidTrue ? 'tf-said-true' : 'tf-said-false', A, C)
}

const split = (s: string, sep: string) => s.split(sep).map((x) => x.trim())

function diagnoseOrder(a: Input): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  const got = split(A, '→')
  const want = split(C, '→')
  if (got.length !== want.length || got.length < 2) return make('fallback', A, C)
  const wrong = got.map((g, i) => (g !== want[i] ? i : -1)).filter((i) => i >= 0)
  if (wrong.length === 0) return make('fallback', A, C)
  if ([...got].reverse().join('|') === want.join('|')) return make('order-reversed', A, C)
  if (wrong.length === 2 && wrong[1] - wrong[0] === 1) return make('order-swap', A, C, { first: got[wrong[0]], second: got[wrong[1]] })
  return make('order-positions', A, C, { positions: wrong.map((i) => i + 1).join(', ') })
}

function diagnoseList(a: Input, sep: string, kind: 'sort' | 'match'): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  const right = new Set(split(C, sep))
  const wrong = split(A, sep).filter((e) => e && !right.has(e))
  if (wrong.length === 0) return make('fallback', A, C)
  const names = wrong.slice(0, 2).map((e) => e.split(/ → | = /)[0])
  return make(kind, A, C, { items: names.join(', '), n: wrong.length })
}

function diagnoseReading(a: Input): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  const got = split(A, '|')
  const want = split(C, '|')
  const wrong = want.map((w, i) => (got[i] !== w ? i + 1 : 0)).filter(Boolean)
  return wrong.length ? make('reading', A, C, { parts: wrong.join(', ') }) : make('fallback', A, C)
}

/** Why was this answer wrong? A kind guess from the answer text (see the rules at the top of the file). */
export function diagnose(a: Input): Diagnosis {
  const A = a.answerText.trim()
  const C = a.correctText.trim()
  if (!A) return make('no-answer', A, C)
  switch (a.type) {
    case 'order':
      return diagnoseOrder(a)
    case 'sort':
      return diagnoseList(a, ';', 'sort')
    case 'match':
      return diagnoseList(a, ';', 'match')
    case 'read-and-answer':
      return diagnoseReading(a)
    case 'true-false':
      return diagnoseTrueFalse(a)
  }
  const ans = parseNumber(A)
  const cor = parseNumber(C)
  if (Number.isFinite(ans) && Number.isFinite(cor)) return diagnoseNumber(a, ans, cor)
  if (a.type === 'fill-gap' || a.type === 'number-input') {
    if (stripDiacritics(A).toLowerCase() === stripDiacritics(C).toLowerCase()) return make('diacritics', A, C)
    if (C.length >= 4 && levenshtein(A.toLowerCase(), C.toLowerCase()) <= (C.length >= 7 ? 2 : 1)) return make('spelling', A, C)
    return make('text-other', A, C)
  }
  if (a.type === 'choice' || a.type === 'picture-choice' || a.type === 'listen-and-answer' || a.type === 'hotspot') return make('chosen', A, C)
  return make('fallback', A, C)
}

/** Skills whose wrong answers are all "no idea" style (nothing specific could be said) */
export const isGenericDiagnosis = (d: Diagnosis): boolean => d.kind === 'fallback' || d.kind === 'no-answer' || d.kind === 'number-other' || d.kind === 'text-other' || d.kind === 'chosen'

