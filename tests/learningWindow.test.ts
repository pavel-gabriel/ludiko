import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { learnerService } from '@/learner'
import { inLearningWindow, learningWindow } from '@/learner/window'
import { getAllSkills, getSkill } from '@/engine/content/registry'
import type { Grade, SubjectId } from '@/engine/types'
import { _resetMemoryForTests, dbPut } from '@/profiles/db'
import { createProfile, getProgress } from '@/profiles/profileService'
import { DAY_MS } from '@/engine/mastery'

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime()
/** Mid semester 2 (well past the first 6 weeks) and mid semester 1 */
const MAR_20 = at(2027, 3, 20)
const NOV_20 = at(2026, 11, 20)
const key = (l: { grade: number; semester: number }) => l.grade * 2 + l.semester

beforeEach(() => {
  _resetMemoryForTests()
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAR_20)
})
afterEach(() => vi.useRealTimers())

describe('learning window: grade G → semester 2 of G−1 … semester 1 of G+1', () => {
  it('grade III → II/2 … IV/1, clamped at both ends of the content range', () => {
    expect(learningWindow(3)).toEqual({ from: { grade: 2, semester: 2 }, to: { grade: 4, semester: 1 } })
    expect(learningWindow(0)).toEqual({ from: { grade: 0, semester: 1 }, to: { grade: 1, semester: 1 } })
    expect(learningWindow(1)).toEqual({ from: { grade: 0, semester: 2 }, to: { grade: 2, semester: 1 } })
    expect(learningWindow(8)).toEqual({ from: { grade: 7, semester: 2 }, to: { grade: 8, semester: 2 } })
    expect(inLearningWindow({ grade: 2, semester: 1 }, 3)).toBe(false)
    expect(inLearningWindow({ grade: 2, semester: 2 }, 3)).toBe(true)
    expect(inLearningWindow({ grade: 4, semester: 1 }, 3)).toBe(true)
    expect(inLearningWindow({ grade: 4, semester: 2 }, 3)).toBe(false)
  })

  const subjects = [...new Set(getAllSkills().map((s) => s.subject))] as SubjectId[]

  /** Drive an evaluation where the child answers everything wrong (deepest search) or right */
  async function evaluate(profileId: string, subject: SubjectId, right: boolean, now: number) {
    for (let i = 0; i < 60; i++) {
      const r = await learnerService.placementNext(profileId, subject, now)
      if (r.done || 'unavailable' in r) return r
      await learnerService.placementRecord(profileId, subject, r.skillId, Array(r.itemCount).fill(right))
    }
    throw new Error('evaluation did not end')
  }

  for (const grade of [0, 1, 2, 3, 4, 5, 6, 7, 8] as Grade[]) {
    it(`grade ${grade}: evaluation, daily challenges and islands stay inside the window in every subject`, async () => {
      const w = learningWindow(grade)
      for (const now of [NOV_20, MAR_20]) {
        _resetMemoryForTests()
        vi.setSystemTime(now)
        const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade, language: 'ro' })
        for (const subject of subjects) {
          const r = await evaluate(p.id, subject, false, now)
          if ('unavailable' in r) continue
          // the evaluation asked only window skills and never above the class level
          const rec = (await getProgress(p.id)).placements![subject]!
          for (const id of Object.keys(rec.state.graph as object)) {
            const s = getSkill(id)!
            expect(key(s), `${subject} ${id} evaluated for grade ${grade}`).toBeGreaterThanOrEqual(key(w.from))
            expect(s.grade, `${subject} ${id} evaluated for grade ${grade}`).toBeLessThanOrEqual(grade)
          }
          // the gaps it found are window skills
          for (const id of rec.summary!.gaps) expect(inLearningWindow(getSkill(id)!, grade)).toBe(true)

          // daily challenges for a week, as the child plays through them
          for (let d = 0; d < 7; d++) {
            const m = await learnerService.getTodayMission(p.id, subject, now + d * DAY_MS)
            for (const step of m?.steps ?? []) {
              expect(inLearningWindow(getSkill(step.skillId)!, grade), `${subject} ${step.skillId} planned for grade ${grade}`).toBe(true)
            }
          }
          // the islands map
          for (const n of await learnerService.getSkillMap(p.id, subject, now)) {
            expect(inLearningWindow(n, grade), `${subject} island ${n.skillId} for grade ${grade}`).toBe(true)
          }
        }
      }
    })
  }

  it('a child who knows everything gets new islands up to semester 1 of the next grade, never beyond', async () => {
    const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 3, language: 'ro' })
    await evaluate(p.id, 'mat', true, MAR_20)
    const prog = await getProgress(p.id)
    // practise everything in the window to mastery, then ask for the next new island day after day
    const planned = new Set<string>()
    for (let d = 0; d < 30; d++) {
      const m = await learnerService.getTodayMission(p.id, 'mat', MAR_20 + d * DAY_MS)
      for (const s of m?.steps ?? []) {
        planned.add(s.skillId)
        prog.skills[s.skillId] = { state: 'mastered', pMastery: 0.97, attempts: 9, correct: 9, lastSeen: MAR_20, nextReview: MAR_20 + 400 * DAY_MS, reviewStep: 3 }
      }
      prog.missions = []
      await dbPut('progress', prog)
    }
    const levels = [...planned].map((id) => key(getSkill(id)!))
    expect(Math.max(...levels)).toBe(key({ grade: 4, semester: 1 }))
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(key({ grade: 2, semester: 2 }))
  })

  it('the level statement says "below" the window start, never "start of preparatory", for a child under it', async () => {
    const p = await createProfile({ nickname: 'Ana', avatar: '🦊', grade: 3, language: 'ro' })
    const r = await evaluate(p.id, 'mat', false, MAR_20)
    if (!('summary' in r)) throw new Error('no summary')
    expect(r.summary.statement.ro).toContain('nivel sub clasa a II-a, semestrul 2')
    expect(r.summary.statement.ro).not.toContain('pregătitoare')
    expect(r.summary.level).toEqual({ grade: 2, semester: 1 })
  })
})
