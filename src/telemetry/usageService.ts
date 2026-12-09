/**
 * Admin only: reads the `telemetry` documents of a period (firestore.rules lets only an admin read them).
 * Paginated; stops at MAX_DOCS and says so, so the admin page never silently shows a partial picture.
 */
import { collection, getDocs, limit, orderBy, query, startAfter, where, Timestamp } from 'firebase/firestore'
import type { DocumentData, Query, QuerySnapshot, QueryDocumentSnapshot } from 'firebase/firestore'
import { db } from '@/services/firebase'
import { decodeDoc } from './encode'
import { TELEMETRY_COLLECTION } from './types'
import type { TelemetryDoc } from './types'

export const PAGE = 500
export const MAX_DOCS = 3000

export interface UsageLoad {
  docs: TelemetryDoc[]
  /** more documents exist than were read (the newest MAX_DOCS are shown) */
  truncated: boolean
}

/** Documents created at or after `sinceMs`, newest first */
export async function loadTelemetry(sinceMs: number, maxDocs = MAX_DOCS): Promise<UsageLoad> {
  const docs: TelemetryDoc[] = []
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null
  let truncated = false
  for (;;) {
    const q: Query<DocumentData> = query(
      collection(db, TELEMETRY_COLLECTION),
      where('createdAt', '>=', Timestamp.fromMillis(sinceMs)),
      orderBy('createdAt', 'desc'),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(PAGE),
    )
    const snap: QuerySnapshot<DocumentData> = await getDocs(q)
    for (const d of snap.docs) {
      const data = d.data()
      const created = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : undefined
      docs.push(decodeDoc({ ...data, createdAt: created }))
    }
    if (snap.size < PAGE) break
    if (docs.length >= maxDocs) { truncated = true; break }
    cursor = snap.docs[snap.docs.length - 1]
  }
  return { docs: docs.slice(0, maxDocs), truncated }
}
