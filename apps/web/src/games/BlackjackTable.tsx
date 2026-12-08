import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  blackjackModule,
  createRng,
  evaluateBlackjackHand,
  type BlackjackAction,
  type BlackjackConfig,
  type BlackjackState,
} from '@card-game/engine';
import { createBlackjackBot, type BotDifficulty } from '@card-game/bots';
import { getBlackjackHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { isHiddenCard, type Card } from '@card-game/shared';
import { Hand } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { PracticeExplainBanner } from '../components/PracticeExplainBanner.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface BlackjackTableProps {
  readonly config: BlackjackConfig;
  readonly seatCount: number;
  readonly botDifficulty: BotDifficulty;
  readonly isRanked: boolean;
  readonly practiceMode: boolean;
  readonly onDisablePractice: () => void;
}

const HUMAN_ID = 'human';

function buildPlayers(seatCount: number): string[] {
  const players = [HUMAN_ID];
  for (let i = 2; i <= seatCount; i += 1) {
    players.push(`bot-${i - 1}`);
  }
  return players;
}

function advanceBots(
  initial: BlackjackState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): BlackjackState {
  let state = initial;
  const bot = createBlackjackBot(difficulty);
  for (let guard = 0; guard < 100; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') {
      break;
    }
    const humanLegal = blackjackModule.legalActions(state, HUMAN_ID);
    if (humanLegal.length > 0) {
      break;
    }
    let acted = false;
    for (const p of state.players) {
      if (p === HUMAN_ID) continue;
      const legal = blackjackModule.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = blackjackModule.viewFor(state, p);
      const action = bot.chooseAction(view, legal, rng);
      state = blackjackModule.apply(state, action, rng).state;
      acted = true;
      break;
    }
    if (!acted) {
      break;
    }
  }
  return state;
}

export function BlackjackTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
  practiceMode,
  onDisablePractice,
}: BlackjackTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [practiceDismissedTurn, setPracticeDismissedTurn] = useState(-1);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`bj-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<BlackjackState>(() => {
    const players = buildPlayers(seatCount);
    return advanceBots(blackjackModule.init(players, config, rng), botDifficulty, rng);
  });

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`bj-solo-${matchNonce}`);
    const players = buildPlayers(seatCount);
    setState(advanceBots(blackjackModule.init(players, config, nextRng), botDifficulty, nextRng));
    setPracticeDismissedTurn(-1);
  }, [config, seatCount, botDifficulty, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const chips = state.seats[HUMAN_ID]?.chips ?? 0;
      const outcome =
        chips > config.startingChips
          ? 'win'
          : chips < config.startingChips
            ? 'loss'
            : 'push';
      recordMatchResult('blackjack', outcome, chips);
    }
  }, [state.phase, state.seats, config.startingChips, recordMatchResult]);

  const view = blackjackModule.viewFor(state, HUMAN_ID);
  const legal = blackjackModule.legalActions(state, HUMAN_ID);
  const effectiveHint = resolveEffectiveHintLevel(hintLevel, isRanked);
  const hint = getBlackjackHint(view, legal, effectiveHint);
  const practiceHint =
    practiceMode && !isRanked ? getBlackjackHint(view, legal, 'full') : null;

  const dispatchAction = (action: BlackjackAction) => {
    const applied = blackjackModule.apply(state, action, rng).state;
    const afterBots =
      action.type === 'next_round'
        ? advanceBots(applied, botDifficulty, rng)
        : advanceBots(applied, botDifficulty, rng);
    setState(afterBots);
    setPracticeDismissedTurn(state.eventSeq);
  };

  const humanSeat = view.data.seats[HUMAN_ID]!;
  const dealerVisibleCards = view.data.dealerHand.filter(
    (c): c is Card => !isHiddenCard(c),
  );
  const dealerEval = evaluateBlackjackHand(dealerVisibleCards);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 font-semibold">
          <span>
            {t('sandbox.roundLabel', { round: view.round })} / {config.targetRounds}
          </span>
          <span className="text-emerald-700 dark:text-emerald-300">
            {t('games.blackjack.chipsLabel', { chips: humanSeat.chips })}
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            {t('games.blackjack.shoeLabel', { count: view.data.shoeCount })}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMatchNonce((n) => n + 1)}
          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
        >
          {t('games.blackjack.actions.newMatch')}
        </button>
      </div>

      {practiceMode &&
      !isRanked &&
      legal.length > 0 &&
      practiceDismissedTurn !== state.eventSeq ? (
        <PracticeExplainBanner
          hint={practiceHint}
          onContinue={() => setPracticeDismissedTurn(state.eventSeq)}
          onDisable={onDisablePractice}
        />
      ) : null}

      <section className="flex flex-col gap-5 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center gap-2 text-xs font-bold">
            <span>{t('games.blackjack.dealerLabel')}</span>
            {dealerVisibleCards.length > 0 ? (
              <span className="rounded bg-black/30 px-2 py-0.5">
                {t('games.blackjack.totalLabel', { total: dealerEval.total })}
              </span>
            ) : null}
          </div>
          {view.data.dealerHand.length > 0 ? (
            <Hand
              cards={view.data.dealerHand}
              layout="row"
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : (
            <div className="py-4 text-xs text-emerald-200">
              {t('games.blackjack.placeBetPrompt')}
            </div>
          )}
        </div>

        {view.data.players.length > 1 ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {view.data.players
              .filter((p) => p !== HUMAN_ID)
              .map((botId, idx) => {
                const seat = view.data.seats[botId]!;
                return (
                  <div
                    key={botId}
                    className="flex flex-col items-center gap-1 rounded-2xl border border-white/15 bg-black/20 p-2 text-xs"
                  >
                    <span className="font-bold">
                      {t('sandbox.bot', { num: idx + 1 })} (${seat.chips})
                    </span>
                    {seat.hands.map((h, hIdx) => (
                      <div key={hIdx} className="flex flex-col items-center gap-1">
                        <Hand
                          cards={h.cards}
                          layout="row"
                          compact
                          jokerLabel={t('cards.joker')}
                          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                        />
                        {h.outcome ? (
                          <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">
                            {t(`games.blackjack.outcomes.${h.outcome}`)}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                );
              })}
          </div>
        ) : null}

        <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/20 bg-black/25 p-3">
          <div className="text-xs font-bold">{t('sandbox.you')}</div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {humanSeat.hands.map((hand, idx) => {
              const evalHand = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
              const isActive =
                state.phase === 'player_turns' &&
                view.data.activePlayer === HUMAN_ID &&
                view.data.activeHandIndex === idx;
              return (
                <div
                  key={idx}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-2.5 ${
                    isActive
                      ? 'border-amber-400 bg-amber-500/10'
                      : 'border-white/15 bg-black/20'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <span>{t('games.blackjack.betLabel', { bet: hand.bet })}</span>
                    {hand.cards.length > 0 ? (
                      <span className="rounded bg-white/15 px-1.5 py-0.5 font-bold">
                        {t('games.blackjack.totalLabel', { total: evalHand.total })}
                      </span>
                    ) : null}
                    {hand.outcome ? (
                      <span className="rounded bg-emerald-500/30 px-1.5 py-0.5 font-bold">
                        {t(`games.blackjack.outcomes.${hand.outcome}`)}
                      </span>
                    ) : null}
                  </div>
                  {hand.cards.length > 0 ? (
                    <Hand
                      cards={hand.cards}
                      layout="row"
                      highlightedIds={
                        isActive ? new Set(hint?.highlightCardIds ?? []) : undefined
                      }
                      jokerLabel={t('cards.joker')}
                      getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {state.phase === 'insurance' ? (
          <span className="w-full text-center text-xs font-semibold text-amber-600 dark:text-amber-300">
            {t('games.blackjack.insurancePrompt')}
          </span>
        ) : null}

        {legal.map((action, idx) => {
          const isRecommended =
            hint?.recommendedAction &&
            JSON.stringify(hint.recommendedAction) === JSON.stringify(action);

          let label = '';
          if (action.type === 'place_bet') {
            label = t('games.blackjack.actions.bet', { amount: action.amount });
          } else if (action.type === 'take_insurance') {
            label = t('games.blackjack.actions.takeInsurance');
          } else if (action.type === 'decline_insurance') {
            label = t('games.blackjack.actions.declineInsurance');
          } else {
            label = t(`games.blackjack.actions.${action.type}`);
          }

          return (
            <button
              key={`${action.type}-${idx}`}
              type="button"
              onClick={() => dispatchAction(action)}
              className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                isRecommended
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-300 hover:bg-amber-400'
                  : 'bg-sky-700 text-white hover:bg-sky-500'
              }`}
            >
              {label}
            </button>
          );
        })}

        {state.phase === 'match_over' ? (
          <button
            type="button"
            onClick={() => setMatchNonce((n) => n + 1)}
            className="min-h-[44px] rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            {t('games.blackjack.actions.newMatch')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
