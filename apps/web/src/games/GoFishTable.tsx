import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createRng,
  goFishModule,
  type GoFishAction,
  type GoFishConfig,
  type GoFishState,
} from '@card-game/engine';
import { createGoFishBot, type BotDifficulty } from '@card-game/bots';
import { getGoFishHint, resolveEffectiveHintLevel } from '@card-game/hints';
import { isHiddenCard, type Rank } from '@card-game/shared';
import { DropZone, Hand, Pile } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useStatsStore } from '../store/stats.js';
import { HintBar } from '../components/HintBar.js';
import { PracticeExplainBanner } from '../components/PracticeExplainBanner.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

export interface GoFishTableProps {
  readonly config: GoFishConfig;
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

function advanceBotTurns(
  initial: GoFishState,
  difficulty: BotDifficulty,
  rng: ReturnType<typeof createRng>,
): GoFishState {
  let state = initial;
  const bot = createGoFishBot(difficulty);
  for (let guard = 0; guard < 120; guard += 1) {
    if (state.phase !== 'playing') {
      break;
    }
    const active = state.players[state.currentPlayerIndex]!;
    if (active === HUMAN_ID) {
      break;
    }
    const legal = goFishModule.legalActions(state, active);
    if (legal.length === 0) {
      break;
    }
    const view = goFishModule.viewFor(state, active);
    const chosen = bot.chooseAction(view, legal, rng);
    state = goFishModule.apply(state, chosen, rng).state;
  }
  return state;
}

export function GoFishTable({
  config,
  seatCount,
  botDifficulty,
  isRanked,
  practiceMode,
  onDisablePractice,
}: GoFishTableProps) {
  const { t } = useTranslation();
  const hintLevel = usePreferencesStore((s) => s.hintLevel);
  const handLayout = usePreferencesStore((s) => s.handLayout);
  const recordMatchResult = useStatsStore((s) => s.recordMatchResult);
  const [matchNonce, setMatchNonce] = useState(1);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [practiceDismissedTurn, setPracticeDismissedTurn] = useState(-1);
  const recordedRef = useRef(false);

  const rng = useMemo(() => createRng(`gf-solo-${matchNonce}`), [matchNonce]);
  const [state, setState] = useState<GoFishState>(() =>
    goFishModule.init(buildPlayers(seatCount), config, rng),
  );

  useEffect(() => {
    recordedRef.current = false;
    const nextRng = createRng(`gf-solo-${matchNonce}`);
    setState(goFishModule.init(buildPlayers(seatCount), config, nextRng));
    setSelectedCardId(null);
    setPracticeDismissedTurn(-1);
  }, [config, seatCount, matchNonce]);

  useEffect(() => {
    if (state.phase === 'match_over' && !recordedRef.current) {
      recordedRef.current = true;
      const humanBooks = state.books[HUMAN_ID]?.length ?? 0;
      const maxOther = Math.max(
        0,
        ...state.players
          .filter((p) => p !== HUMAN_ID)
          .map((p) => state.books[p]?.length ?? 0),
      );
      const outcome =
        humanBooks > maxOther ? 'win' : humanBooks < maxOther ? 'loss' : 'push';
      recordMatchResult('go-fish', outcome, humanBooks);
    }
  }, [state.phase, state.books, state.players, recordMatchResult]);

  const view = goFishModule.viewFor(state, HUMAN_ID);
  const legal = goFishModule.legalActions(state, HUMAN_ID);
  const effectiveHint = resolveEffectiveHintLevel(hintLevel, isRanked);
  const hint = getGoFishHint(view, legal, effectiveHint);
  const practiceHint =
    practiceMode && !isRanked ? getGoFishHint(view, legal, 'full') : null;

  const selectedCard = view.data.hand.find((c) => c.id === selectedCardId);
  const selectedRank: Rank | null =
    selectedCard && selectedCard.kind === 'standard' ? selectedCard.rank : null;

  const runAction = (action: GoFishAction) => {
    const applied = goFishModule.apply(state, action, rng).state;
    const afterBots = advanceBotTurns(applied, botDifficulty, rng);
    setState(afterBots);
    setSelectedCardId(null);
    setPracticeDismissedTurn(state.turnNumber);
  };

  const askOpponentWithCardId = (targetId: string, cardId: string) => {
    const card = view.data.hand.find((c) => c.id === cardId);
    if (!card || card.kind !== 'standard') return;
    const matching = legal.find(
      (a) => a.type === 'ask' && a.target === targetId && a.rank === card.rank,
    );
    if (matching) {
      runAction(matching);
    }
  };

  const formatName = (id: string) => {
    if (id === HUMAN_ID) return t('sandbox.you');
    const idx = view.data.players.indexOf(id);
    return t('sandbox.bot', { num: idx });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 font-semibold">
          <span>{t('games.goFish.booksLabel', { count: view.data.books[HUMAN_ID]?.length ?? 0 })}</span>
          <span className="text-slate-500 dark:text-slate-400">
            {t('games.goFish.pondLabel')}: {view.data.pondCount}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMatchNonce((n) => n + 1)}
          className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
        >
          {t('sandbox.newMatch')}
        </button>
      </div>

      {practiceMode &&
      !isRanked &&
      legal.length > 0 &&
      practiceDismissedTurn !== state.turnNumber ? (
        <PracticeExplainBanner
          hint={practiceHint}
          onContinue={() => setPracticeDismissedTurn(state.turnNumber)}
          onDisable={onDisablePractice}
        />
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {view.data.players
            .filter((p) => p !== HUMAN_ID)
            .map((botId) => {
              const count = view.data.handCounts[botId] ?? 0;
              const canAskTarget =
                selectedRank !== null &&
                legal.some(
                  (a) => a.type === 'ask' && a.target === botId && a.rank === selectedRank,
                );
              const books = view.data.books[botId] ?? [];

              return (
                <DropZone
                  key={botId}
                  label={formatName(botId)}
                  isValidTarget={canAskTarget}
                  onClick={
                    canAskTarget && selectedCardId
                      ? () => askOpponentWithCardId(botId, selectedCardId)
                      : undefined
                  }
                  onDropCard={(droppedId) => askOpponentWithCardId(botId, droppedId)}
                  className="flex flex-col items-center gap-2 p-3"
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span>{formatName(botId)}</span>
                    <span className="rounded bg-black/30 px-1.5 py-0.5">
                      {t('games.goFish.booksLabel', { count: books.length })}
                    </span>
                  </div>
                  {count > 0 ? (
                    <Hand
                      cards={view.data.opponentHands[botId] ?? []}
                      layout="fan"
                      compact
                      faceDown
                      jokerLabel={t('cards.joker')}
                      getCardAriaLabel={(_c, idx) =>
                        `${formatName(botId)} ${t('cards.hidden')} ${idx + 1}`
                      }
                    />
                  ) : null}
                </DropZone>
              );
            })}
        </div>

        <div className="flex flex-col items-center gap-2">
          <Pile
            label={t('games.goFish.pondLabel')}
            count={view.data.pondCount}
            faceDown
            emptyLabel={t('sandbox.emptyPile')}
            jokerLabel={t('cards.joker')}
            onClick={
              legal.some((a) => a.type === 'fish')
                ? () => runAction({ type: 'fish', player: HUMAN_ID })
                : undefined
            }
          />
          <p className="text-center text-xs text-emerald-100">
            {selectedRank
              ? t('games.goFish.selectedRank', { rank: selectedRank })
              : t('games.goFish.askPrompt')}
          </p>
          {legal.some((a) => a.type === 'fish') ? (
            <button
              type="button"
              onClick={() => runAction({ type: 'fish', player: HUMAN_ID })}
              className="min-h-[40px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              {t('games.goFish.fishButton')}
            </button>
          ) : null}
        </div>
      </section>

      <HintBar hint={hint} isRanked={isRanked} />

      <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <Hand
          cards={view.data.hand}
          layout={handLayout}
          selectedIds={selectedCardId ? new Set([selectedCardId]) : undefined}
          highlightedIds={new Set(hint?.highlightCardIds ?? [])}
          jokerLabel={t('cards.joker')}
          getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          onCardClick={(card) => {
            if (!isHiddenCard(card)) {
              setSelectedCardId((prev) => (prev === card.id ? null : card.id));
            }
          }}
        />
      </section>

      {view.data.history.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-1.5 font-bold">{t('games.goFish.historyTitle')}</h3>
          <ul className="flex max-h-32 flex-col gap-1 overflow-y-auto text-slate-600 dark:text-slate-300">
            {view.data.history.slice(-6).map((rec) => (
              <li key={rec.turn}>
                {rec.target && rec.rank
                  ? rec.gotCount > 0
                    ? t('games.goFish.turnSummaryGot', {
                        asker: formatName(rec.asker),
                        target: formatName(rec.target),
                        rank: rec.rank,
                        count: rec.gotCount,
                      })
                    : t('games.goFish.turnSummaryFish', {
                        asker: formatName(rec.asker),
                        target: formatName(rec.target),
                        rank: rec.rank,
                      })
                  : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
