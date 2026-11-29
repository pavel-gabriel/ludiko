import { describe, expect, it } from 'vitest'
import { buildGamePlan, planToGameState } from '@/services/gameState'
import { evaluateExpression } from '@/services/mathExpression'
import { toRoomSettings, defaultChoices, withGame } from '@/components/setup/setupModel'
import type { GameSettings } from '@/utils/types'

/** The host generates the questions once from the room settings: operationCount must reach the generator */
const settings = (over: Partial<GameSettings>): GameSettings => ({
  gameType: 'mathRace', gameMode: 'raceToFinish', difficulty: 'medium', operations: ['+', '-', '×'], rounds: 12, timePerRound: 15, ...over,
})

describe('game plan for Calcule / Ecuații with several operations', () => {
  it('3 operations: every question is a three-operation expression with the right answer', async () => {
    const plan = await buildGamePlan(settings({ operationCount: 3 }))
    expect(plan.kind).toBe('math')
    if (plan.kind !== 'math') return
    expect(plan.questions).toHaveLength(12)
    for (const q of plan.questions) {
      expect(q.ops).toHaveLength(3)
      expect(q.terms).toHaveLength(4)
      expect(evaluateExpression(q.terms!, q.ops!)!.value).toBe(q.correctAnswer)
      expect([...new Set(q.ops)].sort()).toEqual(['+', '-', '×'].sort())
    }
  })

  it('equations with 2 operations; a sprint makes a big enough pool', async () => {
    const eq = await buildGamePlan(settings({ gameType: 'equations', operationCount: 2 }))
    if (eq.kind !== 'math') throw new Error('math plan expected')
    for (const q of eq.questions) {
      expect(q.kind).toBe('equation')
      expect(q.terms).toHaveLength(3)
      expect(q.correctAnswer).toBe(q.terms![q.unknownIndex!])
    }
    const sprint = await buildGamePlan(settings({ gameMode: 'timedSprint', operationCount: 2 }))
    if (sprint.kind !== 'math') throw new Error('math plan expected')
    expect(sprint.questions.length).toBeGreaterThanOrEqual(100)
    expect(sprint.questions.every((q) => q.terms?.length === 3)).toBe(true)
  })

  it('no operationCount (every room made before) or 1 plays the original single-operation game', async () => {
    for (const s of [settings({}), settings({ operationCount: 1 })]) {
      const plan = await buildGamePlan(s)
      if (plan.kind !== 'math') throw new Error('math plan expected')
      expect(plan.questions.every((q) => q.terms === undefined && q.ops === undefined)).toBe(true)
    }
  })

  it('games without operations ignore the count; it never turns skills into expressions', async () => {
    const counting = await buildGamePlan(settings({ gameType: 'countingGame', operationCount: 3 }))
    if (counting.kind !== 'math') throw new Error('math plan expected')
    expect(counting.questions.every((q) => q.kind === 'counting' && q.terms === undefined)).toBe(true)
  })

  it('the stored game state keeps the expression (what every player of the room reads)', async () => {
    const plan = await buildGamePlan(settings({ operationCount: 2 }))
    const state = planToGameState(plan, ['p1', 'p2'])
    expect(JSON.parse(JSON.stringify(state)).questions).toEqual(state.questions)
    expect(state.questions!.every((q) => q.terms?.length === 3)).toBe(true)
  })

  it('wizard choices -> room settings -> plan, end to end', async () => {
    const id = { animal: 0, adjective: 0 }
    const c = { ...withGame('single', defaultChoices(id, id), 'mathRace'), operations: ['+', '-', '×'] as never, operationCount: 3 as const }
    const s = toRoomSettings('single', c)
    expect(s.operationCount).toBe(3)
    const plan = await buildGamePlan(s)
    if (plan.kind !== 'math') throw new Error('math plan expected')
    expect(plan.questions.every((q) => q.terms?.length === 4)).toBe(true)
  })
})
