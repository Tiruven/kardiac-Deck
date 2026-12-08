import { useTranslation } from 'react-i18next';
import type { Hint } from '@card-game/hints';

export interface PracticeExplainBannerProps<Action> {
  readonly hint: Hint<Action> | null;
  readonly onContinue: () => void;
  readonly onDisable: () => void;
}

export function PracticeExplainBanner<Action>({
  hint,
  onContinue,
  onDisable,
}: PracticeExplainBannerProps<Action>) {
  const { t } = useTranslation();
  if (!hint) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400 bg-sky-50 px-4 py-3 text-xs text-sky-950 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-100">
      <div className="flex flex-col gap-0.5">
        <span className="font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
          {t('solo.practice.title')}
        </span>
        <span className="text-sm font-medium">{t(hint.reasonKey, hint.reasonParams)}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onContinue}
          className="min-h-[36px] rounded-lg bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-500"
        >
          {t('solo.practice.continue')}
        </button>
        <button
          type="button"
          onClick={onDisable}
          className="min-h-[36px] rounded-lg border border-sky-300 bg-white px-2.5 py-1 font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-200"
        >
          {t('solo.practice.disable')}
        </button>
      </div>
    </div>
  );
}
