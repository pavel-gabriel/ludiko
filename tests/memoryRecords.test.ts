import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RECORD_UNIT, getRecord, recordKey, submitRecord } from '../src/memory/records'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('memory records (this device only)', () => {
  it('the first game on a board is a record; only a lower value beats it', () => {
    expect(getRecord('moves', 'animals', 8)).toBeNull()
    const first = submitRecord('moves', 'animals', 8, 21)
    expect(first).toEqual({ value: 21, previous: null, best: 21, isNew: true })
    expect(getRecord('moves', 'animals', 8)).toBe(21)

    const worse = submitRecord('moves', 'animals', 8, 25)
    expect(worse).toEqual({ value: 25, previous: 21, best: 21, isNew: false })
    expect(getRecord('moves', 'animals', 8)).toBe(21)

    const same = submitRecord('moves', 'animals', 8, 21)
    expect(same.isNew).toBe(false)

    const better = submitRecord('moves', 'animals', 8, 17)
    expect(better).toEqual({ value: 17, previous: 21, best: 17, isNew: true })
    expect(getRecord('moves', 'animals', 8)).toBe(17)
  })

  it('keeps one record per variant x theme x pairs', () => {
    submitRecord('moves', 'animals', 8, 20)
    submitRecord('moves', 'animals', 6, 12)
    submitRecord('moves', 'sea', 8, 18)
    submitRecord('timer', 'animals', 8, 40)
    expect(getRecord('moves', 'animals', 8)).toBe(20)
    expect(getRecord('moves', 'animals', 6)).toBe(12)
    expect(getRecord('moves', 'sea', 8)).toBe(18)
    expect(getRecord('timer', 'animals', 8)).toBe(40)
    expect(getRecord('moves', 'fruits', 8)).toBeNull()
    expect(recordKey('moves', 'animals', 8)).toBe('moves|animals|8')
    expect(RECORD_UNIT).toEqual({ moves: 'moves', timer: 'seconds' })
  })

  it('survives blocked storage: reads give nothing, writes are skipped, the result still says "new"', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getRecord('moves', 'animals', 8)).toBeNull()
    expect(() => submitRecord('moves', 'animals', 8, 20)).not.toThrow()
    expect(submitRecord('moves', 'animals', 8, 20).isNew).toBe(true)
  })

  it('ignores garbage in storage', () => {
    for (const bad of ['not json', '[1,2]', '{"moves|animals|8":"fast"}', '{"moves|animals|8":-3}', 'null']) {
      localStorage.setItem('ludiko.memory.best.v1', bad)
      expect(getRecord('moves', 'animals', 8)).toBeNull()
    }
    localStorage.setItem('ludiko.memory.best.v1', '{"moves|animals|8":"fast","moves|sea|8":14}')
    expect(getRecord('moves', 'sea', 8)).toBe(14)
    expect(submitRecord('moves', 'animals', 8, 30).isNew).toBe(true)
    expect(getRecord('moves', 'sea', 8)).toBe(14)
  })
})
