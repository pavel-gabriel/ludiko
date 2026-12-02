/**
 * Learner service contract — the ONLY bridge between the learning engine
 * (src/engine/{mastery,diagnostic,planner}) + profile storage (src/profiles) and the UI.
 *
 * UI code imports `learnerService` from '@/learner' and never calls the engine or
 * profileService progress functions directly. See docs/PLAN.md §4 and docs/ENGINE.md.
 */
import type { Grade, Item, ItemResult, ItemType, Semester, SkillState, SubjectId } from '@/engine/types';
import type { MissionStepKind } from './missionKinds';

export type { MissionStepKind };

/* ------------------------------------------------------------------ */
/*  Persisted additions to ProfileProgress (src/profiles/types.ts)     */
/* ------------------------------------------------------------------ */

export interface Level {
  grade: Grade;
  semester: Semester;
}

/** Saved placement for one subject; `state` is the engine's plain-JSON placement state */
export interface PlacementRecord {
  subject: SubjectId;
  /** Level the child was checked against (declared grade, school-calendar semester) */
  target: Level;
  state: unknown;
  startedAt: number;
  updatedAt: number;
  completedAt?: number;
  summary?: PlacementSummary;
  /**
   * What the child answered during this placement, the last PLACEMENT_LOG_MAX first-try answers, so the
   * evaluation report can show the mistakes ("Vezi greșelile"). Synced with the family account like the rest
   * of the progress (strict size caps in firestore.rules, see docs/PARENT_SYNC.md).
   */
  log?: PlacementLogEntry[];
}

/** Entries kept per placement (the oldest are dropped first) */
export const PLACEMENT_LOG_MAX = 60;

/**
 * One answered placement item: a compact, privacy-safe snapshot (the question as shown, never free text from the
 * child beyond the answer value). Every text field is capped (evaluationLog.ts).
 */
export interface PlacementLogEntry {
  /** epoch ms of the answer */
  at: number;
  skillId: string;
  /** Item type ('choice', 'number-input', ...) */
  type: string;
  prompt: string;
  /** The options as shown, when the item has any */
  options?: string[];
  /** The correct answer as text */
  correctText: string;
  /** The child's answer as text */
  answerText: string;
  /** Right on the first try */
  correct: boolean;
}

export interface PlacementSummary {
  subject: SubjectId;
  level: Level;
  /** Deepest unmet prerequisites first */
  gaps: string[];
  missingCount: number;
  estimatedWeeks: number;
  /** Parent-facing sentence, both languages */
  statement: { ro: string; en: string };
}

export interface LevelHistoryEntry {
  at: number;
  level: Level;
  missingCount: number;
}

export interface MissionStep {
  kind: MissionStepKind;
  skillId: string;
  itemCount: number;
  done: boolean;
  /** Accuracy of the session that completed the step (0..1) */
  accuracy?: number;
}

export interface Mission {
  /** YYYY-MM-DD (local) — one mission per subject per day */
  day: string;
  subject: SubjectId;
  steps: MissionStep[];
  estimatedSeconds: number;
  completedAt?: number;
}

/* ------------------------------------------------------------------ */
/*  Evaluation report ("Ce știu?"): level vs. the child's grade        */
/* ------------------------------------------------------------------ */

/**
 * Where the child stands relative to their class, per subject (derived from the placement summary):
 *  above  no gaps and already knows content of a later grade
 *  at     no gaps at the class level
 *  near   a few things to catch up (3 or fewer, or the level is within the class's grade)
 *  below  working at an earlier grade's level
 */
export type EvaluationVerdictKind = 'above' | 'at' | 'near' | 'below';

export interface EvaluationVerdict {
  kind: EvaluationVerdictKind;
  /** The child's class (declared grade) */
  grade: Grade;
  /** Level reached (grade, semester); null: even the first semester with content is incomplete */
  reached: Level | null;
  /** Things still to catch up */
  missingCount: number;
}

export interface EvaluationReport {
  subject: SubjectId;
  completedAt: number;
  verdict: EvaluationVerdict;
  /** Level the evaluation checked against */
  target: Level;
  /** Parent-facing sentence, both languages (the placement summary's statement) */
  statement: { ro: string; en: string };
  estimatedWeeks: number;
  /** Skill ids still to learn, deepest prerequisites first */
  gaps: string[];
  /** Skill ids the child already knows (in scope), highest level first, at most 8 */
  known: string[];
  /** How many in-scope skills the evaluation covered, and how many of them are known */
  scopeCount: number;
  knownCount: number;
  /** Probe answers kept in the log (0 for an evaluation done before the log existed) */
  answeredCount: number;
  /** The wrong answers, in the order they were given */
  mistakes: PlacementLogEntry[];
}

/* ------------------------------------------------------------------ */
/*  Read models for the UI                                            */
/* ------------------------------------------------------------------ */

export interface ProbeRequest {
  done: false;
  skillId: string;
  /** Items to show for this probe (usually 3) */
  itemCount: number;
  /** 0..1 rough progress through the placement, for a progress bar */
  progress: number;
}

export interface PlacementDone {
  done: true;
  summary: PlacementSummary;
}

/**
 * placementNext answer for a subject with nothing to check at the child's grade (e.g. geography for a
 * grade I child: its content starts in grade IV). No placement is created or completed.
 */
export interface PlacementUnavailable {
  done: false;
  unavailable: true;
  /** Grade the subject's content starts at (undefined: no content at all) */
  minGrade: Grade | undefined;
}

export interface SkillMapNode {
  skillId: string;
  grade: Grade;
  semester: Semester;
  state: SkillState;
  pMastery: number;
  prerequisites: string[];
  /** Playable now: all prerequisites at least practised */
  unlocked: boolean;
  dueForReview: boolean;
  /**
   * Position on the subject's island route (0-based; src/engine/planner/route.ts): prerequisites first,
   * then (grade, semester), then authored order. getSkillMap returns the nodes in this order.
   */
  route?: number;
  /** Mastered by the level check and not practised since: "already known", skipped on the route */
  known?: boolean;
  /** The next island on the route: what the planner introduces next (at most one node per subject) */
  next?: boolean;
}

export interface ParentSummary {
  profileId: string;
  subjects: {
    subject: SubjectId;
    /** Latest placement summary, if a placement was completed */
    placement?: PlacementSummary;
    /** Where the evaluation stands: not started, started (resumable) or finished */
    evaluation: 'none' | 'inProgress' | 'done';
    /** Verdict vs. the child's grade, once the evaluation is finished */
    verdict?: EvaluationVerdict;
    /** Skills that became practised/mastered in the last 7 days */
    improved: string[];
    /** Next skills the planner will work on */
    nextUp: string[];
    masteredCount: number;
    totalSkills: number;
  }[];
  /** Number of distinct play days in the last 7 days (gentle streak) */
  playDaysThisWeek: number;
  /** One offline tip for parents, both languages */
  tip: { ro: string; en: string };
}

/* ------------------------------------------------------------------ */
/*  Service                                                           */
/* ------------------------------------------------------------------ */

export interface AttemptMeta {
  /** Second try after an explanation in the same session — counts, but does not move pMastery */
  retry: boolean;
  mode: 'practice' | 'sprint' | 'check' | 'placement';
}

/* --- daily bits (docs/NOTIFICATIONS.md §1) --- */

export type BitKind = 'warmup' | 'island' | 'challenge';

export interface BitStep {
  /** Index of the stored mission step this part of the bit completes (use with completeMissionStep) */
  stepIndex: number;
  skillId: string;
  /** Items to play for this part (a bit is 4–6 items; a mastery check keeps its own count) */
  itemCount: number;
  kind: MissionStepKind;
}

/** A ~3-minute slice of today's stored mission, small enough for a short attention span */
export interface Bit {
  /** Position in today's list of bits (0-based); the route is /learn/bit/:subject/:index */
  index: number;
  kind: BitKind;
  /** Mission day (YYYY-MM-DD) the steps belong to */
  day: string;
  steps: BitStep[];
  /** Sum of the steps' itemCount */
  itemCount: number;
  /** All of the bit's mission steps are done */
  done: boolean;
}

/* --- class assignments (docs/CLASSROOM.md §4): an extra bit, "Tema de la clasă" --- */

/** One assigned skill with the child's own state; done = practised or mastered */
export interface AssignmentSkill {
  skillId: string;
  state: SkillState;
  done: boolean;
}

/** A teacher's assignment as the child sees it on /learn. Done-ness is derived from skill states, never stored. */
export interface AssignmentBit {
  kind: 'assignment';
  assignmentId: string;
  title: string;
  subject: SubjectId;
  /** YYYY-MM-DD */
  dueDay: string;
  /** Whole local days until dueDay: 0 = today, negative = past due */
  daysLeft: number;
  skills: AssignmentSkill[];
  doneCount: number;
  total: number;
  done: boolean;
  /** Not done and past the due day (shown gently: "you can still do it") */
  overdue: boolean;
}

/* --- daily plan across subjects ("Biții de azi", docs/NOTIFICATIONS.md §1) --- */

/**
 * One bit of today's plan. `index` is the position in the plan (0-based). The rest is the subject's own Bit
 * (steps, kind, done) and `bitIndex` is its position in getTodayBits(subject), so the route is
 * /learn/bit/:subject/:bitIndex?plan=1 and completion is completeMissionStep as usual.
 * The evaluation ("Ce știu?", placement) is NOT part of the plan: only subjects with a finished evaluation
 * contribute bits.
 */
export type PlanBit = Bit & {
  subject: SubjectId;
  source: 'mission';
  bitIndex?: number;
};

/**
 * The child's plan for one local day: up to 3 bits (Matematică, Limba română, a rotating subject), only from
 * subjects whose evaluation is finished. Empty while no subject has been evaluated.
 */
export interface TodayPlan {
  /** YYYY-MM-DD (local) */
  day: string;
  bits: PlanBit[];
}

export interface LearnerService {
  /**
   * Today's plan across subjects: Bit 1 Matematică, Bit 2 Limba română, Bit 3 a subject that rotates by day
   * from the child's current others (eng, stiinte, logic, ist, geo, civ, bio, fiz, chim), preferring one with due
   * reviews or gaps. Only subjects with a FINISHED evaluation appear (the evaluation itself is a separate
   * section of /learn, never a plan bit), each a slice of that subject's stored mission. Composed once per day
   * and stored on this device (recomposed when a subject's evaluation finishes or is redone), so re-reads give
   * the same bits; `done` is derived from the mission steps, never stored. Offline, no network.
   */
  getTodayPlan(profileId: string, now?: number): Promise<TodayPlan>;

  /**
   * Today's bits (1–3), derived from the stored mission: stable for the day, offline too.
   * Completing a bit = completeMissionStep for each of its steps. undefined if no placement yet.
   */
  getTodayBits(profileId: string, subject: SubjectId, now?: number): Promise<Bit[] | undefined>;

  /** Semester for a date by the Romanian school calendar (Sep–Jan = 1, Feb–Aug = 2) */
  schoolSemester(now?: number): Semester;

  /** Record one answered item: counters, playDays, and (unless retry/placement) the mastery update */
  recordItemResult(profileId: string, item: Item, result: ItemResult, meta: AttemptMeta): Promise<void>;

  /**
   * A finished exam simulation (src/exam): feeds every answered item into mastery in ONE write, as if
   * practised once (docs/EXAM_PRACTICE.md §5). Per-item calls with mode 'check' only keep the play-day streak.
   */
  recordExamResults(profileId: string, entries: { item: Item; correct: boolean }[]): Promise<void>;

  /** Apply a finished mastery check for a skill; returns whether it was passed */
  applyMasteryCheck(
    profileId: string,
    skillId: string,
    results: boolean[],
    itemType: ItemType,
  ): Promise<{ passed: boolean }>;

  /* --- placement ("Verifică-te"), resumable across days --- */
  getPlacement(profileId: string, subject: SubjectId): Promise<PlacementRecord | undefined>;
  /** Start (or resume if one is in progress) and return the next probe or the final result */
  placementNext(
    profileId: string,
    subject: SubjectId,
    now?: number,
  ): Promise<ProbeRequest | PlacementDone | PlacementUnavailable>;
  /** Record the answers for one probe (true = correct, in order) */
  placementRecord(profileId: string, subject: SubjectId, skillId: string, results: boolean[]): Promise<void>;
  /** Discard a placement so it can be redone */
  resetPlacement(profileId: string, subject: SubjectId): Promise<void>;
  /** The profile's grade changed (already saved): evaluations restart for the new grade, skill progress stays */
  restartForGrade(profileId: string, now?: number): Promise<void>;
  /**
   * The report of a finished evaluation: verdict vs. the child's grade, known skills, gaps and the wrong
   * answers from the log. undefined when the subject has no finished evaluation.
   */
  getEvaluationReport(profileId: string, subject: SubjectId, now?: number): Promise<EvaluationReport | undefined>;

  /* --- daily mission --- */
  /** Today's mission (planned once per day and stored); undefined if placement not done yet */
  getTodayMission(profileId: string, subject: SubjectId, now?: number): Promise<Mission | undefined>;
  completeMissionStep(
    profileId: string,
    subject: SubjectId,
    day: string,
    stepIndex: number,
    accuracy: number,
  ): Promise<Mission>;

  /* --- read models --- */
  getSkillMap(profileId: string, subject: SubjectId, now?: number): Promise<SkillMapNode[]>;
  getLevelHistory(profileId: string, subject: SubjectId): Promise<LevelHistoryEntry[]>;
  getParentSummary(profileId: string, now?: number): Promise<ParentSummary>;

  /**
   * Assignments from the child's class, from the locally cached copy (works offline; refreshed in the
   * background by src/classroom/syncGate). Empty when the profile has no classLink. Open ones first.
   */
  getClassAssignments(profileId: string, now?: number): Promise<AssignmentBit[]>;
}
