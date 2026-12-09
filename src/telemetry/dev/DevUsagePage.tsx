import { useCallback, useMemo } from 'react';
import UsageSection from '@/components/admin/UsageSection';
import type { UsageLoad } from '@/telemetry/usageService';
import { makeFixtureDocs } from './fixtures';

/**
 * Dev only (/dev/usage, not in the production build): the admin usage section on fixture data, so it can be
 * looked at and screenshotted without an admin sign-in.
 */
export default function DevUsagePage() {
  const now = useMemo(() => Date.now(), []);
  const docs = useMemo(() => makeFixtureDocs({ now, days: 40, devices: 45 }), [now]);
  const load = useCallback(
    async (sinceMs: number): Promise<UsageLoad> => ({ docs: docs.filter((d) => d.t0 >= sinceMs), truncated: false }),
    [docs],
  );
  return (
    <div className="page">
      <div className="card w-full max-w-5xl">
        <UsageSection load={load} />
      </div>
    </div>
  );
}
