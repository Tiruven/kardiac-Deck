import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ANIMATION_SPEEDS, type StandardCard } from '@card-game/shared';
import { Card, type HandLayout } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';

const DEMO_CARD: StandardCard = {
  id: 'demo-spades-A',
  kind: 'standard',
  deckIndex: 0,
  suit: 'spades',
  rank: 'A',
};

export function VisualControls() {
  const { t } = useTranslation();
  const prefs = usePreferencesStore();
  const [labKey, setLabKey] = useState(0);
  const [labAnim, setLabAnim] = useState<'none' | 'deal' | 'slide' | 'snap'>('none');
  const [labFaceDown, setLabFaceDown] = useState(false);
  const [labGlow, setLabGlow] = useState(false);

  const triggerAnimation = (kind: 'deal' | 'flip' | 'slide' | 'snap' | 'winGlow') => {
    if (kind === 'flip') {
      setLabFaceDown((prev) => !prev);
      return;
    }
    if (kind === 'winGlow') {
      setLabGlow((prev) => !prev);
      return;
    }
    setLabAnim(kind);
    setLabKey((k) => k + 1);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('visuals.animationSpeed.label')}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {ANIMATION_SPEEDS.map((speed) => {
            const active = prefs.animationSpeed === speed;
            return (
              <button
                key={speed}
                type="button"
                aria-pressed={active}
                onClick={() => prefs.setAnimationSpeed(speed)}
                className={`min-h-[38px] rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-sky-500 bg-sky-700 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {t(`visuals.animationSpeed.${speed}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('visuals.handLayout.label')}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['fan', 'row', 'grid'] as HandLayout[]).map((layout) => {
            const active = prefs.handLayout === layout;
            return (
              <button
                key={layout}
                type="button"
                aria-pressed={active}
                onClick={() => prefs.setHandLayout(layout)}
                className={`min-h-[38px] rounded-lg border px-2 py-1 text-xs font-semibold ${
                  active
                    ? 'border-sky-500 bg-sky-700 text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {t(`visuals.handLayout.${layout}`)}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.fourColorDeck')}</span>
          <input
            type="checkbox"
            checked={prefs.fourColorDeck}
            onChange={(e) => prefs.setFourColorDeck(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.largeCards')}</span>
          <input
            type="checkbox"
            checked={prefs.largeCards}
            onChange={(e) => prefs.setLargeCards(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[40px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.colorblindSuits')}</span>
          <input
            type="checkbox"
            checked={prefs.colorblindSuits}
            onChange={(e) => prefs.setColorblindSuits(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.reducedMotion')}</span>
          <input
            type="checkbox"
            checked={prefs.reducedMotion}
            onChange={(e) => prefs.setReducedMotion(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.sound')}</span>
          <input
            type="checkbox"
            checked={prefs.soundEnabled}
            onChange={(e) => prefs.setSoundEnabled(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.volume')}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={prefs.volume}
            onChange={(e) => prefs.setVolume(Number(e.target.value))}
            className="w-28 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.haptics')}</span>
          <input
            type="checkbox"
            checked={prefs.hapticsEnabled}
            onChange={(e) => prefs.setHapticsEnabled(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-sm dark:border-slate-800 dark:bg-slate-900/60">
          <span>{t('visuals.analyticsOptOut')}</span>
          <input
            type="checkbox"
            checked={prefs.analyticsOptOut}
            onChange={(e) => prefs.setAnalyticsOptOut(e.target.checked)}
            className="h-4 w-4 accent-sky-600"
          />
        </label>
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-100/70 p-3 dark:border-slate-800 dark:bg-slate-900/70">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {t('animationLab.title')}
        </span>
        <div className="flex items-center justify-center py-2">
          <Card
            key={labKey}
            card={DEMO_CARD}
            faceDown={labFaceDown}
            animation={labAnim}
            winGlow={labGlow}
            jokerLabel={t('cards.joker')}
            ariaLabel={t('animationLab.sampleCard')}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['deal', 'flip', 'slide', 'snap', 'winGlow'] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => triggerAnimation(kind)}
              className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              {t(`animationLab.${kind}`)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
