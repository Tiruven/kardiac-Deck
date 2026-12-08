import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  cheatModule,
  createRng,
  type CheatAction,
  type CheatConfig,
  type CheatState,
} from '@card-game/engine';
import { createCheatBot, type BotDifficulty } from '@card-game/bots';
import { getCheatHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { isHiddenCard } from '@card-game/shared';
import { Hand, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface CheatTableProps {
  readonly config: CheatConfig;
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
  initial: CheatState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): CheatState {
  let state = initial;
  const bot = createCheatBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase === 'match_over') break;
    if (cheatModule.legalActions(state, HUMAN_ID).length > 0) break;
    let acted = false;
    for (const p of state.players) {
      if (p === HUMAN_ID) continue;
      const legal = cheatModule.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = cheatModule.viewFor(state, p);
      const chosen = bot.chooseAction(view, legal, rng);
      state = cheatModule.apply(state, chosen, rng).state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
  return state;
}

export function CheatTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
}: CheatTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`cheat-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<CheatState>(() =>
    advanceBots(cheatModule.init(buildPlayers(seatCount), config, rng), botDifficulty, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`cheat-solo-${matchNonce}`);
    setState(
      advanceBots(cheatModule.init(buildPlayers(seatCount), config, nextRng), botDifficulty, nextRng),
    );
    setSelectedIds([]);
  }, [config, seatCount, botDifficulty, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      recordMatchResult('cheat', state.winner === HUMAN_ID ? 'win' : 'loss');
    }
  }, [state.phase, state.winner, recordMatchResult]);

  const view = cheatModule.viewFor(state, HUMAN_ID);
  const legal = cheatModule.legalActions(state, HUMAN_ID);
  const hint = getCheatHint(view, legal, resolveEffectiveHintLevel(hintLevel, isRanked));

  const dispatch = (action: CheatAction) => {
    const applied = cheatModule.apply(state, action, rng).state;
    setState(advanceBots(applied, botDifficulty, rng));
    setSelectedIds([]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 font-bold">
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900 dark:bg-amber-950 dark:text-amber-200">
            {t('games.cheat.requiredRank', { rank: view.data.requiredRank })}
          </span>
          <span>{t('games.cheat.pileCount', { count: view.data.pileCount })}</span>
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
          {view.data.players
            .filter((p) => p !== HUMAN_ID)
            .map((pid, idx) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1.5 font-semibold">
                {t('sandbox.bot', { num: idx + 1 })}: {view.data.handCounts[pid]}
              </div>
            ))}
        </div>

        <Pile
          label={t('games.cheat.pileCount', { count: view.data.pileCount })}
          count={view.data.pileCount}
          faceDown
          emptyLabel={t('sandbox.emptyPile')}
        />

        {view.data.lastClaim ? (
          <div className="rounded-xl bg-black/30 px-3 py-1.5 text-xs font-semibold">
            {t('games.cheat.lastClaim', {
              player:
                view.data.lastClaim.claimer === HUMAN_ID
                  ? t('sandbox.you')
                  : view.data.lastClaim.claimer,
              count: view.data.lastClaim.count,
              rank: view.data.lastClaim.claimedRank,
            })}
          </div>
        ) : null}
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      {view.phase === 'play' && view.data.currentPlayer === HUMAN_ID ? (
        <div className="flex justify-center gap-2">
          <button
            type="button"
            disabled={selectedIds.length < 1 || selectedIds.length > 4}
            onClick={() =>
              dispatch({ type: 'play_claim', player: HUMAN_ID, cardIds: selectedIds })
            }
            className="min-h-[42px] rounded-xl bg-sky-700 px-5 py-2 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            {t('games.cheat.playSelected', { count: selectedIds.length })}
          </button>
        </div>
      ) : null}

      {view.phase === 'challenge' && view.data.challengerPlayer === HUMAN_ID ? (
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => dispatch({ type: 'call_cheat', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-500"
          >
            {t('games.cheat.callCheat')}
          </button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'pass_challenge', player: HUMAN_ID })}
            className="min-h-[42px] rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
          >
            {t('games.cheat.passChallenge')}
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Hand
          cards={view.data.hand}
          layout={handLayout}
          selectedIds={new Set(selectedIds)}
          highlightedIds={new Set(hint?.highlightCardIds ?? [])}
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if (isHiddenCard(card)) return;
            setSelectedIds((prev) =>
              prev.includes(card.id)
                ? prev.filter((id) => id !== card.id)
                : prev.length < 4
                  ? [...prev, card.id]
                  : prev,
            );
          }}
        />
      </section>
    </div>
  );
}
