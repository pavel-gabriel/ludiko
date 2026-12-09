import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  accessLog, aggregate, mergeSessions, shortId, toCsv,
  type BreakdownRow, type Session, type UsageStats,
} from '@/telemetry/aggregate';
import type { TelemetryDoc } from '@/telemetry/types';
import { registerUsageStrings } from './usageI18n';

registerUsageStrings();

/* Presentational: documents in, statistics out. No Firebase here (UsageSection loads the data), so tests and the
   dev fixture page render it directly. Charts are plain inline SVG: no chart library. */

const H2 = 'text-sm font-semibold text-gray-500 mb-3 uppercase tracking-wide';
const TH = 'px-2 py-1.5 text-left text-xs font-semibold text-gray-500 whitespace-nowrap';
const TD = 'px-2 py-1.5 text-sm align-top';

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

const fmtPct = (n: number) => `${Math.round(n)}%`;
const fmtNum = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function fmtWhen(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function Kpi({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`rounded-2xl p-3 ${tone} flex flex-col gap-0.5`} role="group" aria-label={`${label}: ${value}`}>
      <span className="text-xl font-bold leading-tight">{value}</span>
      <span className="text-xs font-medium opacity-80">{label}</span>
    </div>
  );
}

function Table({ head, children, label }: { head: string[]; children: React.ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-gray-50">
      <table className="w-full min-w-max" aria-label={label}>
        <thead>
          <tr>{head.map((h) => <th key={h} className={TH} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-white">{children}</tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ daily chart */

function DailyChart({ daily, label }: { daily: UsageStats['daily']; label: string }) {
  const { t } = useTranslation();
  const W = 640;
  const H = 150;
  const padL = 28;
  const padB = 20;
  const max = Math.max(1, ...daily.flatMap((d) => [d.devices, d.sessions]));
  const slot = (W - padL) / Math.max(1, daily.length);
  const bar = Math.max(2, Math.min(14, slot / 2 - 1));
  const y = (v: number) => H - padB - (v / max) * (H - padB - 8);
  const every = Math.ceil(daily.length / 8);
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={label}>
        <line x1={padL} y1={H - padB} x2={W} y2={H - padB} className="stroke-gray-300" />
        <text x={0} y={y(max) + 4} className="fill-gray-500" fontSize="10">{max}</text>
        <text x={0} y={H - padB + 4} className="fill-gray-500" fontSize="10">0</text>
        {daily.map((d, i) => {
          const x = padL + i * slot + slot / 2;
          return (
            <g key={d.day}>
              <title>{`${d.day}: ${d.devices} ${t('usage.daily.devices').toLowerCase()}, ${d.sessions} ${t('usage.daily.sessions').toLowerCase()}`}</title>
              <rect x={x - bar - 0.5} y={y(d.devices)} width={bar} height={H - padB - y(d.devices)} className="fill-purple-500" rx="1" />
              <rect x={x + 0.5} y={y(d.sessions)} width={bar} height={H - padB - y(d.sessions)} className="fill-sky-500" rx="1" />
              {i % every === 0 && (
                <text x={x} y={H - 5} textAnchor="middle" className="fill-gray-500" fontSize="9">{d.day.slice(5)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 flex gap-4 text-xs text-gray-600">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-purple-500" aria-hidden="true" />{t('usage.daily.devices')}</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-500" aria-hidden="true" />{t('usage.daily.sessions')}</span>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ heatmap */

function Heatmap({ grid }: { grid: number[][] }) {
  const { t } = useTranslation();
  const days = t('usage.heatmap.days', { returnObjects: true }) as string[];
  const max = Math.max(1, ...grid.flat());
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]" role="img" aria-label={t('usage.heatmap.title')}>
        <div className="ml-7 grid grid-cols-[repeat(24,minmax(0,1fr))] gap-px text-[9px] text-gray-500">
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 3 === 0 ? h : ''}</span>)}
        </div>
        {grid.map((row, wd) => (
          <div key={wd} className="flex items-center gap-1">
            <span className="w-6 text-[10px] text-gray-500">{days[wd]}</span>
            <div className="grid flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-px">
              {row.map((n, h) => (
                <span
                  key={h}
                  title={t('usage.heatmap.cell', { day: days[wd], hour: h, n })}
                  className="h-4 rounded-[2px] bg-purple-600"
                  style={{ opacity: n === 0 ? 0.06 : 0.2 + 0.8 * (n / max) }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ small tables */

function CountTable({ title, rows, valueLabel, tr }: { title: string; rows: { key: string; count: number }[]; valueLabel: string; tr?: (k: string) => string }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="mb-1 text-sm font-bold">{title}</h3>
      {rows.length === 0 ? <p className="text-xs text-gray-400">{t('usage.learning.none')}</p> : (
        <Table label={title} head={[title, valueLabel]}>
          {rows.map((r) => <tr key={r.key}><td className={TD}>{tr ? tr(r.key) : r.key}</td><td className={`${TD} text-right font-semibold`}>{r.count}</td></tr>)}
        </Table>
      )}
    </div>
  );
}

function BreakdownTable({ title, rows }: { title: string; rows: BreakdownRow[] }) {
  const { t } = useTranslation();
  return (
    <div>
      <h3 className="mb-1 text-sm font-bold">{title}</h3>
      <Table label={title} head={[title, t('usage.breakdown.devices'), t('usage.breakdown.sessions')]}>
        {rows.map((r) => (
          <tr key={r.key}>
            <td className={TD}>{r.key}</td>
            <td className={`${TD} text-right font-semibold`}>{r.devices}</td>
            <td className={`${TD} text-right`}>{r.sessions}</td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

/* ------------------------------------------------------------------ main view */

export interface UsageViewProps {
  docs: TelemetryDoc[];
  /** the period shown: [from, to) in epoch ms; documents before `from` only tell new from returning devices */
  from: number;
  to: number;
  truncated?: boolean;
  /** minutes east of UTC for days and hours; default: this browser's offset */
  offsetMin?: number;
}

export default function UsageView({ docs, from, to, truncated, offsetMin }: UsageViewProps) {
  const { t } = useTranslation();
  const offset = offsetMin ?? -new Date().getTimezoneOffset();
  const [device, setDevice] = useState<string | null>(null);

  const sessions = useMemo(() => mergeSessions(docs), [docs]);
  const stats = useMemo(() => aggregate(sessions, { from, to, offsetMin: offset }), [sessions, from, to, offset]);
  const inPeriod = useMemo(() => sessions.filter((s) => s.t0 >= from && s.t0 < to), [sessions, from, to]);
  const log = useMemo(() => accessLog(device ? sessions : inPeriod, { device: device ?? undefined, limit: 50 }), [device, sessions, inPeriod]);

  const subject = (s: string) => t(`learn.subject.${s}`, { defaultValue: s });
  const gameName = (g: string) => t(`usage.gameType.${g}`, { defaultValue: g });
  const ctxName = (c: string) => t(`usage.context.${c}`, { defaultValue: c });

  const download = () => {
    const blob = new Blob([toCsv(stats, offset)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ludiko-usage-${new Date(from).toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (stats.sessions === 0 && !device) {
    return <p className="py-6 text-center text-sm text-gray-400" data-testid="usage-empty">{t('usage.empty')}</p>;
  }

  const k = stats.kpis;
  return (
    <div className="space-y-8" data-testid="usage-view">
      {truncated && (
        <p className="rounded-xl bg-ludiko-yellow px-3 py-2 text-sm text-yellow-900" role="status" data-testid="usage-truncated">
          {t('usage.truncated', { n: docs.length })}
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" onClick={download} className="min-h-[44px] rounded-xl bg-gray-100 px-4 py-2 text-sm font-semibold hover:bg-gray-200" data-testid="usage-csv">
          {t('usage.exportCsv')}
        </button>
      </div>

      {/* KPIs */}
      <section aria-label={t('usage.title')}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Kpi label={t('usage.kpi.devices')} value={String(k.devices)} tone="bg-ludiko-purple text-purple-900" />
          <Kpi label={t('usage.kpi.newDevices')} value={String(k.newDevices)} tone="bg-ludiko-green text-green-900" />
          <Kpi label={t('usage.kpi.returningDevices')} value={String(k.returningDevices)} tone="bg-ludiko-blue text-blue-900" />
          <Kpi label={t('usage.kpi.sessions')} value={String(k.sessions)} tone="bg-ludiko-blue text-blue-900" />
          <Kpi label={t('usage.kpi.avgSession')} value={fmtDur(k.avgSessionSec)} tone="bg-ludiko-yellow text-yellow-900" />
          <Kpi label={t('usage.kpi.medianSession')} value={fmtDur(k.medianSessionSec)} tone="bg-ludiko-yellow text-yellow-900" />
          <Kpi label={t('usage.kpi.pagesPerSession')} value={fmtNum(k.avgPagesPerSession)} tone="bg-ludiko-orange text-orange-900" />
          <Kpi label={t('usage.kpi.pwaShare')} value={fmtPct(k.pwaShare)} tone="bg-ludiko-orange text-orange-900" />
          <Kpi label={t('usage.kpi.games')} value={String(k.gamesPlayed)} tone="bg-ludiko-pink text-pink-900" />
          <Kpi label={t('usage.kpi.errors')} value={String(k.errors)} tone={k.errors > 0 ? 'bg-red-100 text-red-900' : 'bg-gray-100 text-gray-700'} />
        </div>
      </section>

      {/* Daily */}
      <section aria-label={t('usage.daily.title')}>
        <h2 className={H2}>{t('usage.daily.title')}</h2>
        <DailyChart daily={stats.daily} label={t('usage.daily.chartLabel')} />
      </section>

      {/* Access log */}
      <section aria-label={t('usage.access.title')}>
        <h2 className={H2}>{t('usage.access.title')}</h2>
        <p className="mb-2 text-xs text-gray-500">{t('usage.access.hint')}</p>
        {device && (
          <p className="mb-2 flex items-center gap-2 text-sm">
            <span className="rounded-full bg-ludiko-purple px-3 py-1 font-semibold" data-testid="usage-device-filter">{t('usage.access.filter', { id: shortId(device) })}</span>
            <button type="button" onClick={() => setDevice(null)} className="min-h-[44px] px-2 font-semibold text-purple-700 underline">{t('usage.access.clear')}</button>
          </p>
        )}
        {log.length === 0 ? <p className="text-sm text-gray-400">{t('usage.access.empty')}</p> : (
          <Table
            label={t('usage.access.title')}
            head={[t('usage.access.device'), t('usage.access.start'), t('usage.access.duration'), t('usage.access.platform'), t('usage.access.country'),
              t('usage.access.language'), t('usage.access.grade'), t('usage.access.pages'), t('usage.access.games')]}
          >
            {log.map((s) => <AccessRow key={s.id} s={s} onDevice={setDevice} gameName={gameName} />)}
          </Table>
        )}
      </section>

      {/* Pages */}
      <section aria-label={t('usage.pages.title')}>
        <h2 className={H2}>{t('usage.pages.title')}</h2>
        <Table label={t('usage.pages.title')} head={[t('usage.pages.route'), t('usage.pages.views'), t('usage.pages.total'), t('usage.pages.avg'), t('usage.pages.exits')]}>
          {stats.pages.map((p) => (
            <tr key={p.route}>
              <td className={`${TD} font-mono text-xs`}>{p.route}</td>
              <td className={`${TD} text-right font-semibold`}>{p.views}</td>
              <td className={`${TD} text-right`}>{fmtDur(p.totalSec)}</td>
              <td className={`${TD} text-right`}>{fmtDur(p.avgSec)}</td>
              <td className={`${TD} text-right`}>{p.exits}</td>
            </tr>
          ))}
        </Table>
      </section>

      {/* Games */}
      <section aria-label={t('usage.games.title')} className="space-y-4">
        <h2 className={H2}>{t('usage.games.title')}</h2>
        {stats.games.byTypeContext.length === 0 ? <p className="text-sm text-gray-400">{t('usage.learning.none')}</p> : (
          <Table label={t('usage.games.title')} head={[t('usage.games.game'), t('usage.games.context'), t('usage.games.plays'), t('usage.games.finished'), t('usage.games.avgTime'), t('usage.games.avgCorrect')]}>
            {stats.games.byTypeContext.map((g) => (
              <tr key={`${g.type}|${g.ctx}`}>
                <td className={TD}>{gameName(g.type)}</td>
                <td className={TD}>{ctxName(g.ctx)}</td>
                <td className={`${TD} text-right font-semibold`}>{g.plays}</td>
                <td className={`${TD} text-right`}>{fmtPct(g.finishedPct)}</td>
                <td className={`${TD} text-right`}>{fmtDur(g.avgSec)}</td>
                <td className={`${TD} text-right`}>{g.avgCorrect === null ? '—' : fmtPct(g.avgCorrect)}</td>
              </tr>
            ))}
          </Table>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <CountTable title={t('usage.games.memoryVariants')} rows={stats.games.memoryVariants} valueLabel={t('usage.games.plays')} />
          <CountTable title={t('usage.games.memoryThemes')} rows={stats.games.memoryThemes} valueLabel={t('usage.games.plays')} />
          <CountTable title={t('usage.games.topSkills')} rows={stats.games.topSkills} valueLabel={t('usage.games.plays')} />
        </div>
      </section>

      {/* Learning */}
      <section aria-label={t('usage.learning.title')} className="space-y-4">
        <h2 className={H2}>{t('usage.learning.title')}</h2>
        <div>
          <h3 className="mb-1 text-sm font-bold">{t('usage.learning.evaluations')}</h3>
          {stats.learning.evaluations.length === 0 ? <p className="text-xs text-gray-400">{t('usage.learning.none')}</p> : (
            <Table label={t('usage.learning.evaluations')} head={[t('usage.learning.subject'), t('usage.learning.grade'), t('usage.learning.started'), t('usage.learning.completed')]}>
              {stats.learning.evaluations.map((e) => (
                <tr key={`${e.subject}|${e.grade}`}>
                  <td className={TD}>{subject(e.subject)}</td><td className={TD}>{e.grade}</td>
                  <td className={`${TD} text-right`}>{e.started}</td><td className={`${TD} text-right font-semibold`}>{e.completed}</td>
                </tr>
              ))}
            </Table>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <CountTable title={t('usage.learning.verdicts')} rows={stats.learning.verdicts} valueLabel="#" />
          <CountTable title={`${t('usage.learning.dailyBits')}: ${t('usage.learning.bySubject')}`} rows={stats.learning.dailyBitsBySubject} valueLabel="#" tr={subject} />
          <CountTable title={`${t('usage.learning.dailyBits')}: ${t('usage.learning.byKind')}`} rows={stats.learning.dailyBitsByKind} valueLabel="#" />
          <CountTable title={t('usage.learning.islands')} rows={stats.learning.islands} valueLabel="#" tr={subject} />
          <div>
            <h3 className="mb-1 text-sm font-bold">{t('usage.learning.practice')}</h3>
            {stats.learning.practice.length === 0 ? <p className="text-xs text-gray-400">{t('usage.learning.none')}</p> : (
              <Table label={t('usage.learning.practice')} head={[t('usage.learning.subject'), t('usage.learning.sessionsCol'), t('usage.learning.avgCorrect')]}>
                {stats.learning.practice.map((p) => (
                  <tr key={p.subject}><td className={TD}>{subject(p.subject)}</td><td className={`${TD} text-right font-semibold`}>{p.sessions}</td><td className={`${TD} text-right`}>{fmtPct(p.avgCorrect)}</td></tr>
                ))}
              </Table>
            )}
          </div>
          <div>
            <h3 className="mb-1 text-sm font-bold">{t('usage.learning.exams')}</h3>
            {stats.learning.exams.length === 0 ? <p className="text-xs text-gray-400">{t('usage.learning.none')}</p> : (
              <Table label={t('usage.learning.exams')} head={['exam', 'score', '#']}>
                {stats.learning.exams.map((e) => (
                  <tr key={`${e.exam}|${e.band}`}><td className={TD}>{e.exam}</td><td className={TD}>{e.band}%</td><td className={`${TD} text-right font-semibold`}>{e.count}</td></tr>
                ))}
              </Table>
            )}
          </div>
        </div>
        <p className="text-sm text-gray-600">
          {t('usage.learning.plans')}: {stats.learning.plansCreated} {t('usage.learning.plansCreated')}, {stats.learning.plansCompleted} {t('usage.learning.plansCompleted')}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <CountTable title={`${t('usage.learning.errors')}: ${t('usage.pages.title').toLowerCase()}`} rows={stats.errorsByRoute} valueLabel="#" />
          <CountTable title={`${t('usage.learning.errors')}: name`} rows={stats.errorsByName} valueLabel="#" />
        </div>
      </section>

      {/* Breakdowns */}
      <section aria-label={t('usage.breakdown.title')}>
        <h2 className={H2}>{t('usage.breakdown.title')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <BreakdownTable title={t('usage.breakdown.deviceClass')} rows={stats.breakdowns.deviceClass} />
          <BreakdownTable title={t('usage.breakdown.os')} rows={stats.breakdowns.os} />
          <BreakdownTable title={t('usage.breakdown.browser')} rows={stats.breakdowns.browser} />
          <BreakdownTable title={t('usage.breakdown.language')} rows={stats.breakdowns.language} />
          <BreakdownTable title={t('usage.breakdown.country')} rows={stats.breakdowns.country} />
          <BreakdownTable title={t('usage.breakdown.grade')} rows={stats.breakdowns.grade} />
          <BreakdownTable title={t('usage.breakdown.build')} rows={stats.breakdowns.build} />
        </div>
      </section>

      {/* Retention + peak hours */}
      <section aria-label={t('usage.retention.title')} className="space-y-3">
        <h2 className={H2}>{t('usage.retention.title')}</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {stats.retention.map((r) => (
            <li key={r.afterDays} className="rounded-xl bg-gray-50 px-4 py-2 text-sm">
              <span className="font-bold">{r.cohort ? fmtPct(r.pct) : '—'}</span>{' '}
              {t(r.afterDays === 1 ? 'usage.retention.after1' : 'usage.retention.after7')}{' '}
              <span className="text-gray-500">({r.returned} {t('usage.retention.cohort', { n: r.cohort })})</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">{t('usage.retention.note')}</p>
        <h3 className="pt-2 text-sm font-bold">{t('usage.heatmap.title')}</h3>
        <Heatmap grid={stats.heatmap} />
      </section>
    </div>
  );
}

function AccessRow({ s, onDevice, gameName }: { s: Session; onDevice: (id: string) => void; gameName: (g: string) => string }) {
  const { t } = useTranslation();
  const grade = s.grade < 0 ? t('usage.access.none') : String(s.grade);
  const pages = s.visits.map((v) => `${v.route} (${v.sec}s)`).join(' → ');
  const games = s.games.map((g) => `${gameName(g.type)}${g.ok ? '' : ' ✗'}`).join(', ');
  return (
    <tr>
      <td className={TD}>
        <button type="button" onClick={() => onDevice(s.device)} className="min-h-[32px] rounded bg-white px-2 font-mono text-xs font-semibold text-purple-700 underline" data-testid="usage-device-link">
          {shortId(s.device)}
        </button>
      </td>
      <td className={`${TD} whitespace-nowrap`}>{fmtWhen(s.t0)}</td>
      <td className={`${TD} whitespace-nowrap`}>{fmtDur(s.durSec)}</td>
      <td className={`${TD} whitespace-nowrap`}>{s.dc} · {s.os} · {s.br}{s.pwa ? ' · PWA' : ''}</td>
      <td className={TD}>{s.cc}</td>
      <td className={TD}>{s.lang}</td>
      <td className={TD}>{grade}</td>
      <td className={`${TD} min-w-[16rem] break-words font-mono text-[11px]`}>{pages || '—'}</td>
      <td className={TD}>{games || '—'}</td>
    </tr>
  );
}
