import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  fammePModule,
  type FammePAction,
  type FammePConfig,
  type FammePState,
} from '@card-game/engine';
import { createFammePBot, type BotDifficulty } from '@card-game/bots';
import { getFammePHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { Card, Hand } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface FammePTableProps {
  readonly config: FammePConfig;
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
  initial: FammePState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): FammePState {
  let state = initial;
  const bot = createFammePBot(difficulty);
  for (let guard = 0; guard < 150; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') break;
    const actor = state.players[state.currentPlayerIndex]!;
    if (actor === HUMAN_ID) break;
    const legal = fammePModule.legalActions(state, actor);
    if (legal.length === 0) break;
    const chosen = bot.chooseAction(fammePModule.viewFor(state, actor), legal, rng);
    state = fammePModule.apply(state, chosen, rng).state;
  }
  return state;
}

export function FammePTable({ config, seatCount, botDifficulty, isRanked }: FammePTableProps) {
  const { t } = useTranslation();
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);

  const [matchNonce, setMatchNonce] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const recordedRef = useRef(false);

  const players = useMemo(() => buildPlayers(seatCount), [seatCount]);
  const rng = useMemo(() => createRng(`famme-${matchNonce}-${Date.now()}`), [matchNonce]);
  const [state, setState] = useState<FammePState>(() => {
    recordedRef.current = false;
    return advanceBots(fammePModule.init(players, config, rng), botDifficulty, rng);
  });

  useEffect(() => {
    recordedRef.current = false;
    setSelectedIds([]);
    setState(advanceBots(fammePModule.init(players, config, rng), botDifficulty, rng));
  }, [players, config, botDifficulty, rng]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const myLosses = state.losses[HUMAN_ID] ?? 0;
      const minLosses = Math.min(...Object.values(state.losses));
      recordMatchResult('famme-p', myLosses <= minLosses ? 'win' : 'loss', myLosses);
    }
  }, [state.phase, state.losses, recordMatchResult]);

  const view = fammePModule.viewFor(state, HUMAN_ID);
  const legal = fammePModule.legalActions(state, HUMAN_ID);
  const hint = getFammePHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));

  const dispatch = (action: FammePAction) => {
    const applied = fammePModule.apply(state, action, rng).state;
    setSelectedIds([]);
    setState(advanceBots(applied, botDifficulty, rng));
  };

  const canDiscardSelectedPair =
    selectedIds.length === 2 &&
    legal.some(
      (a) =>
        a.type === 'discard_pair' &&
        ((a.cardIds[0] === selectedIds[0] && a.cardIds[1] === selectedIds[1]) ||
          (a.cardIds[0] === selectedIds[1] && a.cardIds[1] === selectedIds[0])),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-bold">
          <span>{t('sandbox.roundLabel', { round: view.round })}</span>
          <span>{t('games.fammeP.lossesLabel', { count: view.data.losses[HUMAN_ID] ?? 0 })}</span>
        </div>
        <button
          type="button"
          onClick={() => setMatchNonce((n) => n + 1)}
          className="min-h-[34px] rounded-lg border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
        >
          {t('sandbox.newMatch')}
        </button>
      </div>

      {view.data.roundLoser ? (
        <div className="animate-bounce rounded-2xl border border-rose-400 bg-rose-50 px-4 py-2 text-center text-sm font-extrabold text-rose-900">
          {t('games.fammeP.loserBanner', {
            player:
              view.data.roundLoser === HUMAN_ID ? t('sandbox.you') : view.data.roundLoser,
          })}
        </div>
      ) : null}

      <section className="flex flex-col items-center gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {view.data.players
            .filter((p) => p !== HUMAN_ID)
            .map((pid, idx) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1">
                {t('sandbox.bot', { num: idx + 1 })}: {view.data.handCounts[pid]} (
                {t('games.fammeP.lossesLabel', { count: view.data.losses[pid] ?? 0 })})
              </div>
            ))}
        </div>

        {view.phase === 'draw_neighbor' &&
        view.data.currentPlayer === HUMAN_ID &&
        view.data.neighborPlayer ? (
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-semibold">
              {t('games.fammeP.drawPrompt', {
                neighbor: view.data.neighborPlayer,
                count: view.data.neighborCardCount,
              })}
            </span>
            <div className="flex flex-wrap justify-center gap-1">
              {Array.from({ length: view.data.neighborCardCount }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    dispatch({ type: 'draw_from_neighbor', player: HUMAN_ID, cardIndex: idx })
                  }
                  className="transition-transform hover:-translate-y-1.5"
                >
                  <Card
                    card={{ id: `neighbor-hidden-${idx}`, hidden: true }}
                    compact
                    jokerLabel={t('cards.joker')}
                    ariaLabel={`${view.data.neighborPlayer} #${idx + 1}`}
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap justify-center gap-2">
        {legal.some((a) => a.type === 'discard_all_pairs') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'discard_all_pairs', player: HUMAN_ID })}
            className="min-h-[40px] rounded-xl bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
          >
            {t('games.fammeP.discardAllPairs')}
          </button>
        ) : null}
        {view.phase === 'discard_pairs' ? (
          <button
            type="button"
            disabled={!canDiscardSelectedPair}
            onClick={() =>
              dispatch({
                type: 'discard_pair',
                player: HUMAN_ID,
                cardIds: [selectedIds[0]!, selectedIds[1]!],
              })
            }
            className="min-h-[40px] rounded-xl bg-sky-700 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
          >
            {t('games.fammeP.discardPair')}
          </button>
        ) : null}
        {view.phase === 'round_over' ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'next_round', player: HUMAN_ID })}
            className="min-h-[40px] rounded-xl bg-emerald-700 px-5 py-1.5 text-xs font-bold text-white"
          >
            {t('sandbox.newMatch')}
          </button>
        ) : null}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <Hand
          cards={view.data.hand}
          layout={handLayout}
          selectedIds={new Set(selectedIds)}
          highlightedIds={
            new Set([
              ...(hint?.highlightCardIds ?? []),
              ...(view.data.lastDrawnCardId ? [view.data.lastDrawnCardId] : []),
            ])
          }
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if ('hidden' in card) return;
            setSelectedIds((prev) =>
              prev.includes(card.id)
                ? prev.filter((id) => id !== card.id)
                : prev.length < 2
                  ? [...prev, card.id]
                  : [prev[1]!, card.id],
            );
          }}
        />
      </div>
    </div>
  );
}
