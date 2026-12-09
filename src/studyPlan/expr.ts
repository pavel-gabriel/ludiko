/**
 * Tiny arithmetic reader for the study plan: finds the calculation written in an item's prompt ("Cât face 36 + 6?",
 * "104 − 36 : 3", "13 + 8 × 7 = 69", "{{gap}} − 616 = 384") and evaluates it with and without the order of
 * operations. Pure, no content registry. Whole and decimal numbers (Romanian "2,5"), thousands grouped with a
 * non-breaking space ("12 345").
 */

export type Op = '+' | '−' | '×' | ':'
export type Tok = number | Op | '(' | ')' | '?'

export interface Expression {
  /** The calculation side as tokens ('?' = the unknown) */
  tokens: Tok[]
  /** Number written on the other side of "=" (undefined: nothing, or the unknown) */
  result?: number
  /** The unknown is on the calculation side (e.g. "? + 7 = 15") */
  unknownInside: boolean
}

const GROUP = '\\u00a0\\u202f'
/** Characters a calculation is written with; anything else (letters, full stops, quotes) ends it */
const SPAN = new RegExp(`[\\d\\s${GROUP},+\\u2212×·:÷*/()=?-]+`, 'g')

/** "12 345", "−7", "2,5" -> number; NaN when it is not one */
export function parseNumber(s: string): number {
  const t = s.replace(new RegExp(`[\\s${GROUP}]`, 'g'), '').replace('−', '-').replace(',', '.')
  return /^[-+]?\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN
}

/** Every number in a text, in reading order (also "−7" and "12 345") */
export function numbersIn(text: string): number[] {
  const out: number[] = []
  const re = new RegExp(`(?<![\\w])[\\u2212-]?\\d{1,3}(?:[${GROUP}]\\d{3})+(?:,\\d+)?|[\\u2212-]?\\d+(?:,\\d+)?`, 'g')
  for (const m of text.matchAll(re)) {
    const n = parseNumber(m[0])
    if (Number.isFinite(n)) out.push(n)
  }
  return out
}


function tokenize(src: string): Tok[] | undefined {
  const s = src.replace(/\{\{gap\}\}|___|□|\?/g, ' ? ')
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (c === ' ' || c === ' ' || c === ' ') {
      i++
      continue
    }
    if (c === '?') {
      out.push('?')
      i++
      continue
    }
    if (c === '(' || c === ')') {
      out.push(c)
      i++
      continue
    }
    // operators; '-' and '÷' '·' '*' '/' are spellings of the same four
    const prev = out[out.length - 1]
    const afterValue = typeof prev === 'number' || prev === ')' || prev === '?'
    if (c === '+') out.push('+')
    else if ((c === '−' || c === '-') && afterValue) out.push('−')
    else if (c === '×' || c === '·' || c === '*') out.push('×')
    else if (c === '÷' || (c === ':' && (s[i - 1] === ' ' || s[i - 1] === ' '))) out.push(':')
    else if (c === '/' && (s[i - 1] === ' ' || s[i - 1] === ' ')) out.push(':')
    else if (/\d|−|-/.test(c)) {
      const m = new RegExp(`^[\\u2212-]?\\d{1,3}(?:[${GROUP}]\\d{3})+(?:,\\d+)?|^[\\u2212-]?\\d+(?:,\\d+)?`).exec(s.slice(i))
      if (!m) return undefined
      const n = parseNumber(m[0])
      if (!Number.isFinite(n)) return undefined
      out.push(n)
      i += m[0].length
      continue
    } else return undefined
    i++
  }
  return out
}

function valid(tokens: Tok[]): boolean {
  // number/? and operators must alternate (parentheses aside); at least one operator
  let depth = 0
  let expectValue = true
  let ops = 0
  for (const t of tokens) {
    if (t === '(') {
      if (!expectValue) return false
      depth++
    } else if (t === ')') {
      if (expectValue || depth === 0) return false
      depth--
    } else if (typeof t === 'number' || t === '?') {
      if (!expectValue) return false
      expectValue = false
    } else {
      if (expectValue) return false
      expectValue = true
      ops++
    }
  }
  return !expectValue && depth === 0 && ops > 0
}

/** Find the calculation in a text; undefined when the text holds none */
export function extractExpression(text: string): Expression | undefined {
  // powers, roots, percentages, angles, letters standing for numbers: not plain arithmetic, never guess
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ√π%°∠]|\d[a-zA-Z]|(?:^|[^\p{L}])[xyzXYZ](?![\p{L}])/u.test(text)) return undefined
  const src = text.replace(/\{\{gap\}\}|___|□/g, ' ? ').replace(/(?<=\p{L})\?/gu, ' ')
  const candidates = [...src.matchAll(SPAN)]
    .map((m) =>
      m[0]
        .replace(/^[^\d(?\u2212-]+/, '')
        .replace(/[^\d)?]+$/, '')
        // a closing question mark after a value is punctuation ("Cât face 4 + 1?"), not an unknown
        .replace(/(?<=[\d)])\s*\?$/, ''),
    )
    .filter((c) => /[+\u2212×·÷*/-]|\s:\s/.test(c) && /\d/.test(c))
  candidates.sort((a, b) => b.length - a.length)
  for (const span of candidates) {
    const sides = span.split('=')
    if (sides.length > 2) continue
    const toks = sides.map((s) => tokenize(s.trim()))
    const [lhs, rhs] = toks
    if (!lhs) continue
    if (sides.length === 2 && !rhs) continue
    const calc = rhs && valid(rhs) && !valid(lhs) ? rhs : lhs
    const other = calc === lhs ? rhs : lhs
    if (!valid(calc)) continue
    const result = other && other.length === 1 && typeof other[0] === 'number' ? other[0] : undefined
    return { tokens: calc, ...(result !== undefined ? { result } : {}), unknownInside: calc.includes('?') }
  }
  return undefined
}

const PREC: Record<Op, number> = { '+': 1, '−': 1, '×': 2, ':': 2 }

export function apply(op: Op, a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b
    case '−':
      return a - b
    case '×':
      return a * b
    case ':':
      return b === 0 ? Number.NaN : a / b
  }
}

const round = (n: number) => Math.round(n * 1e9) / 1e9

/** Evaluate with the order of operations and parentheses; NaN when it holds a '?' or is malformed */
export function evaluate(tokens: readonly Tok[], opts: { ignoreParens?: boolean } = {}): number {
  const toks = opts.ignoreParens ? tokens.filter((t) => t !== '(' && t !== ')') : tokens
  const values: number[] = []
  const ops: (Op | '(')[] = []
  const reduce = () => {
    const op = ops.pop() as Op
    const b = values.pop()
    const a = values.pop()
    if (a === undefined || b === undefined) return false
    values.push(apply(op, a, b))
    return true
  }
  for (const t of toks) {
    if (typeof t === 'number') values.push(t)
    else if (t === '?') return Number.NaN
    else if (t === '(') ops.push('(')
    else if (t === ')') {
      while (ops.length && ops[ops.length - 1] !== '(') if (!reduce()) return Number.NaN
      ops.pop()
    } else {
      while (ops.length && ops[ops.length - 1] !== '(' && PREC[ops[ops.length - 1] as Op] >= PREC[t]) if (!reduce()) return Number.NaN
      ops.push(t)
    }
  }
  while (ops.length) {
    if (ops[ops.length - 1] === '(') return Number.NaN
    if (!reduce()) return Number.NaN
  }
  return values.length === 1 ? round(values[0]) : Number.NaN
}

/** Evaluate strictly left to right (the "wrong order of operations" mistake); parentheses still apply when `keepParens` */
export function evaluateLeftToRight(tokens: readonly Tok[]): number {
  const toks = tokens.filter((t) => t !== '(' && t !== ')')
  let acc: number | undefined
  let op: Op | undefined
  for (const t of toks) {
    if (typeof t === 'number') {
      acc = acc === undefined || op === undefined ? t : apply(op, acc, t)
    } else if (t === '?') return Number.NaN
    else op = t as Op
  }
  return acc === undefined ? Number.NaN : round(acc)
}

/** The numbers (without '?') of a token list, in reading order */
export const operands = (tokens: readonly Tok[]): number[] => tokens.filter((t): t is number => typeof t === 'number')

/** A plain expression: n op n op n … (no parentheses, no unknown) */
export const isPlain = (tokens: readonly Tok[]): boolean => !tokens.some((t) => t === '(' || t === ')' || t === '?')

/** Writes a number the way the children's items do ("12 345", "2,5") */
export function formatNumber(n: number): string {
  const neg = n < 0 ? '−' : ''
  const [int, dec] = String(Math.abs(round(n))).split('.')
  const grouped = int.length < 5 ? int : int.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${neg}${grouped}${dec ? `,${dec}` : ''}`
}
