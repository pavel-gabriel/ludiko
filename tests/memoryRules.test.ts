import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MEMORY_SET_IDS, MEMORY_VARIANTS } from '../src/memory/catalog'
import { toRoomSettings, defaultChoices, withVariant, withMode, roundsLimits } from '../src/components/setup/setupModel'

/**
 * Rules cannot run here (no emulator in CI): pin that the settings fields memory adds are validated strictly
 * in database.rules.json, with exactly the ids the game code knows (a new theme must be added to both).
 */
type Node = { [k: string]: unknown }
const text = readFileSync('database.rules.json', 'utf8')
const rules = JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, '')).rules as Node
const settings = ((rules.rooms as Node).$roomId as Node).settings as Node
const validate = (key: string) => (settings[key] as Node)['.validate'] as string
const quoted = (rule: string) => [...rule.matchAll(/== '([a-z]+)'/g)].map((m) => m[1])

describe('database.rules.json: memory settings', () => {
  it('memoryTheme is an exact list of the theme and partner-set ids of the game', () => {
    const rule = validate('memoryTheme')
    expect(rule).toContain('newData.isString()')
    expect(quoted(rule).sort()).toEqual([...MEMORY_SET_IDS].sort())
    expect(rule).not.toContain('matches(')
  })

  it('memoryVariant is an exact list of the variants', () => {
    const rule = validate('memoryVariant')
    expect(rule).toContain('newData.isString()')
    expect(quoted(rule).sort()).toEqual([...MEMORY_VARIANTS].sort())
  })

  it('memoryNames is a boolean', () => {
    expect(validate('memoryNames')).toBe('newData.isBoolean()')
  })

  it('unknown settings keys are still rejected', () => {
    expect(settings.$other).toEqual({ '.validate': false })
  })

  it('the emulator script checks the new fields (valid theme/variant/names pass, bad ones are denied)', () => {
    const script = readFileSync('tests/rules/emulator-rules.mjs', 'utf8')
    expect(script).toContain('memoryTheme')
    expect(script).toContain('memoryVariant')
    expect(script).toContain('memoryNames')
    expect(script).toMatch(/deny\('memory room with an unknown theme'/)
  })
})

describe('memory settings that reach the rules', () => {
  const id = { animal: 0, adjective: 0 }
  const base = () => ({ ...defaultChoices(id, id), mode: 'memory' as const })

  it('only valid ids and a boolean are ever written; a non-memory room has none of the fields', () => {
    const s = toRoomSettings('room', { ...base(), memoryTheme: 'animals', memoryVariant: 'timer', memoryNames: true })
    expect(s).toMatchObject({ memoryTheme: 'animals', memoryVariant: 'timer', memoryNames: true })
    const bad = toRoomSettings('room', { ...base(), memoryTheme: '<b>', memoryVariant: 'x' as never, memoryNames: 'yes' as never })
    expect(bad).toMatchObject({ memoryTheme: 'mixed', memoryVariant: 'classic', memoryNames: false })
    const race = toRoomSettings('room', { ...defaultChoices(id, id), classic: true })
    expect(race).not.toHaveProperty('memoryTheme')
    expect(race).not.toHaveProperty('memoryVariant')
    expect(race).not.toHaveProperty('memoryNames')
    for (const v of Object.values(s)) expect(v).not.toBeUndefined()
  })

  it('"Contra cronometru" derives its time from the pairs; "Mutări" and "Ce lipsește?" have no clock; "Clasic" keeps the chosen time', () => {
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'timer', rounds: 6, timePerRound: 999 }).timePerRound).toBe(60)
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'timer', rounds: 12 }).timePerRound).toBe(108)
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'moves' }).timePerRound).toBe(300)
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'missing', rounds: 5 }).timePerRound).toBe(300)
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'classic', timePerRound: 75 }).timePerRound).toBe(75)
  })

  it('"Ce lipsește?" counts 3-9 pictures; switching to it from 10 pairs gives the default 5; partner sets fall back to Amestecat', () => {
    expect(roundsLimits('single', 'memory', 'missing')).toEqual({ min: 3, max: 9 })
    expect(roundsLimits('single', 'memory', 'classic')).toEqual({ min: 3, max: 50 })
    const c = withVariant('single', { ...base(), rounds: 10, memoryTheme: 'shadows' }, 'missing')
    expect(c).toMatchObject({ memoryVariant: 'missing', rounds: 5, memoryTheme: 'mixed' })
    expect(withVariant('single', { ...base(), rounds: 6 }, 'missing').rounds).toBe(6)
    expect(withVariant('single', c, 'classic').rounds).toBe(5)
    expect(toRoomSettings('single', { ...base(), memoryVariant: 'missing', rounds: 40 }).rounds).toBe(9)
    expect(withMode('single', { ...base(), memoryVariant: 'missing', rounds: 20 }, 'memory').rounds).toBe(9)
  })
})
