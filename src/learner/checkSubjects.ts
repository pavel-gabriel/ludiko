/**
 * Which subjects the "Hai să vedem ce știi" call to action tracks for a child (landing page and /learn):
 * subjects whose content continues at the child's grade (primary-only ones such as Științe leave for grade V+)
 * and that have something to check at the child's level right now. Same rule the daily plan uses, so the
 * card and the plan never disagree. Pure; reads only the content registry.
 */
import type { SubjectId } from '@/engine/types';
import type { ChildProfile, ProfileProgress } from '@/profiles/types';
import { isSubjectAvailable, isSubjectCurrent } from './availability';
import { placementLevelFor } from './placementOps';

export type CheckState = 'none' | 'inProgress' | 'done';

/** Grades V and up follow the daily rotation (a primary-only subject such as Științe leaves); younger ones: any subject with content */
const offered = (subject: SubjectId, grade: number) => (grade >= 5 ? isSubjectCurrent(subject, grade) : isSubjectAvailable(subject, grade));

export function checkSubjects(profile: ChildProfile, subjects: readonly SubjectId[], now = Date.now()): SubjectId[] {
  return subjects.filter((s) => offered(s, profile.grade) && placementLevelFor(profile, s, now) !== null);
}

export function checkStateOf(progress: Pick<ProfileProgress, 'placements'>, subject: SubjectId): CheckState {
  const rec = progress.placements?.[subject];
  if (rec?.completedAt !== undefined) return 'done';
  // a fresh record (e.g. after a grade change) with no answer yet is not started
  const answered = (rec?.state as { history?: unknown[] } | undefined)?.history?.length ?? 0;
  return rec && answered > 0 ? 'inProgress' : 'none';
}
