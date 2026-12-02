/**
 * The learning window: what learning (daily challenges, islands, evaluation) works on for a child of grade G.
 * From semester 2 of grade G−1 to semester 1 of grade G+1, never lower or higher (grade III → II/2 … IV/1).
 * Clamped to the content range (pregătitoare/1 … VIII/2). Free play ("Exerciții din materii") is not limited.
 */
import { levelFromKey, levelKey } from '@/engine/diagnostic';
import { getSkillsBySubject } from '@/engine/content/registry';
import type { Grade, Skill, SubjectId } from '@/engine/types';
import type { Level } from './contract';

const FIRST_KEY = levelKey({ grade: 0, semester: 1 });
const LAST_KEY = levelKey({ grade: 8, semester: 2 });

export interface LearningWindow {
  from: Level;
  to: Level;
}

export function learningWindow(grade: Grade): LearningWindow {
  const g = levelKey({ grade, semester: 1 });
  return {
    from: levelFromKey(Math.max(FIRST_KEY, g - 1)),
    to: levelFromKey(Math.min(LAST_KEY, g + 2)),
  };
}

export function inLearningWindow(level: Level, grade: Grade): boolean {
  const w = learningWindow(grade);
  const k = levelKey(level);
  return k >= levelKey(w.from) && k <= levelKey(w.to);
}

/** The subject's skills inside the child's learning window (content order kept) */
export function windowSkills(subject: SubjectId, grade: Grade): Skill[] {
  return getSkillsBySubject(subject).filter((s) => inLearningWindow(s, grade));
}
