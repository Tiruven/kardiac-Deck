import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  blackjackModule,
  createBlackjackTutorial,
  createGoFishTutorial,
  createRng,
  createSatatTutorial,
  createSolitaireTutorial,
  goFishModule,
  satatModule,
  solitaireModule,
  type BlackjackState,
  type GoFishState,
  type SatatState,
  type SolitaireState,
} from '@card-game/engine';
import { Hand } from '@card-game/ui-cards';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export type TutorialGameId = 'blackjack' | 'go-fish' | 'solitaire' | 'satat';

export interface HowToPlayOverlayProps {
  readonly gameId: TutorialGameId;
  readonly onClose: () => void;
}

export function HowToPlayOverlay({ gameId, onClose }: HowToPlayOverlayProps) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);

  const tutorial = useMemo(() => {
    if (gameId === 'blackjack') return createBlackjackTutorial();
    if (gameId === 'go-fish') return createGoFishTutorial();
    if (gameId === 'satat') return createSatatTutorial();
    return createSolitaireTutorial();
  }, [gameId]);

  const [engineState, setEngineState] = useState<unknown>(() => tutorial.createInitialState());
  const rng = useMemo(() => createRng(`ui-tutorial-${gameId}`), [gameId]);

  const totalSteps = tutorial.steps.length;
  const isComplete = stepIndex >= totalSteps;
  const currentStep = !isComplete ? tutorial.steps[stepIndex] : null;

  const handleApplyStep = () => {
    if (!currentStep) {
      onClose();
      return;
    }
    if (gameId === 'blackjack') {
      const next = blackjackModule.apply(
        engineState as BlackjackState,
        currentStep.action as Parameters<typeof blackjackModule.apply>[1],
        rng,
      ).state;
      setEngineState(next);
    } else if (gameId === 'go-fish') {
      const next = goFishModule.apply(
        engineState as GoFishState,
        currentStep.action as Parameters<typeof goFishModule.apply>[1],
        rng,
      ).state;
      setEngineState(next);
    } else if (gameId === 'satat') {
      const baseState = currentStep.resetState
        ? (currentStep.resetState() as SatatState)
        : (engineState as SatatState);
      const next = satatModule.apply(
        baseState,
        currentStep.action as Parameters<typeof satatModule.apply>[1],
        rng,
      ).state;
      setEngineState(next);
    } else {
      const next = solitaireModule.apply(
        engineState as SolitaireState,
        currentStep.action as Parameters<typeof solitaireModule.apply>[1],
        rng,
      ).state;
      setEngineState(next);
    }
    setStepIndex((i) => i + 1);
  };

  const renderRealEnginePreview = () => {
    if (gameId === 'blackjack') {
      const view = blackjackModule.viewFor(engineState as BlackjackState, 'human');
      const humanCards = view.data.seats['human']?.hands[0]?.cards ?? [];
      return (
        <div className="flex flex-col gap-3 rounded-2xl bg-emerald-900 p-4 text-white">
          <div className="text-xs font-semibold">
            {t('games.blackjack.dealerLabel')} ({view.data.dealerHand.length})
          </div>
          {view.data.dealerHand.length > 0 ? (
            <Hand
              cards={view.data.dealerHand}
              layout="row"
              compact
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : null}
          <div className="text-xs font-semibold">
            {t('sandbox.you')} ({t('games.blackjack.chipsLabel', { chips: view.data.seats['human']?.chips ?? 0 })})
          </div>
          {humanCards.length > 0 ? (
            <Hand
              cards={humanCards}
              layout="row"
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : null}
        </div>
      );
    }

    if (gameId === 'go-fish') {
      const view = goFishModule.viewFor(engineState as GoFishState, 'human');
      return (
        <div className="flex flex-col gap-3 rounded-2xl bg-emerald-900 p-4 text-white">
          <div className="text-xs font-semibold">
            {t('games.goFish.booksLabel', { count: view.data.books['human']?.length ?? 0 })} |{' '}
            {t('games.goFish.pondLabel')}: {view.data.pondCount}
          </div>
          <Hand
            cards={view.data.hand}
            layout="row"
            compact
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          />
        </div>
      );
    }

    if (gameId === 'satat') {
      const view = satatModule.viewFor(engineState as SatatState, 'human');
      return (
        <div className="flex flex-col gap-3 rounded-2xl bg-emerald-900 p-4 text-white">
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <span>{t('games.satat.tricksLabel', { a: view.data.teamTricks.A, b: view.data.teamTricks.B })}</span>
            {view.data.trumpSuit ? (
              <span>{t('games.satat.trumpLabel', { suit: t(`cards.suits.${view.data.trumpSuit}`) })}</span>
            ) : null}
          </div>
          <Hand
            cards={view.data.hand}
            layout="row"
            compact
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          />
        </div>
      );
    }

    const view = solitaireModule.viewFor(engineState as SolitaireState, 'human');
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-emerald-900 p-4 text-white">
        <div className="text-xs font-semibold">
          {t('games.solitaire.foundationsLabel')}:{' '}
          {view.data.foundations.spades.length +
            view.data.foundations.hearts.length +
            view.data.foundations.diamonds.length +
            view.data.foundations.clubs.length}{' '}
          | {t('games.solitaire.wasteLabel')}: {view.data.waste.length}
        </div>
        <Hand
          cards={view.data.tableau.flatMap((col) => col.faceUp)}
          layout="row"
          compact
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
        />
      </div>
    );
  };

  const gameTitle =
    gameId === 'blackjack'
      ? t('games.blackjack.title')
      : gameId === 'go-fish'
        ? t('games.goFish.title')
        : gameId === 'satat'
          ? t('games.satat.title')
          : t('games.solitaire.title');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('solo.tutorial.title', { game: gameTitle })}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
    >
      <div className="flex w-full max-w-xl flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {t('solo.tutorial.title', { game: gameTitle })}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] rounded-lg border border-slate-300 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t('solo.tutorial.skip')}
          </button>
        </div>

        {renderRealEnginePreview()}

        {currentStep ? (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-sky-600 dark:text-sky-400">
              {t('solo.tutorial.stepCounter', {
                current: stepIndex + 1,
                total: totalSteps,
              })}
            </span>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t(currentStep.titleKey)}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t(currentStep.descriptionKey)}
            </p>
            <button
              type="button"
              onClick={handleApplyStep}
              className="mt-2 min-h-[44px] rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
            >
              {t('solo.tutorial.applyStep')}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {t('solo.tutorial.complete')}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
            >
              {t('solo.tutorial.finish')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
