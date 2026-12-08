import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function PwaUpdatePrompt() {
  const { t } = useTranslation();
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  );
  const [needsRefresh, setNeedsRefresh] = useState(false);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          reg.addEventListener('updatefound', () => {
            setNeedsRefresh(true);
          });
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (!isOffline && !needsRefresh) {
    return null;
  }

  return (
    <div
      role="status"
      className="pointer-events-none fixed top-14 right-3 z-40 flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
    >
      <span>{needsRefresh ? t('app.pwa.updateAvailable') : t('app.pwa.offlineReady')}</span>
      {needsRefresh ? (
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="pointer-events-auto min-h-[32px] rounded-lg bg-sky-700 px-2.5 py-1 font-bold text-white"
        >
          {t('app.pwa.reload')}
        </button>
      ) : null}
    </div>
  );
}
