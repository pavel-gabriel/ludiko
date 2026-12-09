/**
 * Sending documents to Firestore over plain `fetch` (REST, no SDK, unauthenticated: request.auth == null).
 * One request in flight at a time, exponential backoff, every error swallowed. The caller keeps what was not sent.
 */
import { commitBody, commitUrl } from './encode.ts'
import type { WireDoc } from './types.ts'

export interface FirestoreConfig {
  projectId: string
  apiKey: string
}

/** sent: stored (or already there); drop: the server refused it for good (rules / bad data); retry: try again later */
export type SendResult = 'sent' | 'drop' | 'retry'

export async function sendDoc(
  fetchFn: typeof fetch,
  cfg: FirestoreConfig,
  doc: WireDoc,
  keepalive = false,
): Promise<SendResult> {
  try {
    const res = await fetchFn(commitUrl(cfg.projectId, cfg.apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(commitBody(cfg.projectId, doc)),
      keepalive,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
    if (res.ok || res.status === 409) return 'sent' // 409 ALREADY_EXISTS: an earlier try arrived after all
    if (res.status === 429 || res.status >= 500 || res.status === 408) return 'retry'
    return 'drop'
  } catch {
    return 'retry' // offline, blocked, aborted
  }
}

/** 30 s, 1 min, 2 min ... up to 1 h after `failures` failed rounds in a row; 0 failures = no wait */
export function backoffMs(failures: number): number {
  if (failures <= 0) return 0
  return Math.min(3_600_000, 30_000 * 2 ** (failures - 1))
}

export interface SendRound {
  /** documents still to send after the round, in order */
  left: WireDoc[]
  /** the round ended on a retryable failure (back off) or a drop (also back off: the rules may not be deployed) */
  failed: boolean
}

/**
 * Sends the documents one by one, oldest first, stopping at the first failure. A refused ("drop") document is
 * removed so it cannot block the queue, but the round still counts as failed (slows the next try down).
 */
export async function sendAll(
  fetchFn: typeof fetch,
  cfg: FirestoreConfig,
  docs: WireDoc[],
  keepalive = false,
): Promise<SendRound> {
  const left = [...docs]
  while (left.length > 0) {
    const r = await sendDoc(fetchFn, cfg, left[0], keepalive)
    if (r === 'sent') { left.shift(); continue }
    if (r === 'drop') { left.shift(); return { left, failed: true } }
    return { left, failed: true }
  }
  return { left, failed: false }
}
