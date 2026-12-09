/**
 * Worked examples: a freshly generated item shown ALREADY SOLVED, with the steps. Pure; the steps are language-free
 * (`key` + plain `params`, rendered by the UI from `studyPlan.step.<key>`). When the prompt holds a plain calculation
 * the steps are real (column addition / subtraction with the carry or borrow marked, partial products, the order of
 * operations one operation at a time, the inverse operation for a missing number). Anything else shows the right
 * answer, and the UI adds the skill's explanation frames.
 */
import type { Item, ItemResponse, VisualSpec } from '@/engine/types'
import { buildLogEntry } from '@/learner/evaluationLog'
import { apply, evaluate, extractExpression, formatNumber, isPlain, operands, type Op, type Tok } from './expr'

export interface WorkedStep {
  key: string
  params: Record<string, string | number>
}

/** A column calculation to draw: digit strings right-aligned, and where a carry (+) or a borrow (−) happens */
export interface WorkedColumn {
  op: '+' | '−'
  top: string[]
  bottom: string[]
  result: string[]
  /** per column (same length as `top`): 1 when this column hands a carry / borrow to the next one on the left */
  marks: number[]
}

export interface WorkedExample {
  itemId: string
  skillId: string
  prompt: string
  visual?: VisualSpec
  /** The right answer as text */
  answer: string
  /** The task with the answer written in (equation / fill-gap), when there is one */
  filled?: string
  steps: WorkedStep[]
  column?: WorkedColumn
}

const DUMMY: ItemResponse = { type: 'number-input', value: 0 }

/** The right answer of any item as plain text (same form as the evaluation log) */
export function correctTextOf(item: Item): string {
  return buildLogEntry(item, { itemId: item.id, correct: true, response: DUMMY, timeMs: 0 }, 0)?.correctText ?? ''
}

const digits = (n: number): string[] => [...String(Math.abs(Math.trunc(n)))]

/** Column addition of two whole numbers: steps from the ones, with carries */
function columnAdd(a: number, b: number): { steps: WorkedStep[]; column: WorkedColumn } {
  const w = Math.max(digits(a).length, digits(b).length)
  const x = digits(a).join('').padStart(w, '0')
  const y = digits(b).join('').padStart(w, '0')
  const steps: WorkedStep[] = []
  const result: string[] = Array(w).fill('')
  const marks: number[] = Array(w).fill(0)
  let carry = 0
  for (let i = w - 1; i >= 0; i--) {
    const place = w - 1 - i
    const da = Number(x[i])
    const db = Number(y[i])
    const sum = da + db + carry
    const write = sum % 10
    const out = sum >= 10 ? 1 : 0
    // columns beyond the shorter number with nothing carried are plain copies: no step for them
    if (place < Math.min(digits(a).length, digits(b).length) || carry || out) {
      steps.push({ key: `add${carry ? 'In' : ''}${out ? 'Carry' : ''}`, params: { place, a: da, b: db, sum, write } })
    }
    result[i] = String(write)
    marks[i] = out
    carry = out
  }
  if (carry) {
    result.unshift('1')
    steps.push({ key: 'addLast', params: {} })
  }
  const pad = result.length - w
  return {
    steps,
    column: {
      op: '+',
      top: [...Array(pad).fill(''), ...x.replace(/^0+(?=\d)/, (z) => ' '.repeat(z.length)).split('')],
      bottom: [...Array(pad).fill(''), ...y.replace(/^0+(?=\d)/, (z) => ' '.repeat(z.length)).split('')],
      result,
      marks: [...Array(pad).fill(0), ...marks],
    },
  }
}

/** Column subtraction (a >= b) with borrowing */
function columnSub(a: number, b: number): { steps: WorkedStep[]; column: WorkedColumn } {
  const w = digits(a).length
  const x = digits(a).join('')
  const y = digits(b).join('').padStart(w, '0')
  const steps: WorkedStep[] = []
  const result: string[] = Array(w).fill('')
  const marks: number[] = Array(w).fill(0)
  let borrow = 0
  for (let i = w - 1; i >= 0; i--) {
    const place = w - 1 - i
    const da = Number(x[i]) - borrow
    const db = Number(y[i])
    const out = da < db ? 1 : 0
    const res = da + (out ? 10 : 0) - db
    if (place < digits(b).length || borrow || out) {
      steps.push({ key: `sub${borrow ? 'In' : ''}${out ? 'Borrow' : ''}`, params: { place, a: Number(x[i]), reduced: da, ten: da + 10, b: db, res } })
    }
    result[i] = String(res)
    marks[i] = out
    borrow = out
  }
  const firstB = y.search(/[^0]/)
  const firstR = result.findIndex((r) => r !== '0')
  const keepR = firstR < 0 ? w - 1 : firstR
  return {
    steps,
    column: {
      op: '−',
      top: x.split(''),
      bottom: y.split('').map((c, i) => (i < (firstB < 0 ? w - 1 : firstB) ? ' ' : c)),
      result: result.map((c, i) => (i < keepR ? ' ' : c)),
      marks,
    },
  }
}

const calc = (a: number, op: Op, b: number, r: number) => `${formatNumber(a)} ${op} ${formatNumber(b)} = ${formatNumber(r)}`

/** One operation at a time, innermost parentheses first, × and : before + and −; the expression left after each step */
function reduceSteps(tokens: readonly Tok[]): WorkedStep[] {
  const steps: WorkedStep[] = []
  let t = [...tokens]
  const text = (x: readonly Tok[]) => x.map((v) => (typeof v === 'number' ? formatNumber(v) : v)).join(' ').replace(/\( /g, '(').replace(/ \)/g, ')')
  for (let guard = 0; guard < 20 && t.length > 1; guard++) {
    // the innermost parenthesised group, else everything
    let from = 0
    let to = t.length
    const close = t.indexOf(')')
    if (close >= 0) {
      from = t.lastIndexOf('(', close) + 1
      to = close
    }
    const group = t.slice(from, to)
    if (group.length === 1) {
      // "(5)" -> 5
      t = [...t.slice(0, from - 1), group[0], ...t.slice(to + 1)]
      continue
    }
    let k = group.findIndex((v) => v === '×' || v === ':')
    if (k < 0) k = group.findIndex((v) => v === '+' || v === '−')
    if (k < 1) break
    const a = group[k - 1] as number
    const b = group[k + 1] as number
    const op = group[k] as Op
    const r = Math.round(apply(op, a, b) * 1e9) / 1e9
    const next = [...t.slice(0, from + k - 1), r, ...t.slice(from + k + 2)]
    t = next
    steps.push({ key: 'ops', params: { calc: calc(a, op, b, r), rest: text(t) } })
  }
  return steps
}

function mulSteps(a: number, b: number): WorkedStep[] {
  if (b < 10 || !Number.isInteger(b) || !Number.isInteger(a)) return [{ key: 'mul', params: { calc: calc(a, '×', b, a * b) } }]
  const steps: WorkedStep[] = []
  const parts: number[] = []
  const ds = digits(b)
  ds.forEach((d, i) => {
    const place = ds.length - 1 - i
    if (d === '0') return
    const factor = Number(d) * 10 ** place
    steps.push({ key: 'mulPart', params: { calc: calc(a, '×', factor, a * factor) } })
    parts.push(a * factor)
  })
  if (parts.length > 1) steps.push({ key: 'mulSum', params: { parts: parts.map(formatNumber).join(' + '), total: formatNumber(a * b) } })
  return steps
}

/** The missing number of "a ? b = c" by the inverse operation */
function inverseStep(tokens: readonly Tok[], result: number): { step: WorkedStep; value: number } | undefined {
  if (tokens.length !== 3) return undefined
  const [l, op, r] = tokens
  if (typeof op === 'number' || op === '(' || op === ')' || op === '?') return undefined
  let value: number
  let how: string
  if (l === '?' && typeof r === 'number') {
    if (op === '+') [value, how] = [result - r, calc(result, '−', r, result - r)]
    else if (op === '−') [value, how] = [result + r, calc(result, '+', r, result + r)]
    else if (op === '×') [value, how] = [result / r, calc(result, ':', r, result / r)]
    else [value, how] = [result * r, calc(result, '×', r, result * r)]
  } else if (r === '?' && typeof l === 'number') {
    if (op === '+') [value, how] = [result - l, calc(result, '−', l, result - l)]
    else if (op === '−') [value, how] = [l - result, calc(l, '−', result, l - result)]
    else if (op === '×') [value, how] = [result / l, calc(result, ':', l, result / l)]
    else [value, how] = [l / result, calc(l, ':', result, l / result)]
  } else return undefined
  if (!Number.isFinite(value)) return undefined
  return { step: { key: 'inverse', params: { calc: how, op } }, value }
}

/** The item as a worked example (steps only when the prompt holds a calculation we can show) */
export function workedExample(item: Item): WorkedExample {
  const answer = correctTextOf(item)
  const prompt = item.prompt.ro
  const out: WorkedExample = { itemId: item.id, skillId: item.skillId, prompt, answer, steps: [], ...(item.visual ? { visual: item.visual } : {}) }
  const fillText = item.type === 'fill-gap' ? item.template.ro : undefined
  const expr = extractExpression(fillText ? `${prompt} ${fillText}` : prompt)
  if (fillText) out.filled = fillText.replace(/\{\{gap\}\}/g, answer)
  if (!expr) return out

  const t = expr.tokens
  // a missing number: the inverse operation
  if (expr.unknownInside && expr.result !== undefined) {
    const inv = inverseStep(t, expr.result)
    if (inv) out.steps.push(inv.step)
    return out
  }
  if (expr.unknownInside) return out

  if (item.type === 'true-false') {
    const real = evaluate(t)
    if (Number.isFinite(real)) out.steps.push(...(operands(t).length >= 3 ? reduceSteps(t) : []), { key: 'tfReal', params: { expr: t.map((v) => (typeof v === 'number' ? formatNumber(v) : v)).join(' '), real: formatNumber(real) } })
    return out
  }

  const [a, op, b] = t
  if (isPlain(t) && t.length === 3 && typeof a === 'number' && typeof b === 'number' && Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0) {
    if (op === '+' && a < 1_000_000 && b < 1_000_000) {
      const c = columnAdd(a, b)
      out.steps.push(...c.steps)
      out.column = c.column
    } else if (op === '−' && a >= b) {
      const c = columnSub(a, b)
      out.steps.push(...c.steps)
      out.column = c.column
    } else if (op === '×') out.steps.push(...mulSteps(a, b))
    else if (op === ':' && b !== 0 && a % b === 0) out.steps.push({ key: 'div', params: { calc: calc(b, '×', a / b, a), q: a / b, a, b } })
    return out
  }
  if (operands(t).length >= 3) out.steps.push(...reduceSteps(t))
  return out
}
