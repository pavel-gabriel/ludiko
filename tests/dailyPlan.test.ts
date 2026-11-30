import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { learnerService } from '@/learner'
import { availableSubjects, isSubjectAvailable, lockedSubjects, subjectMinGrade } from '@/learner/availability'
import { PLAN_ROTATING_SUBJECTS, rotatingOrder } from '@/learner/planOps'
import { getAllSkills, getSkillsBySubject } from '@/engine/content/registry'
import { DAY_MS } from '@/engine/mastery'
import type { Grade, SubjectId } from '@/engine/types'
import { _resetMemoryForTests } from '@/profiles/db'
import { createProfile, getProgress, toDayString } from '@/profiles/profileService'
import { readStoredPlan, writeStoredPlan } from '@/learner/planStore'

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h).getTime()
/** Mid semester 2 of 2026/27 */
const MAR_20 = at(2027, 3, 20)
const ALL: SubjectId[] = ['mat', 'rom', 'stiinte', 'ist', 'geo', 'civ', 'logic']

async function child(grade: Grade) {
  return createProfile({ nickname: 'Ana', avatar: '🦊', grade, language: 'ro' })
}

/** Answer probes of `subject` until the placement is done; the child knows everything or nothing */
async function finishPlacement(profileId: string, subject: SubjectId, knows: boolean, now = MAR_20) {
  for (let i = 0; i < 60; i++) {
    const r = await learnerService.placementNext(profileId, subject, now)
    if ('unavailable' in r) throw new Error(`${subject} is unavailable`)
    if (r.done) return
    await learnerService.placementRecord(profileId, subject, r.skillId, Array(r.itemCount).fill(knows))
  }
  throw new Error('placement did not finish')
}

/** Answer exactly `n` probes of an in-progress placement */
async function answerProbes(profileId: string, subject: SubjectId, n: number, now = MAR_20) {
  for (let i = 0; i < n; i++) {
    const r = await learnerService.placementNext(profileId, subject, now)
    if ('unavailable' in r || r.done) return
    await learnerService.placementRecord(profileId, subject, r.skillId, Array(r.itemCount).fill(true))
  }
}

beforeEach(() => {
  _resetMemoryForTests()
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(MAR_20)
})
afterEach(() => vi.useRealTimers())

describe('subject availability by grade', () => {
  it('derives each subject\'s minimum grade from the content, not from a list', () => {
    for (const subject of ALL) {
      const grades = getAllSkills().filter((s) => s.subject === subject).map((s) => s.grade)
      expect(subjectMinGrade(subject)).toBe(Math.min(...grades))
    }
    // what the content is today: a regression guard for the owner-reported bug, not the source of truth
    expect(subjectMinGrade('geo')).toBe(4)
    expect(subjectMinGrade('ist')).toBe(4)
    expect(subjectMinGrade('civ')).toBe(3)
    for (const s of ['mat', 'rom', 'stiinte', 'logic'] as const) expect(subjectMinGrade(s)).toBe(0)
  })

  it.each([
    [0, ['mat', 'rom', 'stiinte', 'logic'], ['civ', 'ist', 'geo']],
    [1, ['mat', 'rom', 'stiinte', 'logic'], ['civ', 'ist', 'geo']],
    [3, ['mat', 'rom', 'stiinte', 'civ', 'logic'], ['ist', 'geo']],
    [4, ['mat', 'rom', 'stiinte', 'ist', 'geo', 'civ', 'logic'], []],
  ] as const)('grade %i: playable subjects and teasers', (grade, playable, teasers) => {
    expect(availableSubjects(ALL, grade)).toEqual(playable)
    expect(lockedSubjects(ALL, grade).map((l) => l.subject).sort()).toEqual([...teasers].sort())
    for (const s of ALL) expect(isSubjectAvailable(s, grade)).toBe(playable.includes(s as never))
  })
})

describe('placement guard', () => {
  it('grade I + geography: no placement is created or completed, the answer says "unavailable"', async () => {
    const p = await child(1)
    const r = await learnerService.placementNext(p.id, 'geo', MAR_20)
    expect(r).toEqual({ done: false, unavailable: true, minGrade: 4 })
    expect(await learnerService.getPlacement(p.id, 'geo')).toBeUndefined()
    expect((await getProgress(p.id)).placements?.geo).toBeUndefined()
    // asking again changes nothing, and there is no mission for it either
    expect(await learnerService.placementNext(p.id, 'geo', MAR_20 + DAY_MS)).toMatchObject({ unavailable: true })
    expect(await learnerService.getTodayMission(p.id, 'geo', MAR_20)).toBeUndefined()
    expect(await learnerService.getTodayBits(p.id, 'geo', MAR_20)).toBeUndefined()
  })

  it('a grade III child cannot check history/geography but can check civics', async () => {
    const p = await child(3)
    expect(await learnerService.placementNext(p.id, 'ist', MAR_20)).toMatchObject({ unavailable: true })
    expect(await learnerService.placementNext(p.id, 'geo', MAR_20)).toMatchObject({ unavailable: true })
    expect(await learnerService.placementNext(p.id, 'civ', MAR_20)).toMatchObject({ done: false, skillId: expect.any(String) })
  })

  it('early in the semester a grade IV child still gets a real geography check (never an empty one)', async () => {
    const p = await child(4)
    const sept = at(2026, 9, 20) // placementTarget would be grade III, semester 2: no geography there
    const r = await learnerService.placementNext(p.id, 'geo', sept)
    expect(r).toMatchObject({ done: false, skillId: expect.stringMatching(/^geo\./) })
    expect((await learnerService.getPlacement(p.id, 'geo'))!.target).toEqual({ grade: 4, semester: 1 })
  })

  it('an unavailable subject never shows up as playable work in the plan', async () => {
    const p = await child(1)
    const plan = await learnerService.getTodayPlan(p.id, MAR_20)
    expect(plan.bits.map((b) => b.subject)).not.toContain('geo')
  })
})

describe('daily plan: the evaluation is not a plan bit', () => {
  it('a fresh child has an empty plan (nothing evaluated yet) and creating it starts no evaluation', async () => {
    for (const grade of [1, 4] as const) {
      const p = await child(grade)
      const plan = await learnerService.getTodayPlan(p.id, MAR_20)
      expect(plan.day).toBe(toDayString(MAR_20))
      expect(plan.bits).toEqual([])
      expect((await getProgress(p.id)).placements).toBeUndefined()
    }
  })

  it('only subjects with a FINISHED evaluation contribute bits; a started one does not', async () => {
    const p = await child(2)
    await answerProbes(p.id, 'mat', 2) // started, not finished
    expect((await learnerService.getTodayPlan(p.id, MAR_20)).bits).toEqual([])

    await finishPlacement(p.id, 'mat', false) // gaps everywhere: a rich mission
    const plan = await learnerService.getTodayPlan(p.id, MAR_20)
    expect(plan.bits.map((b) => [b.subject, b.source])).toEqual([['mat', 'mission']])
    expect(plan.bits[0].steps.length).toBeGreaterThan(0)
    // rom has no evaluation: it never shows up, not even as a check chunk
    expect(plan.bits.some((b) => b.subject === 'rom')).toBe(false)
    expect(plan.bits.every((b) => (b.source as string) !== 'placement')).toBe(true)
  })

  it('grade I with everything evaluated: Matematică, Limba română and a rotating third bit by day', async () => {
    const p = await child(1)
    for (const s of ['mat', 'rom', 'stiinte', 'logic', 'eng'] as const) await finishPlacement(p.id, s, false)
    const thirds = new Set<string>()
    for (let d = 0; d < 10; d++) {
      const plan = await learnerService.getTodayPlan(p.id, MAR_20 + d * DAY_MS)
      expect(plan.bits.map((b) => b.index)).toEqual([0, 1, 2])
      expect(plan.bits[0].subject).toBe('mat')
      expect(plan.bits[1].subject).toBe('rom')
      thirds.add(plan.bits[2].subject)
    }
    expect([...thirds].sort()).toEqual(['eng', 'logic', 'stiinte']) // only grade-I subjects, all used
  })

  it('the rotating bit only comes from evaluated subjects', async () => {
    const p = await child(4)
    await finishPlacement(p.id, 'mat', false)
    await finishPlacement(p.id, 'rom', false)
    for (let d = 0; d < 6; d++) expect((await learnerService.getTodayPlan(p.id, MAR_20 + d * DAY_MS)).bits.map((b) => b.subject)).toEqual(['mat', 'rom'])
    await finishPlacement(p.id, 'geo', false)
    const thirds = new Set<string>()
    for (let d = 0; d < 6; d++) thirds.add((await learnerService.getTodayPlan(p.id, MAR_20 + (10 + d) * DAY_MS)).bits[2].subject)
    expect([...thirds]).toEqual(['geo'])
  })

  it('is stable within a day; a finished (or redone) evaluation brings that subject in (or out) and keeps the rest; new plan next day', async () => {
    const p = await child(4)
    await finishPlacement(p.id, 'mat', false)
    const first = await learnerService.getTodayPlan(p.id, MAR_20)
    expect(first.bits.map((b) => b.subject)).toEqual(['mat'])
    expect(await learnerService.getTodayPlan(p.id, MAR_20 + 3600_000)).toEqual(first)
    expect(readStoredPlan(p.id)?.evaluated).toEqual(['mat'])

    await finishPlacement(p.id, 'rom', false)
    const again = await learnerService.getTodayPlan(p.id, MAR_20 + 7200_000)
    expect(again.bits.map((b) => b.subject)).toEqual(['mat', 'rom'])
    expect(again.bits[0]).toEqual(first.bits[0]) // the choice for mat is kept
    expect(await learnerService.getTodayPlan(p.id, MAR_20 + 7300_000)).toEqual(again)

    await learnerService.resetPlacement(p.id, 'rom') // redone: it leaves the plan until it is finished again
    expect((await learnerService.getTodayPlan(p.id, MAR_20 + 7400_000)).bits.map((b) => b.subject)).toEqual(['mat'])

    const tomorrow = await learnerService.getTodayPlan(p.id, MAR_20 + DAY_MS)
    expect(tomorrow.day).toBe(toDayString(MAR_20 + DAY_MS))
    expect(tomorrow.bits[0]).toMatchObject({ subject: 'mat', source: 'mission' })
  })

  it('a plan stored before the evaluation moved out of the plan (placement chunks) is ignored', async () => {
    const p = await child(2)
    writeStoredPlan(p.id, { day: toDayString(MAR_20), bits: [{ subject: 'mat', source: 'placement', baseProbes: 0 }, { subject: 'rom', source: 'placement', baseProbes: 0 }] })
    expect((await learnerService.getTodayPlan(p.id, MAR_20)).bits).toEqual([])
    await finishPlacement(p.id, 'mat', false)
    expect((await learnerService.getTodayPlan(p.id, MAR_20)).bits.map((b) => b.subject)).toEqual(['mat'])
  })

  it('completion is derived from the mission steps, through the existing contract call', async () => {
    const p = await child(2)
    await finishPlacement(p.id, 'mat', false)
    await finishPlacement(p.id, 'rom', false)
    const day = toDayString(MAR_20)
    const plan = await learnerService.getTodayPlan(p.id, MAR_20)
    const mat = plan.bits[0]
    const mine = (await learnerService.getTodayBits(p.id, 'mat', MAR_20))![mat.bitIndex!]
    expect(mine.steps).toEqual(mat.steps)
    for (const s of mat.steps) await learnerService.completeMissionStep(p.id, 'mat', day, s.stepIndex, 1)
    const after = await learnerService.getTodayPlan(p.id, MAR_20 + 1000)
    expect(after.bits.map((b) => b.subject)).toEqual(plan.bits.map((b) => b.subject))
    expect(after.bits[0].done).toBe(true)
    expect(after.bits[1].done).toBe(false)
  })

  it('prefers an evaluated rotating subject with work (gaps) over a fully known one', async () => {
    const profile = await child(4)
    await finishPlacement(profile.id, 'logic', true) // everything known, nothing due today
    const known = await getProgress(profile.id)
    expect(getSkillsBySubject('logic').every((s) => known.skills[s.id]?.state !== 'gap')).toBe(true)
    // the only evaluated rotating subject is fully known: it is still the pool (nothing else to offer)
    expect(rotatingOrder(known, profile, toDayString(MAR_20), MAR_20)).toEqual(['logic'])

    await finishPlacement(profile.id, 'stiinte', false)
    const later = await getProgress(profile.id)
    expect(rotatingOrder(later, profile, toDayString(MAR_20), MAR_20)).toEqual(['stiinte']) // the one with gaps wins
    // subjects without an evaluation are never in the rotation
    expect(rotatingOrder(later, profile, toDayString(MAR_20), MAR_20)).not.toContain('geo')
  })

  it('a grade IV child with every subject evaluated gets three mission bits', async () => {
    const p = await child(4)
    for (const s of ['mat', 'rom', 'stiinte', 'ist', 'geo', 'civ', 'logic'] as const) await finishPlacement(p.id, s, false)
    const plan = await learnerService.getTodayPlan(p.id, MAR_20)
    expect(plan.bits).toHaveLength(3)
    expect(plan.bits.every((b) => b.source === 'mission')).toBe(true)
    expect(new Set(plan.bits.map((b) => b.subject)).size).toBe(3)
  })
})
