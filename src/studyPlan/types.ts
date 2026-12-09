/**
 * Study plan ("Planul meu de studiu") contract. See docs/ENGINE.md "Study plan".
 *
 * A plan is built after a test (level evaluation, Testul-fulger, exam practice) that had
 * at least one wrong answer. One plan per test run, one section per skill with a wrong answer, in learning-route
 * order. Everything here is plain JSON that lives ONLY on the device (localStorage, never synced; see
 * docs/PRIVACY_DATA_MAP.md D18): skill ids, the child's answers in the same bounded text form the evaluation log
 * uses, timestamps and progress counters.
 */
import type { PlacementLogEntry } from '@/learner/contract'
import type { SubjectId } from '@/engine/types'

/** One answered item in its compact, sanitised text form (the evaluation log entry; evaluationLogCodec.ts) */
export type StudyAnswer = PlacementLogEntry

export type PlanSource = 'evaluation' | 'challenge' | 'exam' | 'mission'

export interface Tally {
  correct: number
  total: number
}

export interface PlanSkill {
  skillId: string
  /** The wrong answers that brought the skill into the plan (latest round, at most MAX_WRONG_PER_SKILL) */
  wrong: StudyAnswer[]
  /** The original test: how this skill went there (the "Înainte" of the comparison) */
  before: Tally
  /** The child saw the lesson and the worked examples this round */
  learned: boolean
  /** Result of the practice set of this round (set when the set was finished) */
  practised?: Tally
  /** The latest re-test of this skill */
  after?: Tally
  /** Re-tested and good enough: no more work needed */
  fixed: boolean
  /** How many re-tests this skill went through */
  rounds: number
}

export interface StudyPlan {
  v: 1
  /** Stable per test run (a second visit to the same results finds the same plan) */
  id: string
  source: PlanSource
  /** Subject of an evaluation plan, exam id of an exam plan, ... (short, display only) */
  ref?: string
  subject?: SubjectId
  createdAt: number
  updatedAt: number
  /** Foundations first (src/engine/planner/route.ts) */
  skills: PlanSkill[]
  /** The latest re-test over the whole plan */
  retest?: { at: number; before: Tally; after: Tally }
  /** Every skill is fixed */
  completedAt?: number
}

/** Plans kept per profile, and for how long */
export const MAX_PLANS = 10
export const MAX_PLAN_AGE_DAYS = 60
/** Skills in one plan (the first ones in route order) and wrong answers kept per skill */
export const MAX_PLAN_SKILLS = 12
export const MAX_WRONG_PER_SKILL = 3
/** Skills worked on at the same time: the first open ones (route order); the rest unlock as these get fixed */
export const ACTIVE_SKILLS = 3
/** Items of the practice set per skill; re-test size */
export const PRACTICE_ITEMS = 5
export const RETEST_MAX_ITEMS = 12

/** Where a skill of the plan stands: what the child does next with it */
export type SkillStage = 'learn' | 'practise' | 'ready' | 'fixed'
