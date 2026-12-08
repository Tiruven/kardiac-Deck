import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { highCardModule } from '@card-game/engine';
import { getHighCardHint, type HintLevel } from '@card-game/hints';
import { isHiddenCard, type VisibleOrHiddenCard } from '@card-game/shared';
import { Hand, Pile, Table, type TableSeat } from '@card-game/ui-cards';
import { usePreferencesStore } from '../store/preferences.js';
import { useSandboxStore } from '../store/sandbox.js';
import { SettingsForm } from '../components/SettingsForm.js';
import { VisualControls } from '../components/VisualControls.js';

export function SandboxPage() {
  const { t } = useTranslation();
  const prefs = usePreferencesStore();
  const sandbox = useSandboxStore();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [seedDraft, setSeedDraft] = useState(sandbox.seed);

  const humanId = sandbox.state.players[0] ?? 'human';
  const view = highCardModule.viewFor(sandbox.state, humanId);
  const legal = highCardModule.legalActions(sandbox.state, humanId);
  const hint = getHighCardHint(view, legal, prefs.hintLevel);

  const getCardLabel = (card: VisibleOrHiddenCard): string => {
    if (isHiddenCard(card)) {
      return t('cards.hidden');
    }
    if (card.kind === 'joker') {
      return card.color === 'red' ? t('cards.redJoker') : t('cards.blackJoker');
    }
    return t('cards.ariaCard', {
      rank: card.rank,
      suit: t(`cards.suits.${card.suit}`),
    });
  };

  const formatPlayerName = (playerId: string, index: number) =>
    playerId === humanId ? t('sandbox.you') : t('sandbox.bot', { num: index });

  const seats: TableSeat[] = view.data.players.map((playerId, index) => {
    const isSelf = playerId === humanId;
    const isWinner = view.data.lastRoundWinners.includes(playerId);
    const played = view.data.playedThisRound[playerId] ?? null;
    const isTurn = sandbox.state.phase === 'playing' && played === null;

    return {
      id: playerId,
      name: formatPlayerName(playerId, index),
      isSelf,
      isActive: isTurn,
      isWinner,
      score: view.data.scores[playerId] ?? 0,
      badge: isWinner ? t('sandbox.winnerBadge') : isTurn ? t('sandbox.turnBadge') : undefined,
      hand: isSelf ? undefined : (view.data.opponentHands[playerId] ?? []),
      playedCard: played,
      playedCardAriaLabel: played ? getCardLabel(played) : undefined,
    };
  });

  const highlightedIds = new Set<string>(hint?.highlightCardIds ?? []);
  const topDiscard =
    view.data.discardPile.length > 0
      ? view.data.discardPile[view.data.discardPile.length - 1]
      : null;

  const sidePanelsContent = (
    <div className="flex flex-col gap-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
          {t('settingsForm.title')}
        </h2>
        <div className="mb-3 flex flex-col gap-2">
          <label
            htmlFor="player-count-select"
            className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
          >
            {t('sandbox.playersLabel')}
          </label>
          <select
            id="player-count-select"
            value={sandbox.playerCount}
            onChange={(e) => sandbox.setPlayerCount(Number(e.target.value))}
            className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            {[2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <SettingsForm
          schema={highCardModule.configSchema}
          value={sandbox.config}
          onChange={(nextConfig) => sandbox.setConfig(nextConfig)}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-bold text-slate-900 dark:text-slate-100">
          {t('visuals.title')}
        </h2>
        <VisualControls />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
          {t('sandbox.eventLog')}
        </h2>
        {sandbox.eventLog.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('sandbox.noEvents')}</p>
        ) : (
          <ul className="flex max-h-44 flex-col gap-1 overflow-y-auto text-xs font-mono text-slate-700 dark:text-slate-300">
            {sandbox.eventLog.slice(-12).map((evt, idx) => (
              <li key={`${evt.seq ?? idx}-${evt.type}`} className="rounded bg-slate-100 px-2 py-1 dark:bg-slate-800">
                #{evt.seq ?? idx + 1} {evt.type}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  return (
    <div className="safe-area-pad flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-3 py-2.5 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2">
          <div className="flex flex-col">
            <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
              {t('app.title')}
            </h1>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {t('games.highCard.title')}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => prefs.toggleTheme()}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
            >
              {prefs.theme === 'dark' ? t('app.theme.light') : t('app.theme.dark')}
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen((o) => !o)}
              className="min-h-[38px] rounded-lg bg-sky-600 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-500 lg:hidden"
            >
              {mobileDrawerOpen ? t('app.mobile.closeSettings') : t('app.mobile.openSettings')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 p-3 sm:p-5 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                {t('sandbox.roundLabel', { round: view.round })}
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {t('sandbox.roundSeedLabel', { seed: view.data.roundSeed })}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <label htmlFor="seed-input" className="sr-only">
                {t('sandbox.seedLabel')}
              </label>
              <input
                id="seed-input"
                type="text"
                value={seedDraft}
                onChange={(e) => setSeedDraft(e.target.value)}
                className="min-h-[34px] w-32 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => sandbox.setSeed(seedDraft)}
                className="min-h-[34px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                {t('sandbox.newMatch')}
              </button>
              <button
                type="button"
                onClick={() => sandbox.replayFromSeed()}
                className="min-h-[34px] rounded-lg border border-sky-500/40 bg-sky-50 px-2.5 py-1 font-semibold text-sky-800 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-200"
              >
                {t('sandbox.replayMatch')}
              </button>
            </div>
          </div>

          {sandbox.replayVerified ? (
            <div className="rounded-xl border border-emerald-400 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">
              {t('sandbox.replayVerified')}
            </div>
          ) : null}

          <Table
            seats={seats}
            scoreLabel={t('cards.score')}
            jokerLabel={t('cards.joker')}
            getOpponentCardAriaLabel={(seat, idx) => `${seat.name} ${t('cards.hidden')} ${idx + 1}`}
            centerContent={
              <div className="flex items-center justify-center gap-6">
                <Pile
                  label={t('sandbox.drawPile')}
                  count={view.data.drawPileCount}
                  faceDown
                  emptyLabel={t('sandbox.emptyPile')}
                  jokerLabel={t('cards.joker')}
                />
                <Pile
                  label={t('sandbox.discardPile')}
                  count={view.data.discardPile.length}
                  topCard={topDiscard}
                  emptyLabel={t('sandbox.emptyPile')}
                  jokerLabel={t('cards.joker')}
                  getCardAriaLabel={getCardLabel}
                />
              </div>
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {t('sandbox.hintLabel')}:
              </span>
              <span>
                {hint ? t(hint.reasonKey, hint.reasonParams) : t('sandbox.hintLevel.off')}
              </span>
            </div>

            <div className="flex items-center gap-1">
              {(['off', 'basic', 'full'] as HintLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => prefs.setHintLevel(level)}
                  className={`min-h-[32px] rounded-lg px-2 py-1 text-xs font-semibold ${
                    prefs.hintLevel === level
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {t(`sandbox.hintLevel.${level}`)}
                </button>
              ))}
            </div>
          </div>

          {sandbox.state.phase === 'round_over' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100">
              <span>
                {view.data.lastRoundWinners.length > 0
                  ? t('sandbox.roundWinner', {
                      winners: view.data.lastRoundWinners
                        .map((id) =>
                          formatPlayerName(id, view.data.players.indexOf(id)),
                        )
                        .join(', '),
                    })
                  : t('sandbox.roundTie')}
              </span>
              <button
                type="button"
                onClick={() => sandbox.nextRound()}
                className="min-h-[40px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                {t('sandbox.nextRound')}
              </button>
            </div>
          ) : null}

          {sandbox.state.phase === 'match_over' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-100">
              <span>
                {t('sandbox.matchOver', {
                  winners: view.data.lastRoundWinners
                    .map((id) =>
                      formatPlayerName(id, view.data.players.indexOf(id)),
                    )
                    .join(', '),
                })}
              </span>
              <button
                type="button"
                onClick={() => sandbox.newMatch()}
                className="min-h-[40px] rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500"
              >
                {t('sandbox.newMatch')}
              </button>
            </div>
          ) : null}

          <section
            data-testid="human-hand"
            className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <Hand
              cards={view.data.hand}
              layout={prefs.handLayout}
              highlightedIds={highlightedIds}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(card) => getCardLabel(card)}
              onCardClick={
                sandbox.state.phase === 'playing'
                  ? (card) => {
                      if (!isHiddenCard(card)) {
                        sandbox.playHumanCard(card.id);
                      }
                    }
                  : undefined
              }
            />
          </section>
        </div>

        <aside className="hidden lg:col-span-4 lg:block">{sidePanelsContent}</aside>
      </main>

      {mobileDrawerOpen ? (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-slate-100 p-4 dark:bg-slate-950 lg:hidden">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">{t('app.mobile.openSettings')}</h2>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="min-h-[38px] rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-white dark:bg-slate-200 dark:text-slate-900"
            >
              {t('app.mobile.closeSettings')}
            </button>
          </div>
          {sidePanelsContent}
        </div>
      ) : null}
    </div>
  );
}
