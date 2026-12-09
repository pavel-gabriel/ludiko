/**
 * Implementation of the LearnerService contract (src/learner/contract.ts).
 *
 * Persistence is IndexedDB via src/profiles (offline, no Firebase); every write is a serialised
 * read-modify-write through `updateProgress`. Time comes from `Date.now()` unless the contract
 * method takes `now`.
 */
import { applyMasteryCheck as engineMasteryCheck } from '@/engine/mastery';
import { getSkill } from '@/engine/content/registry';
import { ensureContentForSkills } from '@/engine/content/packs';
import type { SubjectId } from '@/engine/types';
import {
  applyAttemptCounters,
  getProfile,
  getProgress,
  markPlayDay,
  toDayString,
  updateProgress,
} from '@/profiles/profileService';
import type { ChildProfile } from '@/profiles/types';
import type { LearnerService, Mission } from './contract';
import { readCachedAssignments } from '@/classroom/assignmentCache';
import { deriveAssignmentBits } from './assignmentOps';
import { deriveBits } from './bitOps';
import { masteryAfterItem, stampStateChange, withPrior } from './masteryOps';
import { ensureMission, findMission, missionCeiling } from './missionOps';
import { advancePlacement, logPlacementAnswer, recordPlacementProbe, restartEvaluationsForGrade } from './placementOps';
import { buildEvaluationReport } from './evaluationOps';
import { buildParentSummary, buildSkillMap } from './readModels';
import { readStoredPlan, writeStoredPlan } from './planStore';
import { resolvePlan } from './planOps';
import { schoolSemester } from './time';
import { track } from '@/telemetry/track';
import type { SkillProgress } from '@/profiles/types';

async function requireProfile(profileId: string): Promise<ChildProfile> {
  const profile = await getProfile(profileId);
  if (!profile) throw new Error(`profile not found: ${profileId}`);
  return profile;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Usage stats (src/telemetry): a skill ("island") became mastered. Subject only, never the profile. */
function noteMastered(prev: SkillProgress | undefined, next: SkillProgress | undefined, skillId: string): void {
  if (next?.state === 'mastered' && prev?.state !== 'mastered') {
    const subject = getSkill(skillId)?.subject;
    if (subject) track('island', { subject });
  }
}

export const learnerService: LearnerService = {
  schoolSemester,

  async recordItemResult(profileId, item, result, meta) {
    const now = Date.now();
    await updateProgress(profileId, (progress) => {
      markPlayDay(progress, now);
      // Mastery checks: applyMasteryCheck owns attempts/correct/mastery for the whole check,
      // so per-item calls in 'check' mode only keep the play-day streak (no double counting).
      if (meta.mode === 'check') return;
      if (meta.retry || meta.mode === 'placement') {
        // counts as an attempt, but must not move pMastery
        applyAttemptCounters(progress, item.skillId, result.correct, now);
        if (meta.mode === 'placement' && !meta.retry) logPlacementAnswer(progress, item, result, now);
        return;
      }
      const prev = progress.skills[item.skillId];
      progress.skills[item.skillId] = masteryAfterItem(prev, item, result.correct, now);
      noteMastered(prev, progress.skills[item.skillId], item.skillId);
    });
  },

  async recordExamResults(profileId, entries) {
    if (entries.length === 0) return;
    const now = Date.now();
    await updateProgress(profileId, (progress) => {
      markPlayDay(progress, now);
      for (const { item, correct } of entries) {
        const prev = progress.skills[item.skillId];
        progress.skills[item.skillId] = masteryAfterItem(prev, item, correct, now);
        noteMastered(prev, progress.skills[item.skillId], item.skillId);
      }
    });
  },

  async applyMasteryCheck(profileId, skillId, results, itemType) {
    const skill = getSkill(skillId);
    if (!skill) throw new Error(`unknown skill: ${skillId}`);
    const now = Date.now();
    return updateProgress(profileId, (progress) => {
      markPlayDay(progress, now);
      const prev = progress.skills[skillId];
      const { record, passed } = engineMasteryCheck(withPrior(prev), results, skill.masteryCheck, { itemType, now });
      const next = stampStateChange(prev, record, now);
      if (passed) delete next.checkFailedAt;
      else next.checkFailedAt = now;
      progress.skills[skillId] = next;
      noteMastered(prev, next, skillId);
      return { passed };
    });
  },

  /* --- placement --- */

  async getPlacement(profileId, subject) {
    const rec = (await getProgress(profileId)).placements?.[subject];
    return rec ? clone(rec) : undefined;
  },

  async placementNext(profileId, subject, now = Date.now()) {
    const profile = await requireProfile(profileId);
    let started = false;
    let completed = false;
    const next = await updateProgress(profileId, (progress) => {
      const before = progress.placements?.[subject];
      const probe = advancePlacement(progress, profile, subject, now);
      const after = progress.placements?.[subject];
      started = before === undefined && after !== undefined;
      completed = before?.completedAt === undefined && after?.completedAt !== undefined;
      return probe;
    });
    // usage stats (src/telemetry): subject, grade and the verdict KIND only, never the child's answers
    if (started) track('eval_start', { subject, grade: profile.grade });
    if (completed) {
      void learnerService.getEvaluationReport(profileId, subject).then((report) => {
        if (report) track('eval_done', { subject, grade: report.verdict.grade, verdict: report.verdict.kind });
      }).catch(() => {});
    }
    // The page plays the probe synchronously: load its skill's content pack first (docs/ENGINE.md "Content packs")
    if (next && 'skillId' in next && typeof next.skillId === 'string') await ensureContentForSkills([next.skillId]);
    return next;
  },

  async placementRecord(profileId, subject, skillId, results) {
    const now = Date.now();
    await updateProgress(profileId, (progress) => recordPlacementProbe(progress, subject, skillId, results, now));
  },

  async restartForGrade(profileId, now = Date.now()) {
    const profile = await requireProfile(profileId);
    await updateProgress(profileId, (progress) => restartEvaluationsForGrade(progress, profile, now));
  },

  async resetPlacement(profileId, subject) {
    await updateProgress(profileId, (progress) => {
      if (progress.placements) delete progress.placements[subject]; // level history stays
    });
  },

  async getEvaluationReport(profileId, subject) {
    const [progress, profile] = await Promise.all([getProgress(profileId), requireProfile(profileId)]);
    const report = buildEvaluationReport(progress, profile, subject);
    return report ? clone(report) : undefined;
  },

  /* --- missions --- */

  async getTodayMission(profileId, subject, now = Date.now()) {
    const profile = await requireProfile(profileId);
    const mission = await updateProgress(profileId, (progress): Mission | undefined => {
      if (progress.placements?.[subject]?.completedAt === undefined) return undefined;
      return clone(ensureMission(progress, profile, subject, now));
    });
    // Steps generate items and show explanations synchronously: load their content packs first
    if (mission) await ensureContentForSkills(mission.steps.map((s) => s.skillId));
    return mission;
  },

  async getTodayPlan(profileId, now = Date.now()) {
    const profile = await requireProfile(profileId);
    const stored = readStoredPlan(profileId);
    const { plan, composed } = await updateProgress(profileId, (progress) =>
      resolvePlan(progress, profile, stored?.day === toDayString(now) ? stored : undefined, now),
    );
    if (composed) writeStoredPlan(profileId, composed);
    return plan;
  },

  async getTodayBits(profileId, subject, now = Date.now()) {
    const mission = await learnerService.getTodayMission(profileId, subject, now);
    return mission && deriveBits(mission);
  },

  async completeMissionStep(profileId, subject: SubjectId, day, stepIndex, accuracy) {
    return updateProgress(profileId, (progress) => {
      const mission = findMission(progress, subject, day);
      if (!mission) throw new Error(`no ${subject} mission for ${day}`);
      const step = mission.steps[stepIndex];
      if (!step) throw new Error(`mission step ${stepIndex} does not exist`);
      const wasDone = step.done;
      step.done = true;
      step.accuracy = Math.min(1, Math.max(0, Number.isFinite(accuracy) ? accuracy : 0));
      if (mission.completedAt === undefined && mission.steps.every((s) => s.done)) mission.completedAt = Date.now();
      if (!wasDone) track('daily_bit', { subject, kind: step.kind });
      return clone(mission);
    });
  },

  /* --- read models --- */

  async getSkillMap(profileId, subject, now = Date.now()) {
    const [progress, profile] = await Promise.all([getProgress(profileId), getProfile(profileId)]);
    // the same ceiling as the planner, so the map's "next island" is the one the mission introduces
    const ceiling = profile ? missionCeiling(profile, progress.placements?.[subject]?.target, now) : undefined;
    return buildSkillMap(progress, subject, now, { ceiling, grade: profile?.grade });
  },

  async getLevelHistory(profileId, subject) {
    return clone((await getProgress(profileId)).levelHistory?.[subject] ?? []);
  },

  async getParentSummary(profileId, now = Date.now()) {
    const profile = await requireProfile(profileId);
    return buildParentSummary(await getProgress(profileId), profile, now);
  },

  async getClassAssignments(profileId, now = Date.now()) {
    const profile = await getProfile(profileId);
    if (!profile?.classLink) return [];
    const cached = readCachedAssignments(profile.classLink.classId);
    if (cached.length === 0) return [];
    const progress = await getProgress(profileId);
    return deriveAssignmentBits(cached, (id) => progress.skills[id]?.state, now);
  },
};
