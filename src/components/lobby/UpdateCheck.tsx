import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type Status = 'idle' | 'checking' | 'upToDate' | 'available' | 'updating' | 'offline' | 'unsupported' | 'error';

/** Waits for a newly found service worker to finish installing (or gives up after `ms`). */
function waitForInstalled(reg: ServiceWorkerRegistration, ms = 20000): Promise<void> {
  const sw = reg.installing;
  if (!sw) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      sw.removeEventListener('statechange', onChange);
      resolve();
    };
    const onChange = () => {
      if (sw.state === 'installed' || sw.state === 'activated' || sw.state === 'redundant') done();
    };
    const timer = window.setTimeout(done, ms);
    sw.addEventListener('statechange', onChange);
  });
}

/**
 * Settings → "Actualizări": the installed version (build time) and a button that asks the server for a new
 * version right away instead of waiting for the browser's own check. A found update installs in the
 * background; "Actualizează acum" activates it (workbox SKIP_WAITING) and reloads the page.
 */
export default function UpdateCheck() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>('idle');
  const [reg, setReg] = useState<ServiceWorkerRegistration | null>(null);

  const check = async () => {
    if (!('serviceWorker' in navigator)) return setStatus('unsupported');
    if (!navigator.onLine) return setStatus('offline');
    setStatus('checking');
    try {
      const r = await navigator.serviceWorker.getRegistration();
      if (!r) return setStatus('unsupported');
      setReg(r);
      if (!r.waiting) {
        await r.update();
        await waitForInstalled(r);
      }
      setStatus(r.waiting ? 'available' : 'upToDate');
    } catch {
      setStatus(navigator.onLine ? 'error' : 'offline');
    }
  };

  const apply = () => {
    const waiting = reg?.waiting;
    setStatus('updating');
    const reload = () => window.location.reload();
    if (!waiting) return reload();
    navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    waiting.postMessage({ type: 'SKIP_WAITING' });
    // safety net if the new worker never takes control (old browser): reload anyway
    window.setTimeout(reload, 4000);
  };

  const message: Partial<Record<Status, string>> = {
    checking: t('updates.checking'),
    upToDate: t('updates.upToDate'),
    available: t('updates.available'),
    updating: t('updates.updating'),
    offline: t('updates.offline'),
    unsupported: t('updates.unsupported'),
    error: t('updates.error'),
  };

  return (
    <section className="py-3 border-t border-gray-100" aria-labelledby="updates-title" data-testid="update-check">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 id="updates-title" className="font-semibold">{t('updates.title')}</h3>
          <p className="text-xs text-gray-500">{t('updates.version', { build: __APP_BUILD__ })}</p>
        </div>
        {status === 'available' || status === 'updating' ? (
          <button
            type="button"
            onClick={apply}
            disabled={status === 'updating'}
            className="min-h-[44px] rounded-xl bg-ludiko-green px-3 text-sm font-bold disabled:opacity-60"
          >
            {t('updates.apply')}
          </button>
        ) : (
          <button
            type="button"
            onClick={check}
            disabled={status === 'checking'}
            className="min-h-[44px] rounded-xl bg-gray-100 px-3 text-sm font-bold hover:bg-gray-200 disabled:opacity-60"
          >
            {t('updates.check')}
          </button>
        )}
      </div>
      {message[status] && (
        <p role="status" aria-live="polite" className="mt-2 text-sm text-ludiko-text/80">
          {message[status]}
        </p>
      )}
    </section>
  );
}
