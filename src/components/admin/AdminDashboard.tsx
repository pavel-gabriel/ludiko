import { lazy, Suspense, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '@/components/ui/Button';
import CloseButton from '@/components/ui/CloseButton';
import { getAdminStats, resolveAdminAccess } from '@/services/adminService';
import type { AdminStats, AdminAccess } from '@/services/adminService';
import { onAuthChange, signInWithEmail, logOut, ensureAnonymousAuth } from '@/services/authService';
import { firebaseEnabled } from '@/services/firebase';
import ContentReportsSection from '@/components/admin/ContentReportsSection';

/* Anonymous usage statistics (src/telemetry): its own lazy chunk, loaded only when the tab is opened */
const UsageSection = lazy(() => import('@/components/admin/UsageSection'));

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Human-readable game type label */
function gameTypeLabel(key: string): string {
  const map: Record<string, string> = {
    mathRace: 'Math Race',
    equations: 'Equations',
    shapeMatch: 'Shape Match',
    memoryGame: 'Memory Game',
    countingGame: 'Counting',
    numberSequence: 'Sequences',
    unknown: 'Unknown',
  };
  return map[key] ?? key;
}

/** Format a Unix ms timestamp as a locale date string */
function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/* ------------------------------------------------------------------ */
/*  Stat card sub-component                                            */
/* ------------------------------------------------------------------ */

interface StatCardProps {
  label: string;
  value: number | string;
  color: string;
}

function StatCard({ label, value, color }: StatCardProps) {
  return (
    <div
      className={`rounded-2xl p-4 ${color} flex flex-col gap-1`}
      role="region"
      aria-label={`${label}: ${value}`}
    >
      <span className="text-2xl font-bold">{value}</span>
      <span className="text-sm font-medium opacity-80">{label}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sign-in form                                                       */
/* ------------------------------------------------------------------ */

function SignInForm() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;
    setBusy(true);
    setError('');
    try {
      await signInWithEmail(email, password);
    } catch (err: unknown) {
      const code = (err as { code?: string }).code ?? '';
      const bad = ['wrong-password', 'invalid-credential', 'user-not-found', 'invalid-email'];
      setError(bad.some((c) => code.includes(c)) ? t('admin.signInError') : t('admin.authError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <div className="card w-full max-w-xs text-center relative" role="main">
        <CloseButton />
        <h1 className="text-2xl font-bold mb-2">{t('admin.title')}</h1>
        <p className="text-gray-500 text-sm mb-6">{t('admin.signInPrompt')}</p>
        <form onSubmit={handleSubmit} className="space-y-3" aria-label={t('admin.signInPrompt')}>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('admin.emailPlaceholder')}
            aria-label={t('admin.emailPlaceholder')}
            className="input-field w-full"
            autoComplete="username"
            autoFocus
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('admin.passwordPlaceholder')}
            aria-label={t('admin.passwordPlaceholder')}
            className="input-field w-full"
            autoComplete="current-password"
          />
          {error && (
            <p className="text-red-500 text-sm" role="alert" aria-live="assertive">
              {error}
            </p>
          )}
          <Button variant="purple" size="md" className="w-full" type="submit" disabled={busy || !email || !password}>
            {t('admin.signIn')}
          </Button>
        </form>
      </div>
    </div>
  );
}

/** Simple full-card message with an optional sign-out button. */
function GateMessage({ title, body, onSignOut }: { title: string; body: string; onSignOut?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="page">
      <div className="card w-full max-w-xs text-center relative" role="main">
        <CloseButton />
        <h1 className="text-2xl font-bold mb-2">{title}</h1>
        <p className="text-gray-500 text-sm mb-6" aria-live="polite">{body}</p>
        {onSignOut && (
          <Button variant="purple" size="md" className="w-full" onClick={onSignOut}>
            {t('admin.signOut')}
          </Button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main dashboard                                                     */
/* ------------------------------------------------------------------ */

export default function AdminDashboard() {
  const { t } = useTranslation();
  const [access, setAccess] = useState<AdminAccess | 'checking'>('checking');
  const [email, setEmail] = useState('');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<'platform' | 'usage'>('platform');
  const unlocked = access === 'admin';

  /* Track auth state and resolve admin access (rules enforce it server-side) */
  useEffect(() => {
    if (!firebaseEnabled) {
      setAccess('unavailable');
      return;
    }
    let cancelled = false;
    const unsub = onAuthChange((user) => {
      setAccess('checking');
      setEmail(user?.email ?? '');
      resolveAdminAccess(user).then((a) => { if (!cancelled) setAccess(a); });
    });
    return () => { cancelled = true; unsub(); };
  }, []);

  /* Fetch stats once admin access is confirmed */
  useEffect(() => {
    if (!unlocked) return;
    setLoading(true);
    getAdminStats()
      .then((s) => { setStats(s); setLoading(false); })
      .catch(() => { setError(true); setLoading(false); });
  }, [unlocked]);

  const handleSignOut = () => {
    setStats(null);
    /* Restore an anonymous session so the rest of the app keeps working */
    logOut().then(() => ensureAnonymousAuth()).catch(() => {});
  };

  if (access === 'unavailable') return <GateMessage title={t('admin.title')} body={t('admin.unavailable')} />;
  if (access === 'checking') return <GateMessage title={t('admin.title')} body={t('admin.checking')} />;
  if (access === 'signed-out' || access === 'anonymous') return <SignInForm />;
  if (access === 'not-admin') {
    return <GateMessage title={t('admin.notAdminTitle')} body={t('admin.notAdminBody')} onSignOut={handleSignOut} />;
  }

  return (
    <div className="page">
      <div className={`card w-full ${tab === 'usage' ? 'max-w-5xl' : 'max-w-2xl'} relative`} role="main">
        <CloseButton />
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold">{t('admin.title')}</h1>
          <p className="text-sm text-gray-500">{t('admin.subtitle')}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-gray-500">
            <span>{t('admin.signedInAs', { email })}</span>
            <button type="button" onClick={handleSignOut} className="text-ludiko-purple hover:underline">
              {t('admin.signOut')}
            </button>
          </div>
        </div>

        {/* Tabs: platform overview (default) | usage statistics */}
        <div role="tablist" aria-label={t('admin.title')} className="mb-5 flex gap-2">
          {(['platform', 'usage'] as const).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              data-testid={`admin-tab-${id}`}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold transition-colors ${
                tab === id ? 'bg-ludiko-purple text-purple-900' : 'bg-gray-100 hover:bg-gray-200'
              }`}
            >
              {t(id === 'platform' ? 'admin.tabPlatform' : 'admin.tabUsage')}
            </button>
          ))}
        </div>

        {tab === 'usage' && (
          <Suspense fallback={<p className="text-center text-gray-400 py-8" aria-live="polite">{t('usage.loading')}</p>}>
            <UsageSection />
          </Suspense>
        )}

        {tab === 'platform' && (
        <>
        {loading && (
          <p className="text-center text-gray-400 py-8" aria-live="polite">
            {t('admin.loading')}
          </p>
        )}

        {error && (
          <p className="text-center text-red-400 py-8" role="alert" aria-live="assertive">
            {t('admin.loadError')}
          </p>
        )}

        {stats && (
          <>
            {/* Summary stat cards */}
            <section aria-label={t('admin.overviewSection')} className="mb-6">
              <h2 className="text-sm font-semibold text-gray-500 mb-3 uppercase tracking-wide">
                {t('admin.overviewSection')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatCard
                  label={t('admin.totalTeachers')}
                  value={stats.totalTeachers}
                  color="bg-ludiko-purple text-purple-800"
                />
                <StatCard
                  label={t('admin.totalSessions')}
                  value={stats.totalSessions}
                  color="bg-ludiko-blue text-blue-800"
                />
                <StatCard
                  label={t('admin.totalStudentResults')}
                  value={stats.totalStudentResults}
                  color="bg-ludiko-green text-green-800"
                />
                <StatCard
                  label={t('admin.activeSessions')}
                  value={stats.activeSessions}
                  color="bg-ludiko-yellow text-yellow-800"
                />
                <StatCard
                  label={t('admin.finishedSessions')}
                  value={stats.finishedSessions}
                  color="bg-gray-100 text-gray-700"
                />
                <StatCard
                  label={t('admin.draftSessions')}
                  value={stats.draftSessions}
                  color="bg-ludiko-pink text-pink-800"
                />
              </div>
            </section>

            {/* Sessions by game type */}
            <section aria-label={t('admin.byGameTypeSection')} className="mb-6">
              <h2 className="text-sm font-semibold text-gray-500 mb-3 uppercase tracking-wide">
                {t('admin.byGameTypeSection')}
              </h2>
              {Object.keys(stats.sessionsByGameType).length === 0 ? (
                <p className="text-gray-400 text-sm">{t('admin.noData')}</p>
              ) : (
                <ul className="space-y-2" aria-label={t('admin.byGameTypeSection')}>
                  {Object.entries(stats.sessionsByGameType).map(([type, count]) => (
                    <li
                      key={type}
                      className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-2"
                    >
                      <span className="font-medium">{gameTypeLabel(type)}</span>
                      <span className="text-sm font-bold text-gray-700">
                        {count} {t('admin.sessions')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Recent sessions */}
            <section aria-label={t('admin.recentSessionsSection')}>
              <h2 className="text-sm font-semibold text-gray-500 mb-3 uppercase tracking-wide">
                {t('admin.recentSessionsSection')}
              </h2>
              {stats.recentSessions.length === 0 ? (
                <p className="text-gray-400 text-sm">{t('admin.noData')}</p>
              ) : (
                <ul className="space-y-2" aria-label={t('admin.recentSessionsSection')}>
                  {stats.recentSessions.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="font-bold truncate">{s.title}</p>
                        <p className="text-xs text-gray-500">
                          {gameTypeLabel(s.gameType)} &middot; {s.studentCount}{' '}
                          {t('admin.students')} &middot; {formatDate(s.createdAt)}
                        </p>
                      </div>
                      <span
                        className={`text-xs px-2 py-1 rounded-lg font-bold ${
                          s.status === 'active'
                            ? 'bg-ludiko-green text-green-800'
                            : s.status === 'finished'
                              ? 'bg-gray-200 text-gray-600'
                              : 'bg-ludiko-yellow text-yellow-800'
                        }`}
                      >
                        {s.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
        <ContentReportsSection />
        </>
        )}
      </div>
    </div>
  );
}
