/**
 * Daily plan composition across subjects (docs/NOTIFICATIONS.md §1). Pure given (progress, profile, stored plan,
 * now), apart from storing missions through `ensureMission` like getTodayMission does.
 *
 *   Bit 1  Matematică
 *   Bit 2  Limba română
 *   Bit 3  a subject from the child's other current ones (eng, stiinte, logic, ist, geo, civ, bio, fiz, chim), rotating by day
 *
 * Only subjects with a FINISHED evaluation contribute a bit: the evaluation ("Ce știu?") is its own section of
 * /learn and never a plan bit. A bit is a slice of the subject's stored mission (deriveBits). While nothing has
 * been evaluated the plan is empty, and the home asks the child to start with the evaluation.
 */
import type { Grade, SubjectId } from '@/engine/types';
import { windowSkills } from './window';
import { toDayString } from '@/profiles/profileService';
import type { ChildProfile, ProfileProgress } from '@/profiles/types';
import { isSubjectAvailable, isSubjectCurrent } from './availability';
import { deriveBits } from './bitOps';
import type { PlanBit, TodayPlan } from './contract';
import { ensureMission } from './missionOps';
import type { StoredPlan, StoredPlanBit } from './planStore';
import { DAY_MS } from './time';

/** The subjects that always take bit 1 and bit 2, in order */
export const PLAN_CORE_SUBJECTS: readonly SubjectId[] = ['mat', 'rom'];
/** Candidates for the rotating bit 3 */
export const PLAN_ROTATING_SUBJECTS: readonly SubjectId[] = ['eng', 'stiinte', 'logic', 'ist', 'geo', 'civ', 'bio', 'fiz', 'chim'];

/** Whole days since 1970-01-01 of a YYYY-MM-DD local day: a stable number to rotate by */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export const evaluationDone = (progress: ProfileProgress, subject: SubjectId): boolean =>
  progress.placements?.[subject]?.completedAt !== undefined;

/** Subjects with a finished evaluation, sorted: a stored plan is only valid while this set is unchanged */
export function evaluatedSubjects(progress: ProfileProgress): SubjectId[] {
  return (Object.keys(progress.placements ?? {}) as SubjectId[]).filter((s) => evaluationDone(progress, s)).sort();
}

/** One stored choice for `subject`, or undefined when the subject offers nothing today (not evaluated, no bits) */
function chooseBit(
  progress: ProfileProgress,
  profile: ChildProfile,
  subject: SubjectId,
  day: string,
  now: number,
): StoredPlanBit | undefined {
  if (!isSubjectAvailable(subject, profile.grade) || !evaluationDone(progress, subject)) return undefined;
  const bits = deriveBits(ensureMission(progress, profile, subject, now));
  if (bits.length === 0) return undefined;
  // rotate through the bits still to do, so new material, reviews and checks all get their turn
  const pool = bits.filter((b) => !b.done);
  const from = pool.length ? pool : bits;
  return { subject, source: 'mission', bitIndex: from[dayNumber(day) % from.length].index };
}

/** A subject "has work" when it has gaps or reviews due */
function hasWork(progress: ProfileProgress, grade: Grade, subject: SubjectId, now: number): boolean {
  return windowSkills(subject, grade).some((s) => {
    const rec = progress.skills[s.id];
    return !!rec && (rec.state === 'gap' || (rec.nextReview !== undefined && rec.nextReview <= now));
  });
}

/** The evaluated rotating subjects in the order they should be tried today */
export function rotatingOrder(progress: ProfileProgress, profile: ChildProfile, day: string, now: number): SubjectId[] {
  const available = PLAN_ROTATING_SUBJECTS.filter((s) => isSubjectCurrent(s, profile.grade) && evaluationDone(progress, s));
  const busy = available.filter((s) => hasWork(progress, profile.grade, s, now));
  const pool = busy.length ? busy : available;
  if (pool.length === 0) return [];
  const start = dayNumber(day) % pool.length;
  return [...pool.slice(start), ...pool.slice(0, start)];
}

export function composePlan(progress: ProfileProgress, profile: ChildProfile, now: number): StoredPlan {
  const day = toDayString(now);
  const bits: StoredPlanBit[] = [];
  for (const subject of PLAN_CORE_SUBJECTS) {
    const bit = chooseBit(progress, profile, subject, day, now);
    if (bit) bits.push(bit);
  }
  for (const subject of rotatingOrder(progress, profile, day, now)) {
    const bit = chooseBit(progress, profile, subject, day, now);
    if (bit) {
      bits.push(bit);
      break;
    }
  }
  return { day, evaluated: evaluatedSubjects(progress), bits };
}

/** Turn stored choices into bits with their live `done` state; choices that no longer apply are dropped. */
function expand(progress: ProfileProgress, profile: ChildProfile, stored: StoredPlan, now: number): PlanBit[] {
  const out: PlanBit[] = [];
  for (const choice of stored.bits) {
    if (choice.source !== 'mission') continue; // plans stored before the evaluation moved out of the plan
    if (!isSubjectAvailable(choice.subject, profile.grade) || !evaluationDone(progress, choice.subject)) continue;
    const bits = deriveBits(ensureMission(progress, profile, choice.subject, now));
    const bit = bits.find((b) => b.index === choice.bitIndex);
    if (bit) out.push({ ...bit, index: out.length, subject: choice.subject, source: 'mission', bitIndex: bit.index });
  }
  return out;
}

const sameSet = (a: readonly string[] | undefined, b: readonly string[]) =>
  !!a && a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Today's plan: the stored one when it is for today and the set of evaluated subjects has not changed since,
 * else a new one (a finished or redone evaluation brings that subject's bit in or out; choices already made for
 * the other subjects are kept). `composed` is set when the caller must store it.
 */
export function resolvePlan(
  progress: ProfileProgress,
  profile: ChildProfile,
  stored: StoredPlan | undefined,
  now: number,
): { plan: TodayPlan; composed?: StoredPlan } {
  const day = toDayString(now);
  const today = stored && stored.day === day ? stored : undefined;
  if (today && sameSet(today.evaluated, evaluatedSubjects(progress))) {
    return { plan: { day, bits: expand(progress, profile, today, now) } };
  }
  const fresh = composePlan(progress, profile, now);
  if (today) {
    // keep yesterday-of-this-moment's choices for subjects that are still planned
    const kept = new Map(today.bits.filter((b) => b.source === 'mission').map((b) => [b.subject, b]));
    fresh.bits = fresh.bits.map((b) => kept.get(b.subject) ?? b);
  }
  return { plan: { day, bits: expand(progress, profile, fresh, now) }, composed: fresh };
}
