/** Placement ("Verifică-te") flow over the engine's resumable state. Works inside updateProgress. */
import {
  createPlacement,
  evaluate,
  levelFromKey,
  levelKey,
  levelStatement,
  nextProbe,
  placementResult,
  progressFromPlacement,
  recordProbe,
  type PlacementResult,
  type PlacementState,
} from '@/engine/diagnostic';
import { getSkill } from '@/engine/content/registry';
import type { Grade, Item, ItemResult, SubjectId } from '@/engine/types';
import { isSubjectAvailable, subjectMinGrade } from './availability';
import type { ChildProfile, ProfileProgress } from '@/profiles/types';
import type { Level, PlacementDone, PlacementRecord, PlacementSummary, PlacementUnavailable, ProbeRequest } from './contract';
import { appendLog, buildLogEntry } from './evaluationLog';
import { toDayString } from '@/profiles/profileService';
import { currentLevel, placementTarget } from './time';
import { learningWindow, windowSkills } from './window';

const FIRST_LEVEL: Level = { grade: 0, semester: 1 };

function isEngineState(s: unknown): s is PlacementState {
  const st = s as Partial<PlacementState> | null;
  return !!st && st.version === 1 && typeof st.graph === 'object' && Array.isArray(st.history) && Array.isArray(st.anchors);
}

/**
 * The level a placement for `subject` checks the child against, or null when there is nothing to check:
 * the subject starts above the child's grade, or has no skills at or below the level. Normally
 * placementTarget; early in a semester that can fall below the subject's first skill (grade IV geography
 * in September), so the current level is the fallback. Never a placement over zero skills.
 */
export function placementLevelFor(profile: ChildProfile, subject: SubjectId, now: number): Level | null {
  if (!isSubjectAvailable(subject, profile.grade)) return null;
  // only the learning window counts (window.ts): nothing below G−1/2 is evaluated
  const skills = windowSkills(subject, profile.grade);
  for (const level of [placementTarget(profile.grade, now), currentLevel(profile.grade, now)]) {
    if (skills.some((s) => levelKey(s) <= levelKey(level))) return level;
  }
  return null;
}

/** Create a fresh placement record against `target` (see placementLevelFor). */
export function newPlacementRecord(subject: SubjectId, target: Level, now: number, profileGrade: Grade = target.grade): PlacementRecord {
  // scope: the learning window's floor (grade G−1, semester 2) up to the target; never lower
  const state = createPlacement(windowSkills(subject, profileGrade), {
    grade: target.grade,
    semester: target.semester,
    subject,
    floor: learningWindow(profileGrade).from,
  });
  return { subject, target, state, startedAt: now, updatedAt: now };
}

/**
 * Rough 0..1 progress: probes done / (probes done + anchors still to probe), never 1 before the end.
 * Descents after a failure can add a few probes, so the bar may stall but stays inside [0, 0.95].
 */
export function placementProgress(state: PlacementState): number {
  const done = state.history.length;
  const ev = evaluate(state);
  const cfg = state.config;
  const remainingAnchors = state.anchors.filter((a) => {
    const e = ev[a];
    if (e.status === 'pass' || e.status === 'fail' || e.status === 'inferred-fail') return false;
    if (e.status === 'inferred-pass' && e.confidence >= cfg.anchorSkipConfidence) return false;
    return true;
  }).length;
  const total = Math.min(cfg.maxProbes, done + Math.max(1, remainingAnchors));
  return Math.min(0.95, Math.max(0, done / Math.max(1, total)));
}

export function buildSummary(subject: SubjectId, result: PlacementResult): PlacementSummary {
  // The caller decided the placement is over (resolved or out of budget): never say "not finished"
  const final = { ...result, complete: true };
  return {
    subject,
    level:
      result.level ?? (result.floor && levelKey(result.floor) > 0 ? levelFromKey(levelKey(result.floor) - 1) : FIRST_LEVEL),
    gaps: [...result.gaps],
    missingCount: result.missingCount,
    estimatedWeeks: result.estimatedWeeks,
    statement: { ro: levelStatement(final, 'ro'), en: levelStatement(final, 'en') },
  };
}

/** Merge placement-derived records into progress; skills with real mastery evidence are never overwritten. */
export function seedProgress(progress: ProfileProgress, result: PlacementResult, now: number): void {
  for (const [id, seed] of Object.entries(progressFromPlacement(result, now))) {
    const existing = progress.skills[id];
    if (existing && existing.attempts > 0 && existing.state !== 'unknown') continue;
    // keep counters written by placement-mode attempts
    progress.skills[id] = { ...seed, attempts: existing?.attempts ?? 0, correct: existing?.correct ?? 0 };
  }
}

/** Next probe for the stored placement, or finish it (first time: summary, seeding, level history). */
export function advancePlacement(
  progress: ProfileProgress,
  profile: ChildProfile,
  subject: SubjectId,
  now: number,
): ProbeRequest | PlacementDone | PlacementUnavailable {
  const existing = progress.placements?.[subject];
  if (existing?.completedAt !== undefined && existing.summary) return { done: true, summary: existing.summary };
  // nothing to check at this child's level: no record is created, nothing is "completed"
  const target = placementLevelFor(profile, subject, now);
  if (!target) return { done: false, unavailable: true, minGrade: subjectMinGrade(subject) };
  const placements = (progress.placements ??= {});
  let rec = placements[subject];
  if (!rec || !isEngineState(rec.state)) rec = placements[subject] = newPlacementRecord(subject, target, now, profile.grade);

  const state = rec.state as PlacementState;
  const next = nextProbe(state);
  if (!next.done) {
    return { done: false, skillId: next.skillId, itemCount: next.itemsWanted, progress: placementProgress(state) };
  }

  const result = placementResult(state);
  const summary = buildSummary(subject, result);
  seedProgress(progress, result, now);
  const history = (progress.levelHistory ??= {});
  history[subject] = [...(history[subject] ?? []), { at: now, level: summary.level, missingCount: summary.missingCount }];
  rec.summary = summary;
  rec.completedAt = now;
  rec.updatedAt = now;
  return { done: true, summary };
}

/** Probes answered so far in a stored placement (0 when none) */
export function placementProbeCount(rec: PlacementRecord | undefined): number {
  return rec && isEngineState(rec.state) ? rec.state.history.length : 0;
}

export function recordPlacementProbe(
  progress: ProfileProgress,
  subject: SubjectId,
  skillId: string,
  results: boolean[],
  now: number,
): void {
  const rec = progress.placements?.[subject];
  if (!rec || !isEngineState(rec.state)) throw new Error(`no placement in progress for "${subject}"`);
  if (rec.completedAt !== undefined) return; // already finished: late answers are ignored
  rec.state = recordProbe(rec.state, skillId, results);
  rec.updatedAt = now;
}

/**
 * Keep the answer in the placement's log (last PLACEMENT_LOG_MAX) so the report can show the mistakes.
 * Only while the placement of the item's subject is in progress; anything else is ignored.
 */
export function logPlacementAnswer(progress: ProfileProgress, item: Item, result: ItemResult, now: number): void {
  const subject = getSkill(item.skillId)?.subject;
  const rec = subject ? progress.placements?.[subject] : undefined;
  if (!rec || rec.completedAt !== undefined) return;
  const entry = buildLogEntry(item, result, now);
  if (entry) rec.log = appendLog(rec.log, entry);
}

/**
 * The child's grade changed: every evaluation was made for the old grade (another learning window, another
 * verdict), so each one becomes a fresh, not-started evaluation for the new grade (a later `startedAt` wins in
 * the family merge over the old one). A subject with nothing to check at the new grade loses its record.
 * Skill progress, stars and the level history stay; today's missions are replanned.
 */
export function restartEvaluationsForGrade(progress: ProfileProgress, profile: ChildProfile, now: number): void {
  for (const subject of Object.keys(progress.placements ?? {}) as SubjectId[]) {
    const target = placementLevelFor(profile, subject, now);
    if (target) progress.placements![subject] = newPlacementRecord(subject, target, now, profile.grade);
    else delete progress.placements![subject];
  }
  const today = toDayString(now);
  if (progress.missions) progress.missions = progress.missions.filter((m) => m.day !== today);
}
