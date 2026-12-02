/**
 * Evaluation log codec: capping, sanitising, merging and the cloud string form. No content registry here, so the
 * parent-account merge (part of the app's first load) stays small. Building entries lives in evaluationLog.ts.
 */
import { PLACEMENT_LOG_MAX, type PlacementLogEntry } from './contract';

export const LOG_TEXT_MAX = 200;
export const LOG_OPTION_MAX = 80;
export const LOG_OPTIONS_MAX = 8;
export const LOG_SHORT_MAX = 60;
/** The cloud string is bounded by this many characters (firestore.rules uses the same number) */
export const LOG_JSON_MAX = 60000;

export const cut = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Append, keeping the newest PLACEMENT_LOG_MAX */
export function appendLog(log: PlacementLogEntry[] | undefined, entry: PlacementLogEntry): PlacementLogEntry[] {
  return [...(log ?? []), entry].slice(-PLACEMENT_LOG_MAX);
}

/** Validate one unknown value into an entry (field by field: unknown keys never get through) */
export function sanitizeEntry(raw: unknown): PlacementLogEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? cut(v, max) : undefined);
  const skillId = str(r.skillId, LOG_SHORT_MAX);
  const type = str(r.type, LOG_SHORT_MAX);
  const prompt = str(r.prompt, LOG_TEXT_MAX);
  const correctText = str(r.correctText, LOG_TEXT_MAX);
  const answer = str(r.answerText, LOG_TEXT_MAX);
  if (!skillId || !type || prompt === undefined || correctText === undefined || answer === undefined) return undefined;
  if (typeof r.at !== 'number' || !Number.isFinite(r.at) || typeof r.correct !== 'boolean') return undefined;
  const options = Array.isArray(r.options)
    ? r.options.filter((o): o is string => typeof o === 'string').slice(0, LOG_OPTIONS_MAX).map((o) => cut(o, LOG_OPTION_MAX))
    : [];
  return {
    at: r.at,
    skillId,
    type,
    prompt,
    ...(options.length ? { options } : {}),
    correctText,
    answerText: answer,
    correct: r.correct,
  };
}

export function sanitizeLog(raw: unknown): PlacementLogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeEntry).filter((e): e is PlacementLogEntry => !!e).slice(-PLACEMENT_LOG_MAX);
}

/** Two logs of the same placement (two devices): union by entry, oldest first, newest PLACEMENT_LOG_MAX kept */
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function mergeLogs(a: PlacementLogEntry[] | undefined, b: PlacementLogEntry[] | undefined): PlacementLogEntry[] {
  // one side has nothing: the other log stays exactly as it was (answer order kept)
  if (!a?.length || !b?.length) return [...(a?.length ? a : b ?? [])].slice(-PLACEMENT_LOG_MAX);
  const byKey = new Map<string, PlacementLogEntry>();
  for (const e of [...(a ?? []), ...(b ?? [])]) byKey.set(`${e.at}|${e.skillId}|${e.prompt}`, e);
  return [...byKey.values()]
    // a total order (time, prompt, skill, then the whole entry): merging two devices gives the same log either way
    .sort((x, y) => x.at - y.at || cmp(x.prompt, y.prompt) || cmp(x.skillId, y.skillId) || cmp(JSON.stringify(x), JSON.stringify(y)))
    .slice(-PLACEMENT_LOG_MAX);
}

/** The cloud form of a log: one bounded JSON string (empty log: undefined) */
export function encodeLog(log: PlacementLogEntry[] | undefined): string | undefined {
  const clean = sanitizeLog(log);
  if (clean.length === 0) return undefined;
  let kept = clean;
  let json = JSON.stringify(kept);
  while (json.length > LOG_JSON_MAX && kept.length > 1) {
    kept = kept.slice(1);
    json = JSON.stringify(kept);
  }
  return json.length > LOG_JSON_MAX ? undefined : json;
}

export function decodeLog(json: unknown): PlacementLogEntry[] {
  if (typeof json !== 'string' || json.length > LOG_JSON_MAX) return [];
  try {
    return sanitizeLog(JSON.parse(json));
  } catch {
    return [];
  }
}
