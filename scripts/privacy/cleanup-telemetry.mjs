// Retention for the anonymous usage statistics (docs/PRIVACY_DATA_MAP.md C17, docs/ADMIN.md "Usage stats").
// Owner-run (GitHub Actions task `cleanup-telemetry`, or by hand), not scheduled.
// Usage: FIREBASE_SERVICE_ACCOUNT="$(cat key.json)" node scripts/privacy/cleanup-telemetry.mjs [--dry-run]
//
// Deletes telemetry/{id} when its server-set createdAt is older than 180 days. firestore.rules lets nobody
// update or delete these documents; this script (Admin SDK, bypasses the rules) is the only deleter.
// Needs a service account with the "Cloud Datastore User" role. --dry-run only counts.
// Never logs document contents (there are no names in them anyway): only counts.

import { fileURLToPath } from 'node:url';

export const COLLECTION = 'telemetry';
export const RETENTION_DAYS = 180;
export const PAGE_SIZE = 400;

/** The instant before which a document is too old: `now` minus 180 days. */
export function cutoffDate(now, days = RETENTION_DAYS) {
  return new Date(now.getTime() - days * 86_400_000);
}

const defaultLoaders = {
  async firebase(serviceAccountJson) {
    const { initializeApp, cert } = await import('firebase-admin/app');
    const { getFirestore, FieldPath } = await import('firebase-admin/firestore');
    const app = initializeApp({ credential: cert(JSON.parse(serviceAccountJson)) });
    return { db: getFirestore(app), FieldPath };
  },
};

/**
 * Pages through documents older than the cutoff, ordered by createdAt then document id, so the cursor stays
 * valid while earlier documents are deleted.
 */
export async function* oldPages(db, FieldPath, cutoff, pageSize = PAGE_SIZE) {
  let cursor = null;
  for (;;) {
    let query = db
      .collection(COLLECTION)
      .where('createdAt', '<', cutoff)
      .orderBy('createdAt')
      .orderBy(FieldPath.documentId())
      .limit(pageSize);
    if (cursor) query = query.startAfter(cursor);
    const snap = await query.get();
    if (snap.empty) return;
    yield snap.docs;
    if (snap.size < pageSize) return;
    cursor = snap.docs[snap.docs.length - 1];
  }
}

/** Entry point. Returns { exitCode, summary } and never calls process.exit itself, so it can be tested. */
export async function runCleanupTelemetry({
  env = process.env,
  argv = process.argv.slice(2),
  now = new Date(),
  log = console.log,
  error = console.error,
  deps = defaultLoaders,
} = {}) {
  const dryRun = argv.includes('--dry-run');
  if (!env.FIREBASE_SERVICE_ACCOUNT) {
    error('FIREBASE_SERVICE_ACCOUNT is not set (JSON of a service account with the "Cloud Datastore User" role)');
    return { exitCode: 1, summary: null };
  }
  try {
    JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    error('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
    return { exitCode: 1, summary: null };
  }

  const cutoff = cutoffDate(now);
  const summary = { scanned: 0, deleted: 0 };
  log(dryRun ? 'telemetry cleanup: dry run (no deletes)' : 'telemetry cleanup: deleting');
  log(`cutoff: documents created before ${cutoff.toISOString()} (${RETENTION_DAYS} days)`);

  try {
    const { db, FieldPath } = await deps.firebase(env.FIREBASE_SERVICE_ACCOUNT);
    for await (const docs of oldPages(db, FieldPath, cutoff)) {
      summary.scanned += docs.length;
      if (dryRun) continue;
      const batch = db.batch();
      for (const doc of docs) batch.delete(doc.ref);
      await batch.commit();
      summary.deleted += docs.length;
    }
  } catch (err) {
    error(`telemetry cleanup aborted: ${err?.message ?? err}`);
    return { exitCode: 1, summary };
  }

  log(
    `summary: to-delete=${summary.scanned} ` + (dryRun ? 'deleted=0 (dry run)' : `deleted=${summary.deleted}`),
  );
  return { exitCode: 0, summary };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { exitCode } = await runCleanupTelemetry();
  /* Firebase clients keep sockets open; exit explicitly so the CI job ends */
  process.exit(exitCode);
}
