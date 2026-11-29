import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultChoices, toRoomSettings } from '../src/components/setup/setupModel'

/**
 * Rules cannot run here (no emulator in CI): pin that `settings.operationCount` (Calcule / Ecuații: operations per
 * expression) is validated strictly in database.rules.json (exactly 1, 2 or 3), that the rule really accepts and
 * refuses the right values, that unknown keys are still refused, and that every value the game writes passes it.
 * tests/rules/emulator-rules.mjs checks the same against the emulator (`npm run rules:test`).
 */
type Node = { [k: string]: unknown }
const text = readFileSync('database.rules.json', 'utf8')
const rules = JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, '')).rules as Node
const settings = ((rules.rooms as Node).$roomId as Node).settings as Node
const rule = (settings.operationCount as Node)['.validate'] as string

/** Run the rule's expression for a value (it only uses isNumber(), val(), ==, && and ||: plain JavaScript) */
const accepts = (value: unknown): boolean => {
  const newData = { isNumber: () => typeof value === 'number' && Number.isFinite(value), val: () => value }
  return Boolean(new Function('newData', `return (${rule})`)(newData))
}

describe('database.rules.json: operationCount', () => {
  it('is validated as a number that is exactly 1, 2 or 3 (no pattern, no range that lets 1.5 through)', () => {
    expect(rule).toContain('newData.isNumber()')
    expect(rule).toContain('newData.val() == 1')
    expect(rule).toContain('newData.val() == 2')
    expect(rule).toContain('newData.val() == 3')
    expect(rule).not.toContain('matches(')
    expect(rule).not.toContain('>=')
  })

  it('accepts 1, 2, 3 and refuses everything else', () => {
    for (const ok of [1, 2, 3]) expect(accepts(ok), String(ok)).toBe(true)
    for (const bad of [0, 4, -1, 1.5, 2.0000001, 10, 100, '2', '', null, undefined, true, false, [2], { a: 1 }, NaN, Infinity]) {
      expect(accepts(bad), String(bad)).toBe(false)
    }
  })

  it('unknown settings keys are still rejected and the other fields keep their rules', () => {
    expect(settings.$other).toEqual({ '.validate': false })
    expect(Object.keys(settings)).toEqual(expect.arrayContaining(['operations', 'rounds', 'timePerRound', 'shapeMode', 'skillIds']))
  })

  it('the emulator script checks it (valid counts pass; 0, 4, 1.5, a string and a negative are denied)', () => {
    const script = readFileSync('tests/rules/emulator-rules.mjs', 'utf8')
    expect(script).toContain('operationCount')
    expect(script).toMatch(/ok\('host creates a math room with 2 operations per expression'/)
    for (const name of ['0 operations', '4 operations', 'a fractional operation count', 'the operation count as a string', 'a negative operation count']) {
      expect(script).toContain(`deny('math room with ${name}`)
    }
  })
})

describe('operationCount in the room settings the wizard writes', () => {
  const id = { animal: 0, adjective: 0 }
  const calc = (over: object) => ({ ...defaultChoices(id, id), classic: true, ...over })

  it('is written only for 2 and 3, on Calcule and Ecuații, and always passes the rule', () => {
    for (const classicType of ['mathRace', 'equations'] as const) {
      for (const operationCount of [1, 2, 3] as const) {
        const s = toRoomSettings('room', calc({ classicType, operationCount }) as never)
        if (operationCount === 1) expect(s).not.toHaveProperty('operationCount')
        else {
          expect(s.operationCount).toBe(operationCount)
          expect(accepts(s.operationCount)).toBe(true)
        }
      }
    }
  })

  it('a room never carries a count the rules would refuse, whatever the choices say', () => {
    for (const operationCount of [0, 4, -2, 1.5, NaN, '3', undefined, null]) {
      const s = toRoomSettings('room', calc({ operationCount }) as never)
      expect(s).not.toHaveProperty('operationCount')
    }
  })

  it('the rest of the settings still only has keys the rules know', () => {
    const known = new Set(Object.keys(settings).filter((k) => !k.startsWith('$')))
    for (const classicType of ['mathRace', 'equations', 'countingGame', 'numberSequence', 'shapeMatch'] as const) {
      for (const mode of ['race', 'sprint'] as const) {
        const s = toRoomSettings('room', calc({ classicType, mode, operationCount: 3 }) as never)
        for (const key of Object.keys(s)) expect(known.has(key), `${classicType}: ${key}`).toBe(true)
      }
    }
  })
})
