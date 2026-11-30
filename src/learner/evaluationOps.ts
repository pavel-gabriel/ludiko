/**
 * The evaluation report: where the child stands relative to their class, what is known, the gaps and the wrong
 * answers. Pure over (progress, profile, subject); nothing is written.
 */
import { levelKey, placementResult, type PlacementState } from '@/engine/diagnostic';
import { getSkillsBySubject } from '@/engine/content/registry';
import type { Grade, SubjectId } from '@/engine/types';
import type { ChildProfile, ProfileProgress } from '@/profiles/types';
import type { EvaluationReport, EvaluationVerdict, Level, PlacementSummary } from './contract';

/** At or below this many things to catch up, a child is "close" to the class level */
export const NEAR_MAX_MISSING = 3;
/** Mastered skills of a later grade that make "above the class" */
export const AHEAD_MIN_SKILLS = 2;
export const KNOWN_SHOWN = 8;

export interface VerdictInput {
  /** The child's class */
  grade: Grade;
  /** Level the evaluation checked against */
  target: Level;
  /** Level reached (PlacementSummary.level) */
  reached: Level | null;
  missingCount: number;
  /** Skills of a grade above `grade` that the child already masters */
  aheadCount?: number;
}

/**
 * The headline verdict:
 *  - no gaps and the target level reached: "at" the class level, or "above" with later-grade skills mastered;
 *  - a few gaps (≤ NEAR_MAX_MISSING), or the level reached is still inside the class's grade: "near";
 *  - otherwise "below": working at an earlier level.
 */
export function verdictFor(input: VerdictInput): EvaluationVerdict {
  const { grade, target, reached, missingCount } = input;
  const reachedKey = reached ? levelKey(reached) : -1;
  const base = { grade, reached, missingCount };
  if (missingCount === 0 && reachedKey >= levelKey(target)) {
    return { ...base, kind: (input.aheadCount ?? 0) >= AHEAD_MIN_SKILLS ? 'above' : 'at' };
  }
  if (missingCount <= NEAR_MAX_MISSING || (reached !== null && reached.grade >= grade)) return { ...base, kind: 'near' };
  return { ...base, kind: 'below' };
}

/** Mastered skills of the subject above the child's grade (practised ahead of the class) */
function aheadCount(progress: ProfileProgress, subject: SubjectId, grade: Grade): number {
  return getSkillsBySubject(subject).filter((s) => s.grade > grade && progress.skills[s.id]?.state === 'mastered').length;
}

/** The report of a finished evaluation, or undefined when there is none */
export function buildEvaluationReport(
  progress: ProfileProgress,
  profile: ChildProfile,
  subject: SubjectId,
): EvaluationReport | undefined {
  const rec = progress.placements?.[subject];
  const summary: PlacementSummary | undefined = rec?.summary;
  if (!rec || rec.completedAt === undefined || !summary) return undefined;

  let known: string[] = [];
  let scopeCount = 0;
  let knownCount = 0;
  try {
    const result = placementResult(rec.state as PlacementState);
    const ids = Object.keys(result.skillStates);
    const mastered = ids.filter((id) => result.skillStates[id].state === 'mastered');
    scopeCount = ids.length;
    knownCount = mastered.length;
    const skills = new Map(getSkillsBySubject(subject).map((s) => [s.id, s]));
    known = mastered
      .sort((a, b) => levelKey(skills.get(b) ?? { grade: 0, semester: 1 }) - levelKey(skills.get(a) ?? { grade: 0, semester: 1 }) || (a < b ? -1 : 1))
      .slice(0, KNOWN_SHOWN);
  } catch {
    /* an old or odd stored state: the report still has the summary */
  }

  const log = rec.log ?? [];
  return {
    subject,
    completedAt: rec.completedAt,
    verdict: verdictFor({
      grade: profile.grade,
      target: rec.target,
      reached: summary.level,
      missingCount: summary.missingCount,
      aheadCount: aheadCount(progress, subject, profile.grade),
    }),
    target: rec.target,
    statement: summary.statement,
    estimatedWeeks: summary.estimatedWeeks,
    gaps: [...summary.gaps],
    known,
    scopeCount,
    knownCount,
    answeredCount: log.length,
    mistakes: log.filter((e) => !e.correct),
  };
}
