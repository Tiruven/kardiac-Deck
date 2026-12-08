import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  satatModule,
  type SatatAction,
  type SatatConfig,
  type SatatState,
} from '@card-game/engine';
import { createSatatBot, maybeBotSatatSignal, type BotDifficulty } from '@card-game/bots';
import { getSatatHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { SATAT_SIGNALS, type SatatSignalId, type Suit } from '@card-game/shared';
import { Card, Hand } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { PracticeExplainBanner } from '../components/PracticeExplainBanner.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface SatatTableProps {
  readonly config: SatatConfig;
  readonly seatCount: number;
  readonly botDifficulty: BotDifficulty;
  readonly isRanked: boolean;
  readonly practiceMode?: boolean;
  readonly onDisablePractice?: () => void;
}

const HUMAN_ID = 'human';
const PLAYERS = [HUMAN_ID, 'bot-1', 'bot-2', 'bot-3'] as const;
const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

function playSignalTone(soundEnabled: boolean, signal: SatatSignalId): void {
  if (!soundEnabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freqs: Record<SatatSignalId, number> = {
      pile: 587,
      grate: 493,
      vire: 659,
      lese: 392,
    };
    osc.frequency.value = freqs[signal];
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore audio context blocks in headless environments
  }
}

function advanceBots(
  initial: SatatState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): SatatState {
  let state = initial;
  const bot = createSatatBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') break;
    let actor = state.players[
      state.phase === 'call_trump' ? state.trumpMakerIndex : state.currentPlayerIndex
    ]!;
    if (state.phase === 'kapot_exchange') {
      const pending = state.exchangePairs.find((p) => p.status !== 'done');
      if (!pending) break;
      actor = pending.status === 'loser_give' ? pending.loser : pending.winner;
    }
    if (actor === HUMAN_ID) break;
    const legal = satatModule.legalActions(state, actor);
    if (legal.length === 0) break;

    const view = satatModule.viewFor(state, actor);
    if (state.config.enableBotPartnerSignals && actor === 'bot-2') {
      const sig = maybeBotSatatSignal(view, rng);
      if (sig) {
        state = satatModule.apply(state, { type: 'send_signal', player: actor, signal: sig }, rng).state;
      }
    }
    const chosen = bot.chooseAction(view, legal, rng);
    state = satatModule.apply(state, chosen, rng).state;
  }
  return state;
}

export function SatatTable({
  config,
  botDifficulty,
  isRanked,
  practiceMode = false,
  onDisablePractice,
}: SatatTableProps) {
  const { t } = useTranslation();
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const reducedMotion = usePreferencesStore((s) => s.reducedMotion);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);

  const [matchNonce, setMatchNonce] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedExchangeIds, setSelectedExchangeIds] = useState<string[]>([]);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`satat-${matchNonce}-${Date.now()}`), [matchNonce]);
  const [state, setState] = useState<SatatState>(() => {
    recordedRef.current = false;
    return advanceBots(satatModule.init([...PLAYERS], config, rng), botDifficulty, rng);
  });

  useEffect(() => {
    recordedRef.current = false;
    setSelectedExchangeIds([]);
    setState(advanceBots(satatModule.init([...PLAYERS], config, rng), botDifficulty, rng));
  }, [config, botDifficulty, rng]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const outcome = state.teamScores.A >= state.teamScores.B ? 'win' : 'loss';
      recordMatchResult('satat', outcome, state.teamScores.A);
    }
  }, [state.phase, state.teamScores, recordMatchResult]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setTimeout(() => setCooldownLeft((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldownLeft]);

  const view = satatModule.viewFor(state, HUMAN_ID);
  const legal = satatModule.legalActions(state, HUMAN_ID);
  const hint = getSatatHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));
  const legalCardIds = new Set(
    legal
      .filter((a): a is Extract<SatatAction, { type: 'play_card' }> => a.type === 'play_card')
      .map((a) => a.cardId),
  );

  const dispatch = (action: SatatAction) => {
    const applied = satatModule.apply(state, action, rng).state;
    setSelectedExchangeIds([]);
    setState(advanceBots(applied, botDifficulty, rng));
  };

  const triggerSignal = (signal: SatatSignalId) => {
    if (cooldownLeft > 0 || view.phase !== 'play') return;
    playSignalTone(!reducedMotion, signal);
    const applied = satatModule.apply(
      state,
      { type: 'send_signal', player: HUMAN_ID, signal },
      rng,
    ).state;
    setState(applied);
    setCooldownLeft(config.signalCooldownSec);
  };

  const latestSignal = view.data.recentSignals[view.data.recentSignals.length - 1] ?? null;
  const pendingPair = view.data.exchangePairs.find((p) => p.status !== 'done') ?? null;

  return (
    <div className="flex flex-col gap-3">
      {practiceMode ? (
        <PracticeExplainBanner
          hint={hint}
          onContinue={() => {
            if (hint?.recommendedAction) {
              dispatch(hint.recommendedAction);
            }
          }}
          onDisable={onDisablePractice ?? (() => {})}
        />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-bold">
          <span>{t('sandbox.roundLabel', { round: view.round })}</span>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            {t('games.satat.scoresLabel', { a: view.data.teamScores.A, b: view.data.teamScores.B })}
          </span>
          <span>{t('games.satat.tricksLabel', { a: view.data.teamTricks.A, b: view.data.teamTricks.B })}</span>
          {view.data.trumpSuit ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {t('games.satat.trumpLabel', { suit: t(`cards.suits.${view.data.trumpSuit}`) })}
            </span>
          ) : null}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="min-h-[34px] rounded-lg border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
          >
            {t('games.satat.trickHistoryToggle', { count: view.data.trickHistory.length })}
          </button>
          <button
            type="button"
            onClick={() => setMatchNonce((n) => n + 1)}
            className="min-h-[34px] rounded-lg border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
          >
            {t('sandbox.newMatch')}
          </button>
        </div>
      </div>

      {view.data.roundResultKind === 'kapot_7' || view.data.roundResultKind === 'kapot_13' ? (
        <div className="animate-pulse rounded-2xl border border-amber-400 bg-amber-50 px-4 py-2 text-center text-sm font-extrabold text-amber-900">
          {t('games.satat.kapotCelebration', {
            team: view.data.roundWinnerTeam === 'A' ? t('games.satat.teamA') : t('games.satat.teamB'),
            kind: view.data.roundResultKind === 'kapot_13' ? '13-0' : '7-0',
          })}
        </div>
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="flex justify-center">
          <div className="rounded-2xl border border-white/20 bg-black/25 px-4 py-1.5 text-xs font-bold">
            {t('games.satat.partnerLabel')} ({t('games.satat.teamA')}): {view.data.handCounts['bot-2']}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="rounded-2xl border border-white/15 bg-black/25 px-3 py-1.5 font-semibold">
            {t('games.satat.opponentLeft')} ({t('games.satat.teamB')}): {view.data.handCounts['bot-1']}
          </div>

          <div className="flex min-h-[110px] flex-wrap items-center justify-center gap-2">
            {view.data.currentTrick.map((entry) => (
              <div key={entry.card.id} className="flex flex-col items-center gap-1">
                <Card
                  card={entry.card}
                  compact
                  jokerLabel={t('cards.joker')}
                  ariaLabel={formatCardAriaLabel(entry.card, t)}
                />
                <span className="text-[10px] font-semibold">
                  {entry.player === HUMAN_ID ? t('sandbox.you') : entry.player}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-white/15 bg-black/25 px-3 py-1.5 font-semibold">
            {t('games.satat.opponentRight')} ({t('games.satat.teamB')}): {view.data.handCounts['bot-3']}
          </div>
        </div>

        {latestSignal ? (
          <div className="mx-auto animate-bounce rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950">
            {latestSignal.player === HUMAN_ID ? t('sandbox.you') : latestSignal.player}:{' '}
            {t(`games.satat.signals.${latestSignal.signal}`)}
          </div>
        ) : null}

        {showHistory && view.data.trickHistory.length > 0 ? (
          <div className="max-h-32 overflow-y-auto rounded-2xl bg-black/35 p-2.5 text-xs">
            {view.data.trickHistory.map((rec) => (
              <div key={rec.trickNumber} className="flex justify-between py-0.5">
                <span>#{rec.trickNumber}</span>
                <span>
                  {rec.winner} ({rec.winningTeam})
                </span>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      {view.phase === 'call_trump' && legal.some((a) => a.type === 'call_trump') ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-bold">{t('games.satat.callTrumpPrompt')}:</span>
          {SUITS.map((suit) => (
            <button
              key={suit}
              type="button"
              onClick={() => dispatch({ type: 'call_trump', player: HUMAN_ID, suit })}
              className="min-h-[40px] rounded-xl bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
            >
              {t(`cards.suits.${suit}`)}
            </button>
          ))}
          {legal.some((a) => a.type === 'request_reshuffle') ? (
            <button
              type="button"
              onClick={() => dispatch({ type: 'request_reshuffle', player: HUMAN_ID })}
              className="min-h-[40px] rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-900"
            >
              {t('games.satat.reshuffle', {
                used: view.data.reshufflesUsed,
                max: view.data.maxReshufflesPerRound,
              })}
            </button>
          ) : null}
        </div>
      ) : null}

      {view.phase === 'kapot_decision' && legal.some((a) => a.type === 'kapot_stop') ? (
        <div className="flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-amber-400 bg-amber-50 p-3 text-xs font-bold text-amber-900">
          <span>
            {t('games.satat.kapotDecisionPrompt', {
              pts7: config.kapot7Points,
              pts13: config.kapot13Points,
            })}
          </span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'kapot_stop', player: HUMAN_ID })}
            className="min-h-[38px] rounded-xl bg-emerald-700 px-4 py-1.5 text-white"
          >
            {t('games.satat.kapotStop')}
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'kapot_push', player: HUMAN_ID })}
            className="min-h-[38px] rounded-xl bg-rose-600 px-4 py-1.5 text-white"
          >
            {t('games.satat.kapotPush')}
          </button>
        </div>
      ) : null}

      {view.phase === 'kapot_exchange' && pendingPair ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-400 bg-amber-50 p-3 text-xs font-bold text-amber-900">
          <span>
            {pendingPair.status === 'loser_give'
              ? t('games.satat.kapotExchangeGive', { count: pendingPair.requiredCount })
              : t('games.satat.kapotExchangeReturn', { count: pendingPair.requiredCount })}
          </span>
          <button
            type="button"
            disabled={selectedExchangeIds.length !== pendingPair.requiredCount}
            onClick={() =>
              dispatch({
                type:
                  pendingPair.status === 'loser_give'
                    ? 'exchange_give_trump'
                    : 'exchange_return_card',
                player: HUMAN_ID,
                cardIds: selectedExchangeIds,
              })
            }
            className="min-h-[38px] rounded-xl bg-sky-700 px-4 py-1.5 text-white disabled:opacity-50"
          >
            {t('games.dutch.confirmPeek')}
          </button>
        </div>
      ) : null}

      {view.phase === 'round_over' && legal.some((a) => a.type === 'next_round') ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => dispatch({ type: 'next_round', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            {t('sandbox.newMatch')}
          </button>
        </div>
      ) : null}

      {view.phase === 'play' ? (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="font-bold">{t('games.satat.signalsTitle')}:</span>
          {SATAT_SIGNALS.map((sig) => (
            <button
              key={sig}
              type="button"
              disabled={cooldownLeft > 0}
              title={t(`games.satat.signalMeanings.${sig}`)}
              onClick={() => triggerSignal(sig)}
              className="min-h-[36px] rounded-xl border border-amber-400 bg-amber-50 px-3 py-1 font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100"
            >
              {t(`games.satat.signals.${sig}`)}
            </button>
          ))}
          {cooldownLeft > 0 ? (
            <span className="text-slate-600 dark:text-slate-300">{t('games.satat.signalCooldown', { sec: cooldownLeft })}</span>
          ) : null}
        </div>
      ) : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <Hand
          cards={view.data.hand}
          layout={handLayout}
          selectedIds={new Set(selectedExchangeIds)}
          highlightedIds={new Set(hint?.highlightCardIds ?? [])}
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if ('hidden' in card) return;
            if (view.phase === 'kapot_exchange') {
              setSelectedExchangeIds((prev) =>
                prev.includes(card.id) ? prev.filter((x) => x !== card.id) : [...prev, card.id],
              );
              return;
            }
            if (legalCardIds.has(card.id)) {
              dispatch({ type: 'play_card', player: HUMAN_ID, cardId: card.id });
            }
          }}
        />
      </div>
    </div>
  );
}
