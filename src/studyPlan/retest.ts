/**
 * The verification test of a plan ("Testul de verificare"): which skills, how many items, and what the result means.
 * Pure. A skill is FIXED when at least two thirds of its re-test items are right (the same pass ratio the level
 * evaluation uses); skills that are not fixed stay in the plan with their new wrong answers ("De ce?" again).
 */
import { sanitizeEntry } from '@/learner/evaluationLogCodec'
import { MAX_WRONG_PER_SKILL, RETEST_MAX_ITEMS, type PlanSkill, type StudyAnswer, type StudyPlan, type Tally } from './types'
import { activeSkills } from './build'

export const FIXED_RATIO = 2 / 3

export const isFixed = (t: Tally): boolean => t.total > 0 && t.correct / t.total >= FIXED_RATIO - 1e-9

/**
 * Items per skill: 3 each while that fits in RETEST_MAX_ITEMS, else 2, else 1 (at most RETEST_MAX_ITEMS skills,
 * the first ones in route order; the rest wait for the next round).
 */
export function retestCounts(skillIds: readonly string[]): { skillId: string; count: number }[] {
  const n = skillIds.length
  if (n === 0) return []
  const per = n * 3 <= RETEST_MAX_ITEMS ? 3 : n * 2 <= RETEST_MAX_ITEMS ? 2 : 1
  return skillIds.slice(0, RETEST_MAX_ITEMS).map((skillId) => ({ skillId, count: per }))
}

/** The skills the next verification test covers: the active ones (first open ones, route order) */
export const retestSkillIds = (plan: StudyPlan): string[] => activeSkills(plan).map((s) => s.skillId)

const sum = (ts: Tally[]): Tally => ts.reduce((a, t) => ({ correct: a.correct + t.correct, total: a.total + t.total }), { correct: 0, total: 0 })

/** The plan after a verification test; `answers` = every first-try answer of the test (right and wrong) */
export function applyRetest(plan: StudyPlan, answers: readonly StudyAnswer[], now: number): StudyPlan {
  const bySkill = new Map<string, StudyAnswer[]>()
  for (const raw of answers) {
    const a = sanitizeEntry(raw)
    if (a) bySkill.set(a.skillId, [...(bySkill.get(a.skillId) ?? []), a])
  }
  const tested: PlanSkill[] = []
  const skills = plan.skills.map((s): PlanSkill => {
    const list = bySkill.get(s.skillId)
    if (s.fixed || !list?.length) return s
    const after: Tally = { correct: list.filter((a) => a.correct).length, total: list.length }
    const fixed = isFixed(after)
    const wrong = list.filter((a) => !a.correct).slice(0, MAX_WRONG_PER_SKILL)
    const next: PlanSkill = {
      ...s,
      after,
      fixed,
      rounds: s.rounds + 1,
    }
    if (!fixed) {
      // not fixed yet: another round with the new "De ce?", the lesson and the practice again
      next.wrong = wrong.length ? wrong : s.wrong
      next.learned = false
      delete next.practised
    }
    tested.push(next)
    return next
  })
  const done = skills.every((s) => s.fixed)
  const out: StudyPlan = {
    ...plan,
    updatedAt: now,
    skills,
    retest: { at: now, before: sum(tested.map((s) => s.before)), after: sum(tested.map((s) => s.after!)) },
  }
  if (done) out.completedAt = now
  else delete out.completedAt
  return out
}
