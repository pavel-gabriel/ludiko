/**
 * The evaluation answer log: a compact snapshot of each answered placement item (question as shown, the child's
 * answer, the correct answer), kept on the PlacementRecord so the report can list the mistakes.
 *
 * Privacy: only values the app itself produced (option texts, a typed number / gap value, an order of cards).
 * Every text is capped (LOG_TEXT_MAX); at most PLACEMENT_LOG_MAX entries are kept per placement. Because the log
 * also travels with the parent account, `encodeLog` / `decodeLog` give the cloud a single bounded string and
 * `decodeLog` re-sanitises whatever comes back (the rules can only bound its size).
 */
import { getSkill } from '@/engine/content/registry';
import type { CardContent, Item, ItemResponse, ItemResult, VisualSpec } from '@/engine/types';
import { buildReportSnapshot } from '@/services/reportSnapshot';
import { PLACEMENT_LOG_MAX, type PlacementLogEntry } from './contract';

export const LOG_TEXT_MAX = 200;
export const LOG_OPTION_MAX = 80;
export const LOG_OPTIONS_MAX = 8;
export const LOG_SHORT_MAX = 60;
/** The cloud string is bounded by this many characters (firestore.rules uses the same number) */
export const LOG_JSON_MAX = 60000;

const cut = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
const money = (bani: number) => (bani >= 100 ? `${bani / 100} lei` : `${bani} bani`);

/** A drawn visual in words / emoji, so a question or option that is only a picture still reads in the report */
export function visualText(v: VisualSpec): string {
  switch (v.kind) {
    case 'objects':
      return v.icon.repeat(Math.min(30, Math.max(0, v.count)));
    case 'money':
      return v.amounts.map(money).join(' + ');
    case 'clock':
      return `ceas: ${v.hours}:${String(v.minutes).padStart(2, '0')}`;
    case 'number-line':
      return `dreapta numerică de la ${v.from} la ${v.to}`;
    case 'base10-blocks':
      return `${v.hundreds ?? 0} sute, ${v.tens ?? 0} zeci, ${v.ones ?? 0} unități`;
    case 'fraction':
      return `${v.numerator}/${v.denominator}`;
    case 'shape':
      return `figură: ${v.shape}${v.sides?.length ? ` (laturi ${v.sides.join(', ')}${v.unit ? ` ${v.unit}` : ''})` : ''}`;
    case 'ruler':
      return `riglă până la ${v.to} ${v.unit}${v.objectEnd !== undefined ? `, obiect de la ${v.from ?? 0} la ${v.objectEnd}` : ''}`;
    case 'grid':
      return v.cells.map((c) => c ?? '?').join(' ');
    case 'image':
      return v.media.alt.ro;
  }
}

const cardText = (c: CardContent | undefined): string => c?.text?.ro?.trim() || (c?.visual ? visualText(c.visual) : '');
const TF = (v: boolean) => (v ? 'Adevărat' : 'Fals');

/** The child's answer as plain text, per item type */
export function answerText(item: Item, r: ItemResponse): string {
  switch (r.type) {
    case 'choice':
    case 'picture-choice':
    case 'listen-and-answer': {
      const opts = (item as { options?: CardContent[] }).options ?? [];
      return cardText(opts.find((o) => o.id === r.selectedId));
    }
    case 'hotspot': {
      const regions = (item as { regions?: { id: string; label?: { ro: string } }[] }).regions ?? [];
      return regions.find((x) => x.id === r.selectedId)?.label?.ro ?? '';
    }
    case 'true-false':
      return TF(r.value);
    case 'number-input':
      return String(r.value);
    case 'fill-gap':
      return r.value;
    case 'order': {
      const cards = (item as { cards?: CardContent[] }).cards ?? [];
      const by = new Map(cards.map((c) => [c.id, c]));
      return r.order.map((id) => cardText(by.get(id))).join(' → ');
    }
    case 'sort': {
      const it = item as { cards?: CardContent[]; categories?: { id: string; label: { ro: string } }[] };
      const by = new Map((it.cards ?? []).map((c) => [c.id, c]));
      const cat = new Map((it.categories ?? []).map((c) => [c.id, c.label.ro]));
      return Object.entries(r.placement)
        .map(([card, c]) => `${cardText(by.get(card))} → ${cat.get(c) ?? ''}`)
        .join('; ');
    }
    case 'match': {
      const it = item as { pairs?: { left: CardContent; right: CardContent }[] };
      const left = new Map((it.pairs ?? []).map((p) => [p.left.id, p.left]));
      const right = new Map((it.pairs ?? []).map((p) => [p.right.id, p.right]));
      return Object.entries(r.pairs)
        .map(([l, rr]) => `${cardText(left.get(l))} = ${cardText(right.get(rr))}`)
        .join('; ');
    }
    case 'read-and-answer': {
      const qs = (item as { questions?: Item[] }).questions ?? [];
      return qs.map((q) => (r.answers[q.id] ? answerText(q, r.answers[q.id]) : '')).join(' | ');
    }
  }
}

/** The log entry for one answered item; undefined for an unknown skill */
export function buildLogEntry(item: Item, result: ItemResult, now: number): PlacementLogEntry | undefined {
  if (!getSkill(item.skillId)) return undefined;
  const snap = buildReportSnapshot(item, 'placement', '/learn/check');
  if (!snap) return undefined;
  // a picture in the question / the options is written out (emoji, amounts, clock time, ...)
  const picture = item.visual ? visualText(item.visual) : '';
  let options = snap.options;
  let correct = snap.correct;
  if (item.type === 'choice' || item.type === 'picture-choice' || item.type === 'listen-and-answer') {
    options = item.options.map(cardText);
    correct = cardText(item.options.find((o) => o.id === item.correctId));
  }
  const entry: PlacementLogEntry = {
    at: now,
    skillId: cut(item.skillId, LOG_SHORT_MAX),
    type: cut(item.type, LOG_SHORT_MAX),
    prompt: cut(picture ? `${snap.prompt} ${picture}` : snap.prompt, LOG_TEXT_MAX),
    correctText: cut(correct, LOG_TEXT_MAX),
    answerText: cut(answerText(item, result.response).trim(), LOG_TEXT_MAX),
    correct: result.correct === true,
  };
  if (options?.length) entry.options = options.slice(0, LOG_OPTIONS_MAX).map((o) => cut(o, LOG_OPTION_MAX));
  return entry;
}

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
export function mergeLogs(a: PlacementLogEntry[] | undefined, b: PlacementLogEntry[] | undefined): PlacementLogEntry[] {
  const byKey = new Map<string, PlacementLogEntry>();
  for (const e of [...(a ?? []), ...(b ?? [])]) byKey.set(`${e.at}|${e.skillId}|${e.prompt}`, e);
  return [...byKey.values()]
    .sort((x, y) => x.at - y.at || (x.prompt < y.prompt ? -1 : x.prompt > y.prompt ? 1 : 0))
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
