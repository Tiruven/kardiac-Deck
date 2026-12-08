import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  dutchModule,
  type DutchAction,
  type DutchConfig,
  type DutchState,
} from '@card-game/engine';
import { createDutchBot, type BotDifficulty } from '@card-game/bots';
import { getDutchHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { Card, Hand, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface DutchTableProps {
  readonly config: DutchConfig;
  readonly seatCount: number;
  readonly botDifficulty: BotDifficulty;
  readonly isRanked: boolean;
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
  initial: DutchState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): DutchState {
  let state = initial;
  const bot = createDutchBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') break;
    if (state.phase === 'snap_window') {
      // Allow human a chance to snap or continue
      break;
    }
    if (dutchModule.legalActions(state, HUMAN_ID).length > 0) break;
    let acted = false;
    for (const p of state.players) {
      if (p === HUMAN_ID) continue;
      const legal = dutchModule.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = dutchModule.viewFor(state, p);
      const chosen = bot.chooseAction(view, legal, rng);
      state = dutchModule.apply(state, chosen, rng).state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
  return state;
}

export function DutchTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
}: DutchTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`dutch-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<DutchState>(() =>
    advanceBots(dutchModule.init(buildPlayers(seatCount), config, rng), botDifficulty, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`dutch-solo-${matchNonce}`);
    setState(
      advanceBots(dutchModule.init(buildPlayers(seatCount), config, nextRng), botDifficulty, nextRng),
    );
  }, [config, seatCount, botDifficulty, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const myScore = state.scores[HUMAN_ID] ?? 0;
      const minScore = Math.min(...Object.values(state.scores));
      recordMatchResult('dutch', myScore <= minScore ? 'win' : 'loss', myScore);
    }
  }, [state.phase, state.scores, recordMatchResult]);

  const view = dutchModule.viewFor(state, HUMAN_ID);
  const legal = dutchModule.legalActions(state, HUMAN_ID);
  const hint = getDutchHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));

  const dispatch = (action: DutchAction) => {
    const applied = dutchModule.apply(state, action, rng).state;
    setState(advanceBots(applied, botDifficulty, rng));
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span>{t('sandbox.roundLabel', { round: view.round })}</span>
          <span>
            {t('cards.score')}: {view.data.scores[HUMAN_ID] ?? 0} / {config.targetScore}
          </span>
          {view.data.dutchCaller ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
              {t('games.dutch.dutchCalledBadge', { player: view.data.dutchCaller })}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => setMatchNonce((n) => n + 1)}
          className="min-h-[34px] rounded-lg border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
        >
          {t('sandbox.newMatch')}
        </button>
      </div>

      <section className="flex flex-col items-center gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="flex flex-wrap justify-center gap-3">
          <Pile
            label={t('sandbox.drawPile')}
            count={view.data.drawPileCount}
            faceDown
            emptyLabel={t('sandbox.emptyPile')}
            onClick={
              legal.some((a) => a.type === 'draw_stock')
                ? () => dispatch({ type: 'draw_stock', player: HUMAN_ID })
                : undefined
            }
          />
          <Pile
            label={t('sandbox.discardPile')}
            count={view.data.discardPileCount}
            topCard={view.data.topDiscard}
            emptyLabel={t('sandbox.emptyPile')}
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            onClick={
              legal.some((a) => a.type === 'draw_discard')
                ? () => dispatch({ type: 'draw_discard', player: HUMAN_ID })
                : undefined
            }
          />
        </div>

        {view.data.drawnCard ? (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/30 p-3">
            <Card
              card={view.data.drawnCard}
              jokerLabel={t('cards.joker')}
              ariaLabel={formatCardAriaLabel(view.data.drawnCard, t)}
            />
            <span className="text-xs">{t('games.dutch.swapPrompt')}</span>
          </div>
        ) : null}

        <div data-testid="dutch-grid" className="flex flex-col items-center gap-2">
          <span className="text-xs font-bold">{t('sandbox.you')}</span>
          <Hand
            cards={view.data.hand}
            layout="grid"
            highlightedIds={new Set(hint?.highlightCardIds ?? [])}
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            onCardClick={(_card, idx) => {
              if (view.phase === 'drawn_stock' || view.phase === 'drawn_discard') {
                dispatch({ type: 'swap_own', player: HUMAN_ID, cardIndex: idx });
              } else if (view.phase === 'power_decision' && view.data.pendingPower === 'queen') {
                dispatch({ type: 'use_queen_peek', player: HUMAN_ID, cardIndex: idx });
              } else if (view.phase === 'snap_window') {
                dispatch({ type: 'snap', player: HUMAN_ID, cardIndex: idx });
              }
            }}
          />
        </div>
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        {legal.some((a) => a.type === 'peek_initial') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'peek_initial', player: HUMAN_ID, indices: [0, 1] })}
            className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.confirmPeek')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'draw_stock') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'draw_stock', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.drawStock')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'draw_discard') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'draw_discard', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.drawDiscard')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'discard_drawn') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'discard_drawn', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            {t('games.dutch.discardDrawn')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'call_dutch') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'call_dutch', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.callDutch')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'skip_power') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'skip_power', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-slate-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.skipPower')}
          </button>
        ) : null}
        {view.phase === 'snap_window' ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'close_snap_window', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.dutch.closeSnap')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'next_round') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'next_round', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white"
          >
            {t('sandbox.nextRound')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
