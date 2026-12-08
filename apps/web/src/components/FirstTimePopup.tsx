import { useTranslation } from 'react-i18next';

export interface FirstTimePopupProps {
  readonly gameTitle: string;
  readonly onHowToPlay: () => void;
  readonly onPractice: () => void;
  readonly onPlayNow: () => void;
}

export function FirstTimePopup({
  gameTitle,
  onHowToPlay,
  onPractice,
  onPlayNow,
}: FirstTimePopupProps) {
  const { t } = useTranslation();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('solo.firstTime.title', { game: gameTitle })}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
          {t('solo.firstTime.title', { game: gameTitle })}
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          {t('solo.firstTime.body')}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={onHowToPlay}
            className="min-h-[44px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
          >
            {t('solo.firstTime.howTo')}
          </button>
          <button
            type="button"
            onClick={onPractice}
            className="min-h-[44px] rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
          >
            {t('solo.firstTime.practice')}
          </button>
          <button
            type="button"
            onClick={onPlayNow}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {t('solo.firstTime.playNow')}
          </button>
        </div>
      </div>
    </div>
  );
}
