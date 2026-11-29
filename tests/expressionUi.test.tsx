import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import QuestionCard from '@/components/games/MathRace/QuestionCard'
import InteractiveQuestionPanel from '@/components/games/InteractiveGame/InteractiveQuestionPanel'
import type { Question } from '@/utils/types'
import { generateEquationQuestion, generateQuestion } from '@/services/gameEngine'
import { seededRng } from '@/services/mathExpression'

beforeAll(async () => {
  await i18n.changeLanguage('ro')
})
afterEach(cleanup)

const mathQ = (over: Partial<Question> = {}): Question => ({
  id: 'q', a: 7, b: 5, operation: '+', correctAnswer: 9, options: [9, 12, 8, 10], terms: [7, 5, 3], ops: ['+', '-'], ...over,
})

describe('questions with several operations on screen', () => {
  it('shows "7 + 5 − 3 = ?" with the real minus sign, as separate pieces that can wrap', () => {
    render(<QuestionCard question={mathQ()} questionNumber={1} totalQuestions={5} onAnswer={() => {}} />)
    const expr = screen.getByTestId('expression')
    expect(expr).toHaveTextContent('7+5−3=?')
    expect(expr.textContent).toContain('−')
    expect(expr.textContent).not.toContain('-')
    expect(expr.querySelector('p')!.className).toContain('flex-wrap')
    /* + and − only: the order of operations makes no difference, so no hint */
    expect(screen.queryByTestId('order-hint')).toBeNull()
  })

  it('adds the order-of-operations hint when × or ÷ meets + or −', () => {
    render(<QuestionCard question={mathQ({ terms: [2, 3, 4], ops: ['+', '×'], a: 2, b: 3, operation: '+', correctAnswer: 14 })} questionNumber={1} onAnswer={() => {}} />)
    expect(screen.getByTestId('expression')).toHaveTextContent('2+3×4=?')
    expect(screen.getByTestId('order-hint')).toHaveTextContent('Întâi × și ÷, apoi + și −')
  })

  it('a long expression (3 operations) uses a smaller size than two terms, and four answers stay tappable', () => {
    const q = mathQ({ terms: [12, 8, 25, 40], ops: ['×', '+', '-'], a: 12, b: 8, operation: '×', correctAnswer: 81 })
    render(<QuestionCard question={q} questionNumber={1} onAnswer={() => {}} />)
    expect(screen.getByTestId('expression').querySelector('p')!.className).toContain('text-3xl')
    expect(screen.getAllByRole('button')).toHaveLength(4)
  })

  it('an equation shows the hidden number as the box "a" wherever it is, and the result after "="', () => {
    const q: Question = {
      id: 'e', a: 18, b: 3, operation: '÷', correctAnswer: 3, options: [3, 2, 6, 9], kind: 'equation', unknown: 'b', result: 4,
      terms: [18, 3, 2], ops: ['÷', '-'], unknownIndex: 1,
    }
    render(<QuestionCard question={q} questionNumber={1} onAnswer={() => {}} />)
    const expr = screen.getByTestId('expression')
    expect(expr).toHaveTextContent('18÷a−2=4')
    expect(screen.getByLabelText('numărul necunoscut a')).toBeInTheDocument()
    expect(screen.getByText('Află valoarea lui a')).toBeInTheDocument()
    expect(screen.getByTestId('order-hint')).toBeInTheDocument()
  })

  it('works in the two-on-one-phone panel too', () => {
    render(<InteractiveQuestionPanel question={mathQ()} questionNumber={1} totalQuestions={5} onAnswer={() => {}} colorAccent="blue" />)
    expect(screen.getByTestId('expression')).toHaveTextContent('7+5−3=?')
    cleanup()
    const q = generateEquationQuestion('easy', ['+', '-'], 2, seededRng(4))
    render(<InteractiveQuestionPanel question={q} questionNumber={1} totalQuestions={5} onAnswer={() => {}} colorAccent="pink" />)
    expect(screen.getByLabelText('numărul necunoscut a')).toBeInTheDocument()
  })

  it('one operation looks as before, with the minus sign instead of a hyphen', () => {
    render(<QuestionCard question={{ id: 'q', a: 9, b: 4, operation: '-', correctAnswer: 5, options: [5, 4, 6, 3] }} questionNumber={1} onAnswer={() => {}} />)
    expect(screen.queryByTestId('expression')).toBeNull()
    expect(screen.getByText('9 − 4')).toBeInTheDocument()
    cleanup()
    const eq: Question = { id: 'e', a: 9, b: 4, operation: '-', correctAnswer: 9, options: [9, 8, 10, 7], kind: 'equation', unknown: 'a', result: 5 }
    render(<QuestionCard question={eq} questionNumber={1} onAnswer={() => {}} />)
    expect(screen.getByText('−')).toBeInTheDocument()
  })

  it('every generated multi-operation question renders with its own answer among the buttons', () => {
    for (let seed = 0; seed < 40; seed++) {
      const q = seed % 2 ? generateEquationQuestion('medium', ['+', '-', '×', '÷'], 3, seededRng(seed)) : generateQuestion('medium', ['+', '-', '×', '÷'], 3, seededRng(seed))
      const { unmount } = render(<QuestionCard question={q} questionNumber={1} onAnswer={() => {}} />)
      expect(screen.getByRole('button', { name: String(q.correctAnswer) })).toBeInTheDocument()
      unmount()
    }
  })
})
