import { describe, expect, it } from 'vitest'
import { diagnose, stripDiacritics } from '@/studyPlan/diagnose'
import { evaluate, evaluateLeftToRight, extractExpression, numbersIn, parseNumber } from '@/studyPlan/expr'

const num = (prompt: string, answerText: string, correctText: string, type = 'number-input') => diagnose({ type, prompt, answerText, correctText })

describe('expression reader', () => {
  it('reads numbers with Romanian grouping and decimals', () => {
    expect(parseNumber('12 345')).toBe(12345)
    expect(parseNumber('2,5')).toBe(2.5)
    expect(parseNumber('−7')).toBe(-7)
    expect(parseNumber('abc')).toBeNaN()
    expect(numbersIn('Radu are 12 biscuiți și 150 740 de lei')).toEqual([12, 150740])
  })
  it('finds the calculation in a prompt', () => {
    expect(extractExpression('Cât face 36 + 6?')?.tokens).toEqual([36, '+', 6])
    expect(extractExpression('Calculează: 104 − 36 : 3')?.tokens).toEqual([104, '−', 36, ':', 3])
    expect(extractExpression('Completează cu numărul care lipsește. 67 + 7 = ___')?.tokens).toEqual([67, '+', 7])
    const gap = extractExpression('Completează cu numărul care lipsește. {{gap}} − 616 = 384')
    expect(gap?.unknownInside).toBe(true)
    expect(gap?.result).toBe(384)
    expect(extractExpression('Adevărat sau fals: 13 + 8 × 7 = 69')?.result).toBe(69)
    expect(extractExpression('Cât face (23 − 5) × 3?')?.tokens).toEqual(['(', 23, '−', 5, ')', '×', 3])
  })
  it('never guesses on powers, fractions, letters or plain text', () => {
    expect(extractExpression('Calculează: 4 + 5² · 3')).toBeUndefined()
    expect(extractExpression('Adevărat sau fals: 1/2 − 1/6 = 1/3')).toBeUndefined()
    expect(extractExpression('Rezolvă ecuația 5x − 8 = −7')).toBeUndefined()
    expect(extractExpression('Ce număr vine imediat după 5?')).toBeUndefined()
    expect(extractExpression('Care ceas arată 3:30?')).toBeUndefined()
  })
  it('evaluates with and without the order of operations', () => {
    const toks = extractExpression('13 + 8 × 7')!.tokens
    expect(evaluate(toks)).toBe(69)
    expect(evaluateLeftToRight(toks)).toBe(147)
    const par = extractExpression('(23 − 5) × 3')!.tokens
    expect(evaluate(par)).toBe(54)
    expect(evaluate(par, { ignoreParens: true })).toBe(8)
  })
})

describe('diagnose: number answers', () => {
  it('order of operations (left to right)', () => {
    // 13 + 8 × 7: working left to right gives 147, the order of operations gives 69
    expect(num('Calculează: 13 + 8 × 7', '147', '69').kind).toBe('order-of-ops')
    expect(num('Calculează: 20 − 12 : 4', '2', '17').kind).toBe('order-of-ops')
  })
  it('ignored parentheses', () => {
    const d = num('Cât face (23 − 5) × 3?', '8', '54', 'choice')
    expect(d.kind).toBe('parens-ignored')
    expect(d.params.expr).toBe('(23 − 5) × 3')
  })
  it('wrong operation: added instead of subtracted', () => {
    const d = num('Cât face 12 − 5?', '17', '7', 'choice')
    expect(d).toMatchObject({ kind: 'wrong-op', params: { did: '+', should: '−', a: '12', b: '5' } })
  })
  it('wrong operation: subtracted instead of added; multiplied instead of added', () => {
    expect(num('Cât face 8 + 9?', '1', '17', 'choice').params).toMatchObject({ did: '−', should: '+' })
    expect(num('Cât face 6 + 7?', '42', '13').params).toMatchObject({ did: '×', should: '+' })
  })
  it('wrong operation in a missing-number equation', () => {
    const d = num('Completează cu numărul care lipsește. ___ + 7 = 15', '22', '8', 'fill-gap')
    expect(d).toMatchObject({ kind: 'wrong-op', params: { did: '+' } })
  })
  it('wrong operation in a word problem', () => {
    const d = num('Într-o cutie sunt 15 mingi. Radu ia 2 mingi din cutie. Câte mingi mai sunt în cutie?', '17', '13', 'choice')
    expect(d).toMatchObject({ kind: 'wrong-op', params: { did: '+', a: '15', b: '2' } })
  })
  it('the answer repeats a number of the task', () => {
    expect(num('Cât face 9 − 4?', '9', '5', 'choice').kind).toBe('echo-operand')
    expect(num('Cât face 64 − 24?', '64', '40', 'choice').kind).toBe('echo-operand')
  })
  it('forgotten carry (less by 10) and forgotten borrow (more by 10)', () => {
    expect(num('Cât face 36 + 6?', '32', '42', 'choice')).toMatchObject({ kind: 'carry', params: { place: 'zeci' } })
    expect(num('Cât face 458 + 267?', '625', '725', 'choice')).toMatchObject({ kind: 'carry', params: { place: 'sute' } })
    expect(num('Cât face 52 − 28?', '34', '24', 'choice').kind).toBe('borrow')
    expect(num('Cât face 658 − 78?', '680', '580', 'choice')).toMatchObject({ kind: 'borrow', params: { place: 'sute' } })
  })
  it('off by a place in other operations', () => {
    expect(num('Cât face 4 × 25?', '90', '100')).toMatchObject({ kind: 'off-by-place', params: { more: 0 } })
    expect(num('Cât face 4 × 25?', '1000', '100')).toMatchObject({ kind: 'zeros', params: { more: 1 } })
    expect(num('Cât face 5 × 20?', '10', '100')).toMatchObject({ kind: 'zeros', params: { more: 0 } })
  })
  it('smaller digit from the bigger one in each column', () => {
    // 52 − 28: 5−2=3, 8−2=6 -> 36? columns are 5,2 and 2,8 -> |5-2|=3, |2-8|=6 => 36
    const d = num('Cât face 52 − 28?', '36', '24')
    expect(d.kind).toBe('column-swap')
  })
  it('two digits swapped', () => {
    expect(num('Scrie cu cifre: patruzeci și trei.', '34', '43').kind).toBe('swapped-digits')
    expect(num('Cât face 17 + 15?', '23', '32').kind).toBe('swapped-digits')
  })
  it('off by one, in both directions', () => {
    expect(num('Cât face 4 + 4?', '9', '8', 'choice')).toMatchObject({ kind: 'off-by-one', params: { more: 1 } })
    expect(num('Cât face 4 + 4?', '7', '8', 'choice')).toMatchObject({ kind: 'off-by-one', params: { more: 0 } })
    expect(num('Ce număr vine imediat după 5?', '5', '6', 'choice').kind).toBe('off-by-one')
  })
  it('one step off in the times table', () => {
    expect(num('Cât face 7 × 8?', '63', '56', 'choice')).toMatchObject({ kind: 'table-step', params: { n: 7 } })
    expect(num('Completează cu numărul care lipsește. 6 × 9 = ___', '48', '54', 'fill-gap')).toMatchObject({ kind: 'table-step', params: { n: 6 } })
  })
  it('the remainder in a division with remainder', () => {
    expect(num('Cât este câtul și restul? 55 : 8, cu rest', '7', '6')).toMatchObject({ kind: 'remainder' })
  })
  it('the opposite sign', () => {
    expect(num('Care este rezultatul?', '−12', '12', 'choice').kind).toBe('sign')
  })
  it('an unrelated number: say it kindly, no made-up reason', () => {
    expect(num('Cât face 13 × 17?', '300', '221', 'choice').kind).toBe('number-other')
  })
  it('handles big numbers with grouping', () => {
    expect(num('Completează cu numărul care lipsește. 174 393 + 21 249 = {{gap}}', '185642', '195642', 'fill-gap')).toMatchObject({ kind: 'carry', params: { place: 'zeci de mii' } })
    expect(num('Cât face 6746 × 8?', '53900', '53968').kind).toBe('number-other')
  })
})

describe('diagnose: true / false', () => {
  it('a wrong sum that was accepted', () => {
    const d = diagnose({ type: 'true-false', prompt: 'Adevărat sau fals: 657 + 2 = 1659', answerText: 'Adevărat', correctText: 'Fals' })
    expect(d).toMatchObject({ kind: 'tf-math-false', params: { expr: '657 + 2', real: '659', claimed: '1 659'.replace(' ', '') } })
  })
  it('the order of operations in a statement', () => {
    const d = diagnose({ type: 'true-false', prompt: 'Adevărat sau fals: 13 + 8 × 7 = 147', answerText: 'Adevărat', correctText: 'Fals' })
    expect(d.kind).toBe('order-of-ops')
  })
  it('a right statement that was rejected', () => {
    const d = diagnose({ type: 'true-false', prompt: 'Adevărat sau fals: 13 + 8 × 7 = 69', answerText: 'Fals', correctText: 'Adevărat' })
    expect(d).toMatchObject({ kind: 'tf-math-true', params: { real: '69' } })
  })
  it('a statement without a calculation', () => {
    expect(diagnose({ type: 'true-false', prompt: 'Adevărat sau fals: 14 este număr prim.', answerText: 'Adevărat', correctText: 'Fals' }).kind).toBe('tf-said-true')
    expect(diagnose({ type: 'true-false', prompt: 'Adevărat sau fals: 13 este număr prim.', answerText: 'Fals', correctText: 'Adevărat' }).kind).toBe('tf-said-false')
  })
})

describe('diagnose: choices and words', () => {
  it('a non-numeric choice names both answers', () => {
    const d = diagnose({ type: 'choice', prompt: 'Ce fel de unghi este?', options: ['alungit', 'drept'], answerText: 'drept', correctText: 'obtuz' })
    expect(d).toMatchObject({ kind: 'chosen', params: { ans: 'drept', cor: 'obtuz' } })
  })
  it('picture and listening choices too', () => {
    expect(diagnose({ type: 'picture-choice', prompt: 'x', answerText: 'ceas: 3:00', correctText: 'ceas: 3:30' }).kind).toBe('chosen')
    expect(diagnose({ type: 'hotspot', prompt: 'x', answerText: 'inima', correctText: 'plămânii' }).kind).toBe('chosen')
  })
  it('missing diacritics', () => {
    expect(stripDiacritics('Țară și mâță')).toBe('Tara si mata')
    expect(diagnose({ type: 'fill-gap', prompt: 'Scrie cuvântul: ___', answerText: 'mama sa', correctText: 'mama sa' }).kind).toBe('diacritics')
    expect(diagnose({ type: 'fill-gap', prompt: 'x', answerText: 'padure', correctText: 'pădure' }).kind).toBe('diacritics')
  })
  it('a small spelling slip', () => {
    expect(diagnose({ type: 'fill-gap', prompt: 'x', answerText: 'pădurie', correctText: 'pădure' }).kind).toBe('spelling')
    expect(diagnose({ type: 'fill-gap', prompt: 'x', answerText: 'gol', correctText: 'plin' }).kind).toBe('text-other')
  })
  it('no answer', () => {
    expect(diagnose({ type: 'number-input', prompt: 'x', answerText: '  ', correctText: '4' }).kind).toBe('no-answer')
  })
})

describe('diagnose: order, sort, match, reading', () => {
  it('swapped neighbours', () => {
    const d = diagnose({ type: 'order', prompt: 'x', answerText: 'A → C → B → D', correctText: 'A → B → C → D' })
    expect(d).toMatchObject({ kind: 'order-swap', params: { first: 'C', second: 'B' } })
  })
  it('everything reversed (ascending vs descending)', () => {
    expect(diagnose({ type: 'order', prompt: 'x', answerText: '9 → 5 → 2', correctText: '2 → 5 → 9' }).kind).toBe('order-reversed')
  })
  it('which positions were wrong', () => {
    const d = diagnose({ type: 'order', prompt: 'x', answerText: 'B → C → A → D', correctText: 'A → B → C → D' })
    expect(d).toMatchObject({ kind: 'order-positions', params: { positions: '1, 2, 3' } })
  })
  it('sort: which cards went to the wrong group', () => {
    const d = diagnose({
      type: 'sort',
      prompt: 'x',
      answerText: 'măr → fructe; morcov → fructe; pară → fructe',
      correctText: 'măr → fructe; morcov → legume; pară → fructe',
    })
    expect(d).toMatchObject({ kind: 'sort', params: { items: 'morcov', n: 1 } })
  })
  it('match: which pairs were wrong', () => {
    const d = diagnose({ type: 'match', prompt: 'x', answerText: 'a = 1; b = 3; c = 2', correctText: 'a = 1; b = 2; c = 3' })
    expect(d).toMatchObject({ kind: 'match', params: { n: 2 } })
  })
  it('reading questions: which ones', () => {
    const d = diagnose({ type: 'read-and-answer', prompt: 'x', answerText: 'Adevărat | roșu | Fals', correctText: 'Adevărat | verde | Fals' })
    expect(d).toMatchObject({ kind: 'reading', params: { parts: '2' } })
  })
  it('an order answer that cannot be compared falls back', () => {
    expect(diagnose({ type: 'order', prompt: 'x', answerText: 'A → B', correctText: 'A → B → C' }).kind).toBe('fallback')
  })
})

describe('diagnose: always returns the answers and never throws', () => {
  it('weird input', () => {
    for (const type of ['choice', 'number-input', 'fill-gap', 'true-false', 'order', 'sort', 'match', 'read-and-answer', 'zzz']) {
      const d = diagnose({ type, prompt: '', answerText: '???', correctText: '' })
      expect(typeof d.kind).toBe('string')
      expect(d.params.ans).toBeDefined()
    }
  })
})
