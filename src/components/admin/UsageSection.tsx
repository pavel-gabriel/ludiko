import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { loadTelemetry, type UsageLoad } from '@/telemetry/usageService';
import UsageView from './UsageView';

/* "Statistici de utilizare": the anonymous usage stats (src/telemetry, docs/ADMIN.md "Usage stats").
   Lazy-loaded by AdminDashboard, so none of this is in the app's first bundle. */

const DAY = 86_400_000;
/** Documents before the period are read too: they tell a new device from a returning one */
const LOOKBACK_DAYS = 30;

const PERIODS = [
  { id: 'today', days: 1 },
  { id: 'd7', days: 7 },
  { id: 'd30', days: 30 },
  { id: 'd90', days: 90 },
] as const;
type PeriodId = (typeof PERIODS)[number]['id'];

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export default function UsageSection({ load = loadTelemetry }: { load?: (sinceMs: number) => Promise<UsageLoad> }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<PeriodId>('d7');
  const [data, setData] = useState<UsageLoad | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const range = useMemo(() => {
    const days = PERIODS.find((p) => p.id === period)!.days;
    const from = startOfToday() - (days - 1) * DAY;
    return { from, to: Date.now() + 60_000 };
    // recomputed when the period changes (a new fetch starts at the same time)
  }, [period]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    load(range.from - LOOKBACK_DAYS * DAY)
      .then((r) => { if (!cancelled) { setData(r); setLoading(false); } })
      .catch(() => { if (!cancelled) { setError(true); setLoading(false); } });
    return () => { cancelled = true; };
  }, [range, load]);

  return (
    <section aria-label={t('usage.title')} data-testid="usage-section">
      <div className="mb-4">
        <h1 className="text-2xl font-bold">{t('usage.title')}</h1>
        <p className="text-sm text-gray-500">{t('usage.subtitle')}</p>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label={t('usage.period.label')}>
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={period === p.id}
            onClick={() => setPeriod(p.id)}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
              period === p.id ? 'bg-ludiko-purple text-purple-900' : 'bg-gray-100 hover:bg-gray-200'
            }`}
          >
            {t(`usage.period.${p.id}`)}
          </button>
        ))}
      </div>

      {loading && <p className="py-8 text-center text-gray-400" aria-live="polite">{t('usage.loading')}</p>}
      {error && <p className="py-8 text-center text-red-400" role="alert">{t('usage.loadError')}</p>}
      {!loading && !error && data && (
        <UsageView docs={data.docs} from={range.from} to={range.to} truncated={data.truncated} />
      )}
    </section>
  );
}
