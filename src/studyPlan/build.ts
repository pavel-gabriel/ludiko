/**
 * Build a study plan from the answers of one test run (docs/ENGINE.md "Study plan"). Pure: the caller passes the
 * compact answers (the evaluation log form), the time and a stable id. One section per skill with at least one wrong
 * answer, foundations first (the island route, src/engine/planner/route.ts).
 */
import { getSkill } from '@/engine/content/registry'
import { routeOrder } from '@/engine/planner/route'
import type { Skill, SubjectId } from '@/engine/types'
import { sanitizeEntry } from '@/learner/evaluationLogCodec'
import {
  ACTIVE_SKILLS,
  MAX_PLAN_SKILLS,
  MAX_WRONG_PER_SKILL,
  type PlanSkill,
  type PlanSource,
  type SkillStage,
  type StudyAnswer,
  type StudyPlan,
  type Tally,
} from './types'

export interface BuildInput {
  /** Stable per test run: building the same run twice gives the same id */
  id: string
  source: PlanSource
  ref?: string
  subject?: SubjectId
  now: number
  /** Every answered item of the test, first try only (right and wrong); oldest first */
  answers: readonly StudyAnswer[]
}

/** The plan id of a test run: `<source>-<ref>-<time the run started or ended>` */
export const planIdFor = (source: PlanSource, ref: string | undefined, at: number): string =>
  [source, ref ?? '', String(at)].filter(Boolean).join('-').replace(/[^\w.-]+/g, '_')

const tally = (answers: readonly StudyAnswer[]): Tally => ({ correct: answers.filter((a) => a.correct).length, total: answers.length })

/** The plan for a test run, or undefined when nothing was answered wrongly (or only unknown skills were) */
export function buildPlan(input: BuildInput): StudyPlan | undefined {
  const bySkill = new Map<string, StudyAnswer[]>()
  for (const a of input.answers) {
    const clean = sanitizeEntry(a)
    if (!clean || !getSkill(clean.skillId)) continue
    bySkill.set(clean.skillId, [...(bySkill.get(clean.skillId) ?? []), clean])
  }
  const wrongIds = [...bySkill.entries()].filter(([, list]) => list.some((a) => !a.correct)).map(([id]) => id)
  if (wrongIds.length === 0) return undefined

  const skills = wrongIds.map((id) => getSkill(id)).filter((s): s is Skill => !!s)
  const order = routeOrder(skills)
  const planSkills: PlanSkill[] = order.slice(0, MAX_PLAN_SKILLS).map((skillId) => {
    const list = bySkill.get(skillId) ?? []
    return {
      skillId,
      wrong: list.filter((a) => !a.correct).slice(0, MAX_WRONG_PER_SKILL),
      before: tally(list),
      learned: false,
      fixed: false,
      rounds: 0,
    }
  })
  return {
    v: 1,
    id: input.id,
    source: input.source,
    ...(input.ref ? { ref: input.ref } : {}),
    ...(input.subject ? { subject: input.subject } : {}),
    createdAt: input.now,
    updatedAt: input.now,
    skills: planSkills,
  }
}

/** What the child does next with a skill of the plan */
export function skillStage(s: PlanSkill): SkillStage {
  if (s.fixed) return 'fixed'
  if (!s.learned) return 'learn'
  if (!s.practised) return 'practise'
  return 'ready'
}

export const openSkills = (plan: StudyPlan): PlanSkill[] => plan.skills.filter((s) => !s.fixed)

/**
 * The skills worked on now: the first ACTIVE_SKILLS open ones in route order (foundations first). A long plan
 * (a weak evaluation can give 12) is done a few at a time; the next ones unlock as these are fixed.
 */
export const activeSkills = (plan: StudyPlan): PlanSkill[] => openSkills(plan).slice(0, ACTIVE_SKILLS)

/** Open, but waiting for the active ones to be fixed */
export const lockedSkills = (plan: StudyPlan): PlanSkill[] => openSkills(plan).slice(ACTIVE_SKILLS)

export const isSkillLocked = (plan: StudyPlan, skillId: string): boolean => lockedSkills(plan).some((s) => s.skillId === skillId)

/** Every active skill is learned and practised: time for the verification test (over the active skills) */
export const readyForRetest = (plan: StudyPlan): boolean => {
  const active = activeSkills(plan)
  return active.length > 0 && active.every((s) => skillStage(s) === 'ready')
}

/** 0..1: two steps (learn, practise) per skill, a fixed skill counts as done */
export function planProgress(plan: StudyPlan): number {
  if (plan.skills.length === 0) return 1
  const done = plan.skills.reduce((n, s) => n + (s.fixed ? 2 : (s.learned ? 1 : 0) + (s.practised ? 1 : 0)), 0)
  return done / (plan.skills.length * 2)
}

/** The next skill to work on: the first open one that is not ready yet, in route order */
export const nextSkill = (plan: StudyPlan): PlanSkill | undefined => activeSkills(plan).find((s) => skillStage(s) !== 'ready')

export const isPlanDone = (plan: StudyPlan): boolean => plan.skills.length > 0 && plan.skills.every((s) => s.fixed)

/** Immutable update of one skill of a plan */
export function updateSkill(plan: StudyPlan, skillId: string, change: Partial<PlanSkill>, now: number): StudyPlan {
  return { ...plan, updatedAt: now, skills: plan.skills.map((s) => (s.skillId === skillId ? { ...s, ...change } : s)) }
}
