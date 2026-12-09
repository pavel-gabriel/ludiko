/**
 * Study plans live ONLY on this device, per child profile: localStorage (memory when it is blocked), never synced,
 * never in a cloud document (docs/PRIVACY_DATA_MAP.md D18). Capped: the newest MAX_PLANS plans, none older than
 * MAX_PLAN_AGE_DAYS. Everything read back is validated field by field (answers through the evaluation log's
 * sanitiser), so a hand-edited or old entry can never reach the UI as something else.
 */
import { sanitizeEntry } from '@/learner/evaluationLogCodec'
import { MAX_PLANS, MAX_PLAN_AGE_DAYS, MAX_PLAN_SKILLS, MAX_WRONG_PER_SKILL, type PlanSkill, type StudyPlan, type Tally } from './types'
import { track } from '@/telemetry/track'

const DAY_MS = 86_400_000
export const storageKey = (profileId: string): string => `ludiko-studyplans-${profileId}`
const memory = new Map<string, StudyPlan[]>()
/** Profiles whose plans could not be written to localStorage: their memory copy is the truth */
const memoryOnly = new Set<string>()

const num = (v: unknown, max = 1000): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : undefined)
const text = (v: unknown, max = 80): string | undefined => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : undefined)

function tallyOf(v: unknown): Tally | undefined {
  const r = v as Partial<Tally> | null
  const c = num(r?.correct)
  const t = num(r?.total)
  return c !== undefined && t !== undefined ? { correct: Math.min(c, t), total: t } : undefined
}

function skillOf(raw: unknown): PlanSkill | undefined {
  const r = raw as Record<string, unknown> | null
  const skillId = text(r?.skillId)
  const before = tallyOf(r?.before)
  if (!r || !skillId || !before) return undefined
  const wrong = Array.isArray(r.wrong) ? r.wrong.map(sanitizeEntry).filter((e): e is NonNullable<typeof e> => !!e).slice(0, MAX_WRONG_PER_SKILL) : []
  const practised = tallyOf(r.practised)
  const after = tallyOf(r.after)
  return {
    skillId,
    wrong,
    before,
    learned: r.learned === true,
    fixed: r.fixed === true,
    rounds: num(r.rounds, 50) ?? 0,
    ...(practised ? { practised } : {}),
    ...(after ? { after } : {}),
  }
}

/** Validate one stored plan; undefined when it is not one */
export function sanitizePlan(raw: unknown): StudyPlan | undefined {
  const r = raw as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || r.v !== 1) return undefined
  const id = text(r.id, 120)
  const source = r.source
  const createdAt = num(r.createdAt, 1e15)
  const updatedAt = num(r.updatedAt, 1e15)
  if (!id || (source !== 'evaluation' && source !== 'challenge' && source !== 'exam' && source !== 'mission')) return undefined
  if (createdAt === undefined || updatedAt === undefined || !Array.isArray(r.skills)) return undefined
  const skills = r.skills.map(skillOf).filter((s): s is PlanSkill => !!s).slice(0, MAX_PLAN_SKILLS)
  if (skills.length === 0) return undefined
  const rt = r.retest as { at?: unknown; before?: unknown; after?: unknown } | undefined
  const before = tallyOf(rt?.before)
  const after = tallyOf(rt?.after)
  const at = num(rt?.at, 1e15)
  const ref = text(r.ref)
  const subject = text(r.subject, 20)
  const completedAt = num(r.completedAt, 1e15)
  return {
    v: 1,
    id,
    source,
    ...(ref ? { ref } : {}),
    ...(subject ? { subject: subject as StudyPlan['subject'] } : {}),
    createdAt,
    updatedAt,
    skills,
    ...(before && after && at !== undefined ? { retest: { at, before, after } } : {}),
    ...(completedAt !== undefined ? { completedAt } : {}),
  }
}

/** Newest first, none older than the age cap, at most MAX_PLANS */
export function prune(plans: readonly StudyPlan[], now: number): StudyPlan[] {
  return [...plans]
    .filter((p) => now - p.updatedAt <= MAX_PLAN_AGE_DAYS * DAY_MS)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_PLANS)
}

function read(profileId: string): StudyPlan[] {
  try {
    const raw = localStorage.getItem(storageKey(profileId))
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.map(sanitizePlan).filter((p): p is StudyPlan => !!p)
    }
    // storage works and holds nothing (never written, or cleared by the browser): memory only counts when it was the only place to write to
    if (!memoryOnly.has(profileId)) return []
  } catch {
    /* storage blocked: fall through to memory */
  }
  return memory.get(profileId) ?? []
}

function write(profileId: string, plans: StudyPlan[]): void {
  memory.set(profileId, plans)
  try {
    if (plans.length) localStorage.setItem(storageKey(profileId), JSON.stringify(plans))
    else localStorage.removeItem(storageKey(profileId))
    memoryOnly.delete(profileId)
  } catch {
    memoryOnly.add(profileId) // the memory copy stays
  }
}

/** All plans of a profile, newest first (expired ones are dropped for good) */
export function listPlans(profileId: string, now: number = Date.now()): StudyPlan[] {
  const all = read(profileId)
  const kept = prune(all, now)
  if (kept.length !== all.length) write(profileId, kept)
  return kept
}

export const getPlan = (profileId: string, id: string, now?: number): StudyPlan | undefined => listPlans(profileId, now).find((p) => p.id === id)

/** Insert or replace a plan (by id) */
export function savePlan(profileId: string, plan: StudyPlan): void {
  const before = read(profileId).find((p) => p.id === plan.id)
  // anonymous usage stats: subject only (src/telemetry, opt-out in Settings)
  if (!before) track('plan_new', { subject: plan.subject })
  else if (before.completedAt === undefined && plan.completedAt !== undefined) track('plan_done', { subject: plan.subject })
  const others = read(profileId).filter((p) => p.id !== plan.id)
  write(profileId, prune([plan, ...others], plan.updatedAt))
}

/** The stored plan with this id, or the new one saved: opening the same results twice never makes a second plan */
export function ensurePlan(profileId: string, plan: StudyPlan): StudyPlan {
  const existing = read(profileId).find((p) => p.id === plan.id)
  if (existing) return existing
  savePlan(profileId, plan)
  return plan
}

export function deletePlan(profileId: string, id: string): void {
  write(profileId, read(profileId).filter((p) => p.id !== id))
}

export function clearPlans(profileId: string): void {
  memory.delete(profileId)
  memoryOnly.delete(profileId)
  try {
    localStorage.removeItem(storageKey(profileId))
  } catch {
    /* ignore */
  }
}

/** Plans with something left to fix */
export const openPlans = (profileId: string, now?: number): StudyPlan[] => listPlans(profileId, now).filter((p) => !p.completedAt)

/** Skill ids still open in any plan (the daily planner prefers them) */
export function openPlanSkillIds(profileId: string, now?: number): string[] {
  return [...new Set(openPlans(profileId, now).flatMap((p) => p.skills.filter((s) => !s.fixed).map((s) => s.skillId)))]
}
