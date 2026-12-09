import { beforeEach, describe, expect, it } from 'vitest'
import { getAllSkills, getSkill } from '@/engine/content/registry'
import { generateItems } from '@/engine/items/generators'
import { routeOrder } from '@/engine/planner/route'
import { buildPlan, isPlanDone, nextSkill, openSkills, planIdFor, planProgress, readyForRetest, skillStage, updateSkill } from '@/studyPlan/build'
import { answerFromAttempt } from '@/studyPlan/collect'
import { applyRetest, isFixed, retestCounts, retestSkillIds } from '@/studyPlan/retest'
import {
  clearPlans,
  deletePlan,
  ensurePlan,
  getPlan,
  listPlans,
  openPlanSkillIds,
  openPlans,
  prune,
  sanitizePlan,
  savePlan,
  storageKey,
} from '@/studyPlan/store'
import { MAX_PLANS, MAX_PLAN_AGE_DAYS, MAX_PLAN_SKILLS, MAX_WRONG_PER_SKILL, RETEST_MAX_ITEMS, type StudyAnswer, type StudyPlan } from '@/studyPlan/types'
import { workedExample } from '@/studyPlan/worked'

const NOW = Date.UTC(2026, 10, 20, 10)
const DAY = 86_400_000

const ans = (skillId: string, correct: boolean, over: Partial<StudyAnswer> = {}): StudyAnswer => ({
  at: NOW,
  skillId,
  type: 'number-input',
  prompt: 'Cât face 8 + 9?',
  correctText: '17',
  answerText: correct ? '17' : '7',
  correct,
  ...over,
})

const build = (answers: StudyAnswer[], over: Partial<Parameters<typeof buildPlan>[0]> = {}) =>
  buildPlan({ id: 'p1', source: 'evaluation', subject: 'mat', ref: 'mat', now: NOW, answers, ...over })!

describe('buildPlan', () => {
  it('returns nothing when every answer was right (no plan without a wrong answer)', () => {
    expect(buildPlan({ id: 'x', source: 'challenge', now: NOW, answers: [ans('mat.add.10', true), ans('mat.sub.10', true)] })).toBeUndefined()
    expect(buildPlan({ id: 'x', source: 'challenge', now: NOW, answers: [] })).toBeUndefined()
  })

  it('has one section per skill with a wrong answer, with before counts', () => {
    const plan = build([
      ans('mat.add.carry.20', false),
      ans('mat.add.carry.20', true),
      ans('mat.add.carry.20', true),
      ans('mat.sub.10', true),
      ans('mat.add.10', false),
    ])
    expect(plan.skills.map((s) => s.skillId).sort()).toEqual(['mat.add.10', 'mat.add.carry.20'])
    const carry = plan.skills.find((s) => s.skillId === 'mat.add.carry.20')!
    expect(carry.before).toEqual({ correct: 2, total: 3 })
    expect(carry.wrong).toHaveLength(1)
    expect(carry.fixed).toBe(false)
    expect(carry.learned).toBe(false)
    expect(plan).toMatchObject({ v: 1, id: 'p1', source: 'evaluation', subject: 'mat', createdAt: NOW })
  })

  it('orders the skills foundations first (the island route)', () => {
    const ids = getAllSkills().filter((s) => s.subject === 'mat' && s.grade <= 2).map((s) => s.id)
    const route = routeOrder(getAllSkills().filter((s) => ids.includes(s.id)))
    // hand the answers over in REVERSE route order: the plan must still follow the route
    const wrongIds = [route[5], route[1], route[3]]
    const plan = build(wrongIds.map((id) => ans(id, false)))
    expect(plan.skills.map((s) => s.skillId)).toEqual([route[1], route[3], route[5]])
  })

  it('keeps at most MAX_WRONG_PER_SKILL wrong answers per skill and MAX_PLAN_SKILLS skills', () => {
    const many = Array.from({ length: 6 }, (_, i) => ans('mat.add.10', false, { prompt: `Cât face ${i} + 1?` }))
    expect(build(many).skills[0].wrong).toHaveLength(MAX_WRONG_PER_SKILL)
    const ids = getAllSkills().filter((s) => s.subject === 'mat').slice(0, MAX_PLAN_SKILLS + 5).map((s) => s.id)
    expect(build(ids.map((id) => ans(id, false))).skills.length).toBeLessThanOrEqual(MAX_PLAN_SKILLS)
  })

  it('ignores skills that no longer exist and malformed entries', () => {
    const plan = buildPlan({ id: 'x', source: 'exam', now: NOW, answers: [ans('zzz.gone', false), { nope: true } as unknown as StudyAnswer, ans('mat.add.10', false)] })!
    expect(plan.skills.map((s) => s.skillId)).toEqual(['mat.add.10'])
  })

  it('works across subjects (an exam paper)', () => {
    const plan = buildPlan({ id: 'e', source: 'exam', now: NOW, answers: [ans('mat.add.10', false), ans(getAllSkills().find((s) => s.subject === 'rom')!.id, false)] })!
    expect(new Set(plan.skills.map((s) => getSkill(s.skillId)!.subject))).toEqual(new Set(['mat', 'rom']))
  })

  it('plan ids are stable per run', () => {
    expect(planIdFor('evaluation', 'mat', 123)).toBe('evaluation-mat-123')
    expect(planIdFor('challenge', undefined, 123)).toBe('challenge-123')
    expect(planIdFor('exam', 'a b/c', 1)).toBe('exam-a_b_c-1')
  })

  it('stores answers in the evaluation-log form: unknown keys never get in, texts are capped', () => {
    const plan = build([{ ...ans('mat.add.10', false, { prompt: 'x'.repeat(500) }), extra: 'secret' } as StudyAnswer])
    expect(plan.skills[0].wrong[0].prompt.length).toBeLessThanOrEqual(200)
    expect(Object.keys(plan.skills[0].wrong[0])).not.toContain('extra')
  })

  it('builds from real items and answers (the collector form)', () => {
    const skill = getSkill('mat.add.carry.20')!
    const [item] = generateItems(skill, 1, { seed: 5 })
    const entry = answerFromAttempt(item, { itemId: item.id, correct: false, timeMs: 1, response: item.type === 'number-input' ? { type: 'number-input', value: -1 } : { type: 'true-false', value: true } }, NOW)!
    expect(entry.skillId).toBe(skill.id)
    expect(entry.correct).toBe(false)
    expect(build([entry]).skills[0].skillId).toBe(skill.id)
  })
})

describe('plan progress', () => {
  const plan = build([ans('mat.add.10', false), ans('mat.sub.10', false)])
  it('moves learn -> practise -> ready -> fixed', () => {
    const [a] = plan.skills
    expect(skillStage(a)).toBe('learn')
    expect(skillStage({ ...a, learned: true })).toBe('practise')
    expect(skillStage({ ...a, learned: true, practised: { correct: 3, total: 5 } })).toBe('ready')
    expect(skillStage({ ...a, fixed: true })).toBe('fixed')
  })
  it('unlocks the verification test only when every open skill is ready', () => {
    expect(readyForRetest(plan)).toBe(false)
    expect(planProgress(plan)).toBe(0)
    const [a, b] = plan.skills
    let p = updateSkill(plan, a.skillId, { learned: true, practised: { correct: 4, total: 5 } }, NOW)
    expect(readyForRetest(p)).toBe(false)
    expect(nextSkill(p)!.skillId).toBe(b.skillId)
    p = updateSkill(p, b.skillId, { learned: true, practised: { correct: 5, total: 5 } }, NOW + 1)
    expect(readyForRetest(p)).toBe(true)
    expect(planProgress(p)).toBe(1)
    expect(p.updatedAt).toBe(NOW + 1)
    expect(isPlanDone(p)).toBe(false)
    expect(plan.skills[0].learned).toBe(false) // immutable
  })
})

describe('retest', () => {
  it('sizes the test: 3 items per skill while it fits, then 2, then 1; never above the cap', () => {
    expect(retestCounts([])).toEqual([])
    expect(retestCounts(['a'])).toEqual([{ skillId: 'a', count: 3 }])
    expect(retestCounts(['a', 'b', 'c', 'd']).map((c) => c.count)).toEqual([3, 3, 3, 3])
    expect(retestCounts(['a', 'b', 'c', 'd', 'e']).map((c) => c.count)).toEqual([2, 2, 2, 2, 2])
    const nine = Array.from({ length: 9 }, (_, i) => `s${i}`)
    expect(retestCounts(nine).map((c) => c.count)).toEqual(Array(9).fill(1))
    const twenty = Array.from({ length: 20 }, (_, i) => `s${i}`)
    const c = retestCounts(twenty)
    expect(c).toHaveLength(RETEST_MAX_ITEMS)
    expect(c.reduce((n, x) => n + x.count, 0)).toBeLessThanOrEqual(RETEST_MAX_ITEMS)
  })

  it('fixed = at least two thirds right', () => {
    expect(isFixed({ correct: 3, total: 3 })).toBe(true)
    expect(isFixed({ correct: 2, total: 3 })).toBe(true)
    expect(isFixed({ correct: 1, total: 3 })).toBe(false)
    expect(isFixed({ correct: 1, total: 2 })).toBe(false)
    expect(isFixed({ correct: 0, total: 0 })).toBe(false)
  })

  const base = build([
    ans('mat.add.10', false),
    ans('mat.add.10', false, { prompt: 'Cât face 2 + 2?', correctText: '4', answerText: '5' }),
    ans('mat.add.10', true),
    ans('mat.sub.10', false),
    ans('mat.sub.10', true),
  ])
  const ready = base.skills.reduce((p, s) => updateSkill(p, s.skillId, { learned: true, practised: { correct: 4, total: 5 } }, NOW), base)

  it('marks fixed skills, compares before and after, and finishes the plan', () => {
    const answers = [...['mat.add.10', 'mat.add.10', 'mat.add.10', 'mat.sub.10', 'mat.sub.10'].map((id) => ans(id, true))]
    const after = applyRetest(ready, answers, NOW + DAY)
    expect(after.skills.every((s) => s.fixed)).toBe(true)
    expect(after.retest).toEqual({ at: NOW + DAY, before: { correct: 2, total: 5 }, after: { correct: 5, total: 5 } })
    expect(after.completedAt).toBe(NOW + DAY)
    expect(isPlanDone(after)).toBe(true)
    expect(after.skills[0].rounds).toBe(1)
  })

  it('keeps skills that are still wrong, with the NEW wrong answers and a fresh round', () => {
    const answers = [
      ans('mat.add.10', true),
      ans('mat.add.10', true),
      ans('mat.sub.10', false, { prompt: 'Cât face 9 − 4?', correctText: '5', answerText: '13' }),
      ans('mat.sub.10', false, { prompt: 'Cât face 7 − 2?', correctText: '5', answerText: '9' }),
      ans('mat.sub.10', true),
    ]
    const after = applyRetest(ready, answers, NOW + DAY)
    const add = after.skills.find((s) => s.skillId === 'mat.add.10')!
    const sub = after.skills.find((s) => s.skillId === 'mat.sub.10')!
    expect(add.fixed).toBe(true)
    expect(sub.fixed).toBe(false)
    expect(sub.after).toEqual({ correct: 1, total: 3 })
    expect(sub.wrong.map((w) => w.answerText)).toEqual(['13', '9'])
    expect(sub.learned).toBe(false)
    expect(sub.practised).toBeUndefined()
    expect(sub.rounds).toBe(1)
    expect(after.completedAt).toBeUndefined()
    expect(openSkills(after).map((s) => s.skillId)).toEqual(['mat.sub.10'])
    expect(retestSkillIds(after)).toEqual(['mat.sub.10'])
    // before is the ORIGINAL test and stays
    expect(sub.before).toEqual({ correct: 1, total: 2 })
  })

  it('a skill with no answers in the retest is untouched', () => {
    const after = applyRetest(ready, [ans('mat.add.10', true), ans('mat.add.10', true)], NOW + DAY)
    const sub = after.skills.find((s) => s.skillId === 'mat.sub.10')!
    expect(sub.after).toBeUndefined()
    expect(sub.fixed).toBe(false)
    expect(sub.practised).toBeDefined()
  })
})

describe('store', () => {
  const mk = (id: string, updatedAt: number, over: Partial<StudyPlan> = {}): StudyPlan => ({ ...build([ans('mat.add.10', false)], { id, now: updatedAt }), updatedAt, ...over })

  beforeEach(() => {
    localStorage.clear()
    clearPlans('kid')
    clearPlans('other')
  })

  it('saves per profile and lists newest first', () => {
    savePlan('kid', mk('a', NOW - 2 * DAY))
    savePlan('kid', mk('b', NOW - DAY))
    savePlan('other', mk('z', NOW))
    expect(listPlans('kid', NOW).map((p) => p.id)).toEqual(['b', 'a'])
    expect(listPlans('other', NOW).map((p) => p.id)).toEqual(['z'])
    expect(getPlan('kid', 'a', NOW)?.id).toBe('a')
    expect(getPlan('kid', 'zzz', NOW)).toBeUndefined()
  })

  it('caps the list at MAX_PLANS, dropping the oldest', () => {
    for (let i = 0; i < MAX_PLANS + 4; i++) savePlan('kid', mk(`p${i}`, NOW - (MAX_PLANS + 4 - i) * 1000))
    const kept = listPlans('kid', NOW)
    expect(kept).toHaveLength(MAX_PLANS)
    expect(kept[0].id).toBe(`p${MAX_PLANS + 3}`)
    expect(kept.some((p) => p.id === 'p0')).toBe(false)
  })

  it('drops plans older than the age cap', () => {
    savePlan('kid', mk('old', NOW - (MAX_PLAN_AGE_DAYS + 1) * DAY))
    savePlan('kid', mk('fresh', NOW - (MAX_PLAN_AGE_DAYS - 1) * DAY))
    expect(listPlans('kid', NOW).map((p) => p.id)).toEqual(['fresh'])
    expect(JSON.parse(localStorage.getItem(storageKey('kid'))!)).toHaveLength(1) // dropped for good
    expect(prune([mk('x', NOW - (MAX_PLAN_AGE_DAYS + 5) * DAY)], NOW)).toEqual([])
  })

  it('replaces a plan with the same id, and ensurePlan never makes a second one', () => {
    savePlan('kid', mk('a', NOW))
    savePlan('kid', mk('a', NOW + 5, { completedAt: NOW + 5 }))
    expect(listPlans('kid', NOW + 10)).toHaveLength(1)
    const again = ensurePlan('kid', mk('a', NOW + 100))
    expect(again.completedAt).toBe(NOW + 5) // the stored one wins
    expect(listPlans('kid', NOW + 10)).toHaveLength(1)
    expect(ensurePlan('kid', mk('b', NOW + 1)).id).toBe('b')
    expect(listPlans('kid', NOW + 10)).toHaveLength(2)
  })

  it('open plans and the open skill ids', () => {
    savePlan('kid', mk('open', NOW))
    savePlan('kid', mk('done', NOW - 1, { completedAt: NOW }))
    expect(openPlans('kid', NOW).map((p) => p.id)).toEqual(['open'])
    expect(openPlanSkillIds('kid', NOW)).toEqual(['mat.add.10'])
  })

  it('deletes one plan or all of them', () => {
    savePlan('kid', mk('a', NOW))
    savePlan('kid', mk('b', NOW))
    deletePlan('kid', 'a')
    expect(listPlans('kid', NOW).map((p) => p.id)).toEqual(['b'])
    clearPlans('kid')
    expect(listPlans('kid', NOW)).toEqual([])
    expect(localStorage.getItem(storageKey('kid'))).toBeNull()
  })

  it('validates what it reads back: garbage, wrong shapes and extra fields are dropped', () => {
    localStorage.setItem(storageKey('kid'), JSON.stringify([mk('ok', NOW), { v: 2, id: 'x' }, 'str', null, { v: 1, id: 'no-skills', source: 'exam', createdAt: 1, updatedAt: NOW, skills: [] }]))
    expect(listPlans('kid', NOW).map((p) => p.id)).toEqual(['ok'])
    localStorage.setItem(storageKey('kid'), '{not json')
    expect(listPlans('kid', NOW)).toEqual([])
    const dirty = { ...mk('d', NOW), secret: 'x', skills: [{ ...mk('d', NOW).skills[0], extra: 1, wrong: [{ ...mk('d', NOW).skills[0].wrong[0], extra: 2 }, 'bad'] }] }
    const clean = sanitizePlan(dirty)!
    expect(Object.keys(clean)).not.toContain('secret')
    expect(Object.keys(clean.skills[0])).not.toContain('extra')
    expect(clean.skills[0].wrong).toHaveLength(1)
    expect(Object.keys(clean.skills[0].wrong[0])).not.toContain('extra')
  })

  it('stores only ids, bounded answers, timestamps and progress (no profile data)', () => {
    savePlan('kid', mk('a', NOW))
    const raw = localStorage.getItem(storageKey('kid'))!
    expect(raw).not.toMatch(/nickname|avatar|recoveryCode|email/)
  })
})

describe('workedExample', () => {
  const item = (skillId: string, pick: (i: ReturnType<typeof generateItems>[number]) => boolean) => {
    const skill = getSkill(skillId)!
    for (let seed = 1; seed < 80; seed++) {
      const found = generateItems(skill, 12, { seed }).find(pick)
      if (found) return found
    }
    throw new Error(`no item for ${skillId}`)
  }

  it('shows an addition with a carry as a column with the steps', () => {
    const it = item('mat.add.carry.100', (i) => i.type === 'choice' && /^Cât face \d+ \+ \d+\?$/.test(i.prompt.ro))
    const w = workedExample(it)
    expect(w.column?.op).toBe('+')
    expect(w.steps.some((s) => s.key === 'addCarry')).toBe(true)
    expect(w.column!.marks.some((m) => m === 1)).toBe(true)
    expect(w.column!.result.join('')).toBe(w.answer)
  })

  it('shows a subtraction with a borrow', () => {
    const it = item('mat.sub.borrow.100', (i) => i.type === 'choice' && /^Cât face \d+ − \d+\?$/.test(i.prompt.ro))
    const w = workedExample(it)
    expect(w.column?.op).toBe('−')
    expect(w.steps.some((s) => s.key === 'subBorrow')).toBe(true)
    expect(w.column!.result.join('').trim()).toBe(w.answer)
  })

  it('shows the order of operations one operation at a time', () => {
    const it = item('mat.order.noparen', (i) => i.type === 'choice')
    const w = workedExample(it)
    expect(w.steps[0].key).toBe('ops')
    expect(String(w.steps[0].params.calc)).toMatch(/[×:]/) // the multiplication or division comes first
  })

  it('shows a missing number with the inverse operation', () => {
    const it = item('mat.equation.unknown', (i) => i.type === 'fill-gap' && /^\{\{gap\}\} [+−] \d+ = \d+$/.test(i.template.ro))
    const w = workedExample(it)
    expect(w.steps[0].key).toBe('inverse')
    expect(w.filled).toBeDefined()
    expect(w.filled).not.toContain('{{gap}}')
  })

  it('gives the right answer for any item, even without steps', () => {
    for (const id of [getAllSkills().find((s) => s.subject === 'rom')!.id, getAllSkills().find((s) => s.subject === 'geo')?.id ?? 'mat.add.10']) {
      const skill = getSkill(id)!
      for (const it of generateItems(skill, 6, { seed: 3 })) {
        const w = workedExample(it)
        expect(w.answer).not.toBe('')
        expect(w.itemId).toBe(it.id)
      }
    }
  })

  it('never throws on the generated items of any skill', () => {
    let n = 0
    for (const skill of getAllSkills()) {
      let items
      try {
        items = generateItems(skill, 3, { seed: 9 })
      } catch {
        continue
      }
      for (const it of items) {
        expect(() => workedExample(it)).not.toThrow()
        n++
      }
    }
    expect(n).toBeGreaterThan(500)
  })
})
