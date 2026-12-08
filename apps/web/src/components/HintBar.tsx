import { useTranslation } from 'react-i18next';
import { resolveEffectiveHintLevel, type Hint, type HintLevel } from '@card-game/hints';
import { usePreferencesStore } from '../store/preferences.js';

export interface HintBarProps<Action> {
  readonly hint: Hint<Action> | null;
  readonly isRanked: boolean;
}

export function HintBar<Action>({ hint, isRanked }: HintBarProps<Action>) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const setHintLevel = usePreferencesStore((s) => s.setHintLevel);
  const effective = resolveEffectiveHintLevel(hintLevel, isRanked);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs">
        <span className="font-bold text-amber-600 dark:text-amber-400">
          {t('sandbox.hintLabel')}:
        </span>
        <span>
          {isRanked
            ? t('solo.rankedLocked')
            : effective === 'off'
              ? t('sandbox.hintLevel.off')
              : hint
                ? t(hint.reasonKey, hint.reasonParams)
                : t('sandbox.hintLevel.off')}
        </span>
      </div>

      {!isRanked ? (
        <div className="flex items-center gap-1">
          {(['off', 'basic', 'full'] as HintLevel[]).map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setHintLevel(level)}
              className={`min-h-[32px] rounded-lg px-2 py-1 text-xs font-semibold ${
                hintLevel === level
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {t(`sandbox.hintLevel.${level}`)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
