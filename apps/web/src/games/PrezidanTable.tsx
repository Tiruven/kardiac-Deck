import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  prezidanModule,
  type PrezidanAction,
  type PrezidanConfig,
  type PrezidanState,
} from '@card-game/engine';
import { createPrezidanBot, type BotDifficulty } from '@card-game/bots';
import { getPrezidanHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { isHiddenCard } from '@card-game/shared';
import { Hand, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface PrezidanTableProps {
  readonly config: PrezidanConfig;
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
  initial: PrezidanState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): PrezidanState {
  let state = initial;
  const bot = createPrezidanBot(difficulty);
  for (let guard = 0; guard < 150; guard += 1) {
    if (state.phase === 'round_over' || state.phase === 'match_over') break;
    if (prezidanModule.legalActions(state, HUMAN_ID).length > 0) break;
    let acted = false;
    for (const p of state.players) {
      if (p === HUMAN_ID) continue;
      const legal = prezidanModule.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = prezidanModule.viewFor(state, p);
      const chosen = bot.chooseAction(view, legal, rng);
      state = prezidanModule.apply(state, chosen, rng).state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
  return state;
}

export function PrezidanTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
}: PrezidanTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`prez-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<PrezidanState>(() =>
    advanceBots(prezidanModule.init(buildPlayers(seatCount), config, rng), botDifficulty, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`prez-solo-${matchNonce}`);
    setState(
      advanceBots(
        prezidanModule.init(buildPlayers(seatCount), config, nextRng),
        botDifficulty,
        nextRng,
      ),
    );
    setSelectedIds([]);
  }, [config, seatCount, botDifficulty, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const myScore = state.scores[HUMAN_ID] ?? 0;
      const maxScore = Math.max(...Object.values(state.scores));
      recordMatchResult('prezidan', myScore >= maxScore ? 'win' : 'loss', myScore);
    }
  }, [state.phase, state.scores, recordMatchResult]);

  const view = prezidanModule.viewFor(state, HUMAN_ID);
  const legal = prezidanModule.legalActions(state, HUMAN_ID);
  const hint = getPrezidanHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));

  const dispatch = (action: PrezidanAction) => {
    const applied = prezidanModule.apply(state, action, rng).state;
    setState(advanceBots(applied, botDifficulty, rng));
    setSelectedIds([]);
  };

  const canPlaySelected = legal.some(
    (a) =>
      a.type === 'play_set' &&
      a.cardIds.length === selectedIds.length &&
      selectedIds.every((id) => a.cardIds.includes(id)),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 font-semibold">
          <span>{t('sandbox.roundLabel', { round: view.round })}</span>
          <span>
            {t('cards.score')}: {view.data.scores[HUMAN_ID] ?? 0}
          </span>
          {view.data.revolutionActive ? (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 font-bold text-white">
              {t('games.prezidan.revolutionBadge')}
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
        <div className="flex flex-wrap justify-center gap-3 text-xs">
          {view.data.players.map((pid, idx) => (
            <div key={pid} className="rounded-xl bg-black/25 px-3 py-1.5">
              <strong>{pid === HUMAN_ID ? t('sandbox.you') : t('sandbox.bot', { num: idx })}</strong>
              : {view.data.handCounts[pid]} ({t(`games.prezidan.titles.${view.data.titles[pid]}`)})
            </div>
          ))}
        </div>

        <Pile
          label={t('games.prezidan.pileLabel')}
          count={view.data.pile.length}
          topCard={
            view.data.pile.length > 0
              ? view.data.pile[view.data.pile.length - 1]
              : null
          }
          emptyLabel={t('sandbox.emptyPile')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
        />
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <div className="flex flex-wrap justify-center gap-2">
        {legal.some((a) => a.type === 'play_set') ? (
          <button
            type="button"
            disabled={!canPlaySelected}
            onClick={() =>
              dispatch({ type: 'play_set', player: HUMAN_ID, cardIds: selectedIds })
            }
            className="min-h-[42px] rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {t('games.prezidan.playSelected', { count: selectedIds.length })}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'pass') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'pass', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-slate-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t('games.prezidan.pass')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'exchange_return') ? (
          <button
            type="button"
            onClick={() =>
              dispatch(legal.find((a) => a.type === 'exchange_return')!)
            }
            className="min-h-[42px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
          >
            {t('games.prezidan.exchangeConfirm')}
          </button>
        ) : null}
        {legal.some((a) => a.type === 'next_round') ? (
          <button
            type="button"
            onClick={() => dispatch({ type: 'next_round', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
          >
            {t('sandbox.nextRound')}
          </button>
        ) : null}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Hand
          cards={view.data.hand}
          layout={handLayout}
          selectedIds={new Set(selectedIds)}
          highlightedIds={new Set(hint?.highlightCardIds ?? [])}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if (isHiddenCard(card)) return;
            setSelectedIds((prev) =>
              prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id],
            );
          }}
        />
      </section>
    </div>
  );
}
