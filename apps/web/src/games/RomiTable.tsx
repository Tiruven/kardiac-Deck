import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  romiModule,
  type RomiAction,
  type RomiConfig,
  type RomiState,
} from '@card-game/engine';
import { createRomiBot, type BotDifficulty } from '@card-game/bots';
import { getRomiHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { Hand, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface RomiTableProps {
  readonly config: RomiConfig;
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
  initial: RomiState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): RomiState {
  let state = initial;
  const bot = createRomiBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') break;
    const actor = state.players[state.currentPlayerIndex]!;
    if (actor === HUMAN_ID) break;
    const legal = romiModule.legalActions(state, actor);
    if (legal.length === 0) break;
    const chosen = bot.chooseAction(romiModule.viewFor(state, actor), legal, rng);
    state = romiModule.apply(state, chosen, rng).state;
  }
  return state;
}

export function RomiTable({ config, seatCount, botDifficulty, isRanked }: RomiTableProps) {
  const { t } = useTranslation();
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);

  const [matchNonce, setMatchNonce] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const recordedRef = useRef(false);

  const players = useMemo(() => buildPlayers(seatCount), [seatCount]);
  const rng = useMemo(() => createRng(`romi-${matchNonce}-${Date.now()}`), [matchNonce]);
  const [state, setState] = useState<RomiState>(() => {
    recordedRef.current = false;
    return advanceBots(romiModule.init(players, config, rng), botDifficulty, rng);
  });

  useEffect(() => {
    recordedRef.current = false;
    setSelectedIds([]);
    setState(advanceBots(romiModule.init(players, config, rng), botDifficulty, rng));
  }, [players, config, botDifficulty, rng]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const myScore = state.scores[HUMAN_ID] ?? 0;
      const maxScore = Math.max(...Object.values(state.scores));
      recordMatchResult('romi', myScore >= maxScore ? 'win' : 'loss', myScore);
    }
  }, [state.phase, state.scores, recordMatchResult]);

  const view = romiModule.viewFor(state, HUMAN_ID);
  const legal = romiModule.legalActions(state, HUMAN_ID);
  const hint = getRomiHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));

  const dispatch = (action: RomiAction) => {
    const applied = romiModule.apply(state, action, rng).state;
    setSelectedIds([]);
    setState(advanceBots(applied, botDifficulty, rng));
  };

  const canMeldSet = legal.some(
    (a) =>
      a.type === 'meld' &&
      a.kind === 'set' &&
      a.cardIds.length === selectedIds.length &&
      selectedIds.every((id) => a.cardIds.includes(id)),
  );
  const canMeldRun = legal.some(
    (a) =>
      a.type === 'meld' &&
      a.kind === 'run' &&
      a.cardIds.length === selectedIds.length &&
      selectedIds.every((id) => a.cardIds.includes(id)),
  );
  const canDiscard =
    selectedIds.length === 1 &&
    legal.some((a) => a.type === 'discard' && a.cardId === selectedIds[0]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-bold">
          <span>{t('sandbox.roundLabel', { round: view.round })}</span>
          <span>
            {t('cards.score')}: {view.data.scores[HUMAN_ID] ?? 0}
          </span>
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
        <div className="flex flex-wrap justify-center gap-2 text-xs">
          {view.data.players
            .filter((p) => p !== HUMAN_ID)
            .map((pid, idx) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1">
                {t('sandbox.bot', { num: idx + 1 })}: {view.data.handCounts[pid]} ({view.data.scores[pid] ?? 0})
              </div>
            ))}
        </div>

        <div className="flex flex-wrap justify-center gap-4">
          <Pile
            label={t('sandbox.drawPile')}
            count={view.data.stockCount}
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
            count={view.data.discardCount}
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

        {view.data.melds.length > 0 ? (
          <div className="flex w-full flex-col items-center gap-2 rounded-2xl bg-black/25 p-3">
            <span className="text-xs font-bold">{t('games.romi.meldsTitle')}</span>
            <div className="flex flex-wrap justify-center gap-3">
              {view.data.melds.map((meld) => {
                const canLayOffHere =
                  selectedIds.length === 1 &&
                  legal.some(
                    (a) =>
                      a.type === 'lay_off' &&
                      a.cardId === selectedIds[0] &&
                      a.meldId === meld.id,
                  );
                return (
                  <button
                    key={meld.id}
                    type="button"
                    disabled={!canLayOffHere}
                    onClick={() =>
                      canLayOffHere &&
                      dispatch({
                        type: 'lay_off',
                        player: HUMAN_ID,
                        cardId: selectedIds[0]!,
                        meldId: meld.id,
                      })
                    }
                    className={`rounded-xl border p-1.5 ${
                      canLayOffHere
                        ? 'border-amber-400 bg-amber-500/20'
                        : 'border-white/15 bg-black/20'
                    }`}
                  >
                    <Hand
                      cards={meld.cards}
                      layout="row"
                      compact
                      jokerLabel={t('cards.joker')}
                      getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap justify-center gap-2">
        {legal.some((a) => a.type === 'draw_stock') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'draw_stock', player: HUMAN_ID })}
            className="min-h-[40px] rounded-xl bg-sky-600 px-4 py-1.5 text-xs font-bold text-white"
          >
            {t('games.romi.drawStock')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'draw_discard') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'draw_discard', player: HUMAN_ID })}
            className="min-h-[40px] rounded-xl bg-amber-600 px-4 py-1.5 text-xs font-bold text-white"
          >
            {t('games.romi.drawDiscard')}
          </button>
        ) : null}
        {view.phase === 'play' ? (
          <>
            <button
              type="button"
              disabled={!canMeldSet}
              onClick={() =>
                dispatch({ type: 'meld', player: HUMAN_ID, kind: 'set', cardIds: selectedIds })
              }
              className="min-h-[40px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {t('games.romi.meldSet')}
            </button>
            <button
              type="button"
              disabled={!canMeldRun}
              onClick={() =>
                dispatch({ type: 'meld', player: HUMAN_ID, kind: 'run', cardIds: selectedIds })
              }
              className="min-h-[40px] rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {t('games.romi.meldRun')}
            </button>
            <button
              type="button"
              disabled={!canDiscard}
              onClick={() =>
                dispatch({ type: 'discard', player: HUMAN_ID, cardId: selectedIds[0]! })
              }
              className="min-h-[40px] rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {t('games.romi.discard')}
            </button>
          </>
        ) : null}
        {view.phase === 'round_over' ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'next_round', player: HUMAN_ID })}
            className="min-h-[40px] rounded-xl bg-emerald-600 px-5 py-1.5 text-xs font-bold text-white"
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
          highlightedIds={new Set(hint?.highlightCardIds ?? [])}
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if ('hidden' in card) return;
            setSelectedIds((prev) =>
              prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id],
            );
          }}
        />
      </div>
    </div>
  );
}
