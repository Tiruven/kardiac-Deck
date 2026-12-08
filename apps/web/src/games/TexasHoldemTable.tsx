import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  texasHoldemModule,
  type HoldemAction,
  type HoldemConfig,
  type HoldemState,
} from '@card-game/engine';
import { createHoldemBot, type BotDifficulty } from '@card-game/bots';
import { getHoldemHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { Hand } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface TexasHoldemTableProps {
  readonly config: HoldemConfig;
  readonly seatCount: number;
  readonly botDifficulty: BotDifficulty;
  readonly isRanked: boolean;
}

const HUMAN_ID = 'human';

const HAND_RANKING_ORDER = [
  'royal_flush',
  'straight_flush',
  'four_of_a_kind',
  'full_house',
  'flush',
  'straight',
  'three_of_a_kind',
  'two_pair',
  'one_pair',
  'high_card',
] as const;

function buildPlayers(seatCount: number): string[] {
  const players = [HUMAN_ID];
  for (let i = 2; i <= seatCount; i += 1) {
    players.push(`bot-${i - 1}`);
  }
  return players;
}

function advanceBots(
  initial: HoldemState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): HoldemState {
  let state = initial;
  const bot = createHoldemBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase === 'hand_over' || state.phase === 'match_over') break;
    if (texasHoldemModule.legalActions(state, HUMAN_ID).length > 0) break;
    let acted = false;
    for (const p of state.players) {
      if (p === HUMAN_ID) continue;
      const legal = texasHoldemModule.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = texasHoldemModule.viewFor(state, p);
      const chosen = bot.chooseAction(view, legal, rng);
      state = texasHoldemModule.apply(state, chosen, rng).state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
  return state;
}

export function TexasHoldemTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
}: TexasHoldemTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [showRankings, setShowRankings] = useState(false);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`holdem-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<HoldemState>(() =>
    advanceBots(texasHoldemModule.init(buildPlayers(seatCount), config, rng), botDifficulty, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`holdem-solo-${matchNonce}`);
    setState(
      advanceBots(
        texasHoldemModule.init(buildPlayers(seatCount), config, nextRng),
        botDifficulty,
        nextRng,
      ),
    );
  }, [config, seatCount, botDifficulty, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const myChips = state.seats[HUMAN_ID]?.chips ?? 0;
      const outcome =
        myChips > config.startingChips ? 'win' : myChips < config.startingChips ? 'loss' : 'push';
      recordMatchResult('texas-holdem', outcome, myChips);
    }
  }, [state.phase, state.seats, config.startingChips, recordMatchResult]);

  const view = texasHoldemModule.viewFor(state, HUMAN_ID);
  const legal = texasHoldemModule.legalActions(state, HUMAN_ID);
  const hint = getHoldemHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));
  const mySeat = view.data.seats[HUMAN_ID]!;

  const dispatch = (action: HoldemAction) => {
    const applied = texasHoldemModule.apply(state, action, rng).state;
    setState(advanceBots(applied, botDifficulty, rng));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span>
            {t('sandbox.roundLabel', { round: view.round })} / {config.targetHands}
          </span>
          <span className="text-emerald-700 dark:text-emerald-300">
            {t('games.texasHoldem.potLabel', { pot: view.data.pot })}
          </span>
          {view.data.myBestHand ? (
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-bold text-sky-900 dark:bg-sky-950 dark:text-sky-200">
              {t('games.texasHoldem.bestHandLabel', {
                hand: t(`games.texasHoldem.rankings.${view.data.myBestHand.label}`),
              })}
            </span>
          ) : null}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowRankings((v) => !v)}
            className="min-h-[34px] rounded-lg border border-sky-400 bg-sky-50 px-2.5 py-1 font-semibold text-sky-900 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-200"
          >
            {t('games.texasHoldem.handRankingsToggle')}
          </button>
          <button
            type="button"
            onClick={() => setMatchNonce((n) => n + 1)}
            className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold dark:border-slate-700 dark:bg-slate-800"
          >
            {t('sandbox.newMatch')}
          </button>
        </div>
      </div>

      {showRankings ? (
        <section className="rounded-2xl border border-sky-300 bg-sky-50/80 p-3 text-xs dark:border-sky-800 dark:bg-sky-950/40">
          <h3 className="mb-1.5 font-bold">{t('games.texasHoldem.handRankingsTitle')}</h3>
          <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {HAND_RANKING_ORDER.map((key, idx) => (
              <li key={key}>
                {idx + 1}. {t(`games.texasHoldem.rankings.${key}`)}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {view.data.players
            .filter((p) => p !== HUMAN_ID)
            .map((pid, idx) => {
              const s = view.data.seats[pid]!;
              return (
                <div
                  key={pid}
                  className="flex flex-col items-center gap-1 rounded-2xl border border-white/15 bg-black/25 p-2 text-xs"
                >
                  <span className="font-bold">
                    {t('sandbox.bot', { num: idx + 1 })} (${s.chips})
                  </span>
                  <Hand
                    cards={s.holeCards}
                    layout="row"
                    compact
                    jokerLabel={t('cards.joker')}
                    getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                  />
                </div>
              );
            })}
        </div>

        <div className="flex min-h-[110px] flex-col items-center justify-center gap-2">
          {view.data.communityCards.length > 0 ? (
            <Hand
              cards={view.data.communityCards}
              layout="row"
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : (
            <span className="text-xs uppercase tracking-widest text-emerald-200">
              {view.data.street}
            </span>
          )}
        </div>

        <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/25 p-3">
          <span className="text-xs font-bold">
            {t('sandbox.you')} (${mySeat.chips})
          </span>
          <Hand
            cards={mySeat.holeCards}
            layout="row"
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          />
        </div>
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        {legal.map((action, idx) => {
          const label =
            action.type === 'raise'
              ? t('games.texasHoldem.actions.raise', { amount: action.amount })
              : t(`games.texasHoldem.actions.${action.type}`);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => dispatch(action)}
              className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
