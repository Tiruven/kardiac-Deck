import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Room } from 'colyseus.js';
import type {
  BlackjackViewData,
  CheatViewData,
  DutchViewData,
  FammePViewData,
  GoFishViewData,
  HighCardViewData,
  HoldemViewData,
  PrezidanViewData,
  RomiViewData,
  SatatViewData,
  SolitaireViewData,
} from '@card-game/engine';
import type { Hint } from '@card-game/hints';
import {
  SATAT_SIGNALS,
  isHiddenCard,
  type AchievementUnlockedMessage,
  type ConnectionStatus,
  type EmoteId,
  type QuickPhraseId,
  type RoomSnapshot,
  type SatatSignalId,
  type ServerEmoteMessage,
  type ServerGameStateMessage,
  type ServerHintResponseMessage,
  type ServerRoomErrorMessage,
  type ServerSignalMessage,
  type SpectatorChatMessage,
} from '@card-game/shared';
import { Card, Hand, Pile } from '@card-game/ui-cards';
import { createColyseusClient } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import { usePreferencesStore } from '../store/preferences.js';
import { playUiSound, triggerHaptic } from '../utils/feedback.js';
import { TimerRing } from '../components/TimerRing.js';
import { EmoteBar } from '../components/EmoteBar.js';
import { formatCardAriaLabel } from '../utils/cardLabel.js';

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

export interface OnlineGameViewProps {
  readonly room: Room;
  readonly snapshot: RoomSnapshot;
  readonly initialGameState: ServerGameStateMessage | null;
  readonly onRoomReconnected: (nextRoom: Room) => void;
  readonly onLeave: () => void;
}

export function OnlineGameView({
  room,
  snapshot,
  initialGameState,
  onRoomReconnected,
  onLeave,
}: OnlineGameViewProps) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const handLayout = usePreferencesStore((s) => s.handLayout);

  const [gameState, setGameState] = useState<ServerGameStateMessage | null>(initialGameState);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('connected');
  const [pendingSeq, setPendingSeq] = useState<number | null>(null);
  const [hintResult, setHintResult] = useState<Hint<unknown> | null>(null);
  const [emotes, setEmotes] = useState<ServerEmoteMessage[]>([]);
  const [mutedUserIds, setMutedUserIds] = useState<Set<string>>(() => new Set());
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set());
  const [chatText, setChatText] = useState('');
  const [specChatText, setSpecChatText] = useState('');
  const [specMessages, setSpecMessages] = useState<SpectatorChatMessage[]>([]);
  const [unlockedToast, setUnlockedToast] = useState<AchievementUnlockedMessage | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPokerRankings, setShowPokerRankings] = useState(false);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [satatSignals, setSatatSignals] = useState<ServerSignalMessage[]>([]);
  const seqRef = useRef(1);
  const intentionalLeaveRef = useRef(false);
  const onReconnectRef = useRef(onRoomReconnected);
  onReconnectRef.current = onRoomReconnected;

  useEffect(() => {
    setConnStatus('connected');

    room.onMessage('game_state', (msg: ServerGameStateMessage) => {
      setGameState(msg);
      setPendingSeq(null);
      setErrorMsg(null);
      setSelectedCardIds([]);
    });

    room.onMessage('hint_response', (res: ServerHintResponseMessage) => {
      setHintResult((res.hint as Hint<unknown> | null) ?? null);
    });

    room.onMessage('room_emote', (msg: ServerEmoteMessage) => {
      setEmotes((prev) =>
        prev.some((item) => item.id === msg.id) ? prev : [...prev, msg].slice(-12),
      );
    });

    room.onMessage('room_error', (err: ServerRoomErrorMessage) => {
      setPendingSeq(null);
      setErrorMsg(err.code);
    });

    room.onMessage('satat_signal', (msg: ServerSignalMessage) => {
      setSatatSignals((prev) => [...prev, msg].slice(-6));
      const { soundEnabled, volume, hapticsEnabled } = usePreferencesStore.getState();
      playUiSound('signal', soundEnabled, volume);
      triggerHaptic(30, hapticsEnabled);
    });

    room.onMessage('spectator_chat', (msg: SpectatorChatMessage) => {
      setSpecMessages((prev) => [...prev, msg].slice(-30));
    });

    room.onMessage('achievement_unlocked', (msg: AchievementUnlockedMessage) => {
      setUnlockedToast(msg);
      const { soundEnabled, volume, hapticsEnabled } = usePreferencesStore.getState();
      playUiSound('achievement', soundEnabled, volume);
      triggerHaptic([40, 30, 60], hapticsEnabled);
      setTimeout(() => setUnlockedToast(null), 5000);
    });

    room.onLeave(() => {
      if (intentionalLeaveRef.current || !token) {
        return;
      }
      setConnStatus('reconnecting');
      const client = createColyseusClient();
      void client
        .joinById(room.roomId, { token })
        .then((nextRoom) => {
          setConnStatus('connected');
          onReconnectRef.current(nextRoom);
        })
        .catch(() => {
          setConnStatus('disconnected');
        });
    });

    room.send('request_snapshot');
  }, [room, token]);

  const sendAction = (action: unknown) => {
    const seq = seqRef.current++;
    setPendingSeq(seq);
    setHintResult(null);
    room.send('game_action', { clientActionSeq: seq, action });
  };

  const toggleMute = (targetId: string) => {
    setMutedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(targetId)) next.delete(targetId);
      else next.add(targetId);
      return next;
    });
  };

  const reportPlayer = (targetId: string) => {
    room.send('report_player', { targetUserId: targetId, reason: 'inappropriate_behavior' });
    setReportedIds((prev) => new Set(prev).add(targetId));
  };

  const seatName = (userId: string) => {
    const seat = snapshot.seats.find((s) => s.userId === userId);
    return seat?.name ?? userId;
  };

  const isBotTakeover = Boolean(
    user && gameState?.botTakeoverUserIds.includes(user.id),
  );
  const hintsAllowed = !snapshot.lobbySettings.ranked && snapshot.lobbySettings.hintsAllowed !== 'off';

  const renderGameBody = () => {
    if (!gameState) {
      return <div className="p-6 text-center text-sm text-white/80">{t('solo.loading')}</div>;
    }

    if (gameState.gameId === 'blackjack') {
      const data = gameState.view.data as BlackjackViewData;
      const mySeat = user ? data.seats[user.id] : undefined;
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2">
            <span className="text-xs font-bold">{t('games.blackjack.dealerLabel')}</span>
            {data.dealerHand.length > 0 ? (
              <Hand
                cards={data.dealerHand}
                layout="row"
                compact
                jokerLabel={t('cards.joker')}
                getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              />
            ) : null}
          </div>

          {mySeat ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/25 p-3">
              <span className="text-xs font-bold">
                {t('sandbox.you')} | {t('games.blackjack.chipsLabel', { chips: mySeat.chips })}
              </span>
              <div className="flex flex-wrap justify-center gap-3">
                {mySeat.hands.map((hand, idx) => (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    <Hand
                      cards={hand.cards}
                      layout="row"
                      jokerLabel={t('cards.joker')}
                      getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                    />
                    {hand.outcome ? (
                      <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                        {t(`games.blackjack.outcomes.${hand.outcome}`)}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'go-fish') {
      const data = gameState.view.data as GoFishViewData;
      return (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-center gap-6">
            <Pile
              label={t('games.goFish.pondLabel')}
              count={data.pondCount}
              faceDown
              emptyLabel={t('sandbox.emptyPile')}
              jokerLabel={t('cards.joker')}
            />
            <div className="flex flex-col gap-1 text-xs">
              {data.players.map((pid) => (
                <div key={pid} className="flex items-center gap-2">
                  <span className="font-bold">{seatName(pid)}:</span>
                  <span>
                    {t('games.goFish.booksLabel', { count: data.books[pid]?.length ?? 0 })}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'high-card') {
      const data = gameState.view.data as HighCardViewData;
      return (
        <div className="flex flex-col items-center gap-3">
          <div className="flex flex-wrap justify-center gap-3 text-xs">
            {data.players.map((pid) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1.5">
                {seatName(pid)}: <strong>{data.scores[pid] ?? 0}</strong>
              </div>
            ))}
          </div>
          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={
                gameState.legalActions.length > 0 && pendingSeq === null
                  ? (card) => {
                      if (!isHiddenCard(card)) {
                        const act = gameState.legalActions.find(
                          (a) =>
                            typeof a === 'object' &&
                            a !== null &&
                            (a as { cardId?: string }).cardId === card.id,
                        );
                        if (act) sendAction(act);
                      }
                    }
                  : undefined
              }
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'texas-holdem') {
      const data = gameState.view.data as HoldemViewData;
      const mySeat = user ? data.seats[user.id] : undefined;
      return (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-black/30 px-3 py-1 font-bold">
                {t('games.texasHoldem.potLabel', { pot: data.pot })}
              </span>
              {data.myBestHand ? (
                <span className="rounded-full bg-sky-500/30 px-3 py-1 font-bold text-sky-100">
                  {t('games.texasHoldem.bestHandLabel', {
                    hand: t(`games.texasHoldem.rankings.${data.myBestHand.label}`),
                  })}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setShowPokerRankings((v) => !v)}
              className="min-h-[32px] rounded-lg border border-white/25 bg-black/25 px-2.5 py-1 text-xs font-semibold hover:bg-black/40"
            >
              {t('games.texasHoldem.handRankingsToggle')}
            </button>
          </div>

          {showPokerRankings ? (
            <div className="rounded-2xl border border-white/20 bg-black/35 p-3 text-xs">
              <h4 className="mb-1.5 font-bold">{t('games.texasHoldem.handRankingsTitle')}</h4>
              <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {HAND_RANKING_ORDER.map((key, idx) => (
                  <li key={key}>
                    {idx + 1}. {t(`games.texasHoldem.rankings.${key}`)}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {data.players
              .filter((pid) => pid !== user?.id)
              .map((pid) => {
                const s = data.seats[pid];
                if (!s) return null;
                return (
                  <div
                    key={pid}
                    className="flex flex-col items-center gap-1 rounded-2xl border border-white/15 bg-black/25 p-2 text-xs"
                  >
                    <span className="font-bold">
                      {seatName(pid)} (${s.chips})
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

          <div className="flex flex-col items-center gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              {t('games.texasHoldem.boardLabel')}
            </span>
            {data.communityCards.length > 0 ? (
              <Hand
                cards={data.communityCards}
                layout="row"
                jokerLabel={t('cards.joker')}
                getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-white/25 px-4 py-2 text-xs text-white/70">
                {t('sandbox.emptyPile')}
              </div>
            )}
          </div>

          {mySeat ? (
            <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-black/25 p-3">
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
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'cheat') {
      const data = gameState.view.data as CheatViewData;
      const canPlay =
        Boolean(user) && gameState.phase === 'play' && data.currentPlayer === user?.id;
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
            <span className="rounded-full bg-amber-400/25 px-3 py-1 text-amber-100">
              {t('games.cheat.requiredRank', { rank: data.requiredRank })}
            </span>
            <span>{t('games.cheat.pileCount', { count: data.pileCount })}</span>
          </div>

          <div className="flex flex-wrap justify-center gap-2 text-xs">
            {data.players
              .filter((pid) => pid !== user?.id)
              .map((pid) => (
                <div key={pid} className="rounded-xl bg-black/25 px-3 py-1.5 font-semibold">
                  {seatName(pid)}: {data.handCounts[pid] ?? 0}
                </div>
              ))}
          </div>

          <Pile
            label={t('games.cheat.pileCount', { count: data.pileCount })}
            count={data.pileCount}
            faceDown
            emptyLabel={t('sandbox.emptyPile')}
            jokerLabel={t('cards.joker')}
          />

          {data.lastClaim ? (
            <div className="rounded-xl bg-black/30 px-3 py-1.5 text-xs font-semibold">
              {t('games.cheat.lastClaim', {
                player: seatName(data.lastClaim.claimer),
                count: data.lastClaim.count,
                rank: data.lastClaim.claimedRank,
              })}
            </div>
          ) : null}

          {canPlay ? (
            <button
              type="button"
              disabled={pendingSeq !== null || selectedCardIds.length < 1 || selectedCardIds.length > 4}
              onClick={() =>
                user &&
                sendAction({ type: 'play_claim', player: user.id, cardIds: selectedCardIds })
              }
              className="min-h-[40px] rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-bold text-white hover:bg-sky-400 disabled:opacity-50"
            >
              {t('games.cheat.playSelected', { count: selectedCardIds.length })}
            </button>
          ) : null}

          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              selectedIds={new Set(selectedCardIds)}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={(card) => {
                if (isHiddenCard(card) || !canPlay) return;
                setSelectedCardIds((prev) =>
                  prev.includes(card.id)
                    ? prev.filter((id) => id !== card.id)
                    : prev.length < 4
                      ? [...prev, card.id]
                      : prev,
                );
              }}
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'dutch') {
      const data = gameState.view.data as DutchViewData;
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap justify-center gap-4">
            <Pile
              label={t('sandbox.drawPile')}
              count={data.drawPileCount}
              faceDown
              emptyLabel={t('sandbox.emptyPile')}
              jokerLabel={t('cards.joker')}
              onClick={
                user &&
                pendingSeq === null &&
                gameState.legalActions.some(
                  (a) => typeof a === 'object' && a !== null && (a as { type?: string }).type === 'draw_stock',
                )
                  ? () => sendAction({ type: 'draw_stock', player: user.id })
                  : undefined
              }
            />
            <Pile
              label={t('sandbox.discardPile')}
              count={data.discardPileCount}
              topCard={data.topDiscard}
              emptyLabel={t('sandbox.emptyPile')}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onClick={
                user &&
                pendingSeq === null &&
                gameState.legalActions.some(
                  (a) => typeof a === 'object' && a !== null && (a as { type?: string }).type === 'draw_discard',
                )
                  ? () => sendAction({ type: 'draw_discard', player: user.id })
                  : undefined
              }
            />
          </div>

          {data.drawnCard ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/30 p-3">
              <Card
                card={data.drawnCard}
                jokerLabel={t('cards.joker')}
                ariaLabel={formatCardAriaLabel(data.drawnCard, t)}
              />
              <span className="text-xs">{t('games.dutch.swapPrompt')}</span>
            </div>
          ) : null}

          <div data-testid="dutch-grid" className="flex flex-col items-center gap-2">
            <span className="text-xs font-bold">{t('sandbox.you')}</span>
            <Hand
              cards={data.hand}
              layout="grid"
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={
                user && pendingSeq === null
                  ? (_card, idx) => {
                      if (gameState.phase === 'drawn_stock' || gameState.phase === 'drawn_discard') {
                        sendAction({ type: 'swap_own', player: user.id, cardIndex: idx });
                      } else if (gameState.phase === 'power_decision' && data.pendingPower === 'queen') {
                        sendAction({ type: 'use_queen_peek', player: user.id, cardIndex: idx });
                      } else if (gameState.phase === 'snap_window') {
                        sendAction({ type: 'snap', player: user.id, cardIndex: idx });
                      }
                    }
                  : undefined
              }
            />
          </div>
        </div>
      );
    }

    if (gameState.gameId === 'prezidan') {
      const data = gameState.view.data as PrezidanViewData;
      const canPlaySet =
        Boolean(user) &&
        gameState.legalActions.some(
          (a) =>
            typeof a === 'object' &&
            a !== null &&
            (a as { type?: string; cardIds?: string[] }).type === 'play_set' &&
            Array.isArray((a as { cardIds?: string[] }).cardIds) &&
            (a as { cardIds: string[] }).cardIds.length === selectedCardIds.length &&
            selectedCardIds.every((id) => (a as { cardIds: string[] }).cardIds.includes(id)),
        );
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            {data.revolutionActive ? (
              <span className="rounded-full bg-rose-600 px-2.5 py-0.5 font-bold text-white">
                {t('games.prezidan.revolutionBadge')}
              </span>
            ) : null}
            {data.players.map((pid) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1.5">
                <strong>{seatName(pid)}</strong>: {data.handCounts[pid] ?? 0} (
                {t(`games.prezidan.titles.${data.titles[pid]}`)})
              </div>
            ))}
          </div>

          <Pile
            label={t('games.prezidan.pileLabel')}
            count={data.pile.length}
            topCard={data.pile.length > 0 ? data.pile[data.pile.length - 1] : null}
            emptyLabel={t('sandbox.emptyPile')}
            jokerLabel={t('cards.joker')}
            getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
          />

          {gameState.legalActions.some(
            (a) => typeof a === 'object' && a !== null && (a as { type?: string }).type === 'play_set',
          ) ? (
            <button
              type="button"
              disabled={!canPlaySet || pendingSeq !== null}
              onClick={() =>
                user && sendAction({ type: 'play_set', player: user.id, cardIds: selectedCardIds })
              }
              className="min-h-[40px] rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-bold text-white hover:bg-sky-400 disabled:opacity-50"
            >
              {t('games.prezidan.playSelected', { count: selectedCardIds.length })}
            </button>
          ) : null}

          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              selectedIds={new Set(selectedCardIds)}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={(card) => {
                if (isHiddenCard(card)) return;
                setSelectedCardIds((prev) =>
                  prev.includes(card.id)
                    ? prev.filter((id) => id !== card.id)
                    : [...prev, card.id],
                );
              }}
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'satat') {
      const data = gameState.view.data as SatatViewData;
      const myIdx = user ? data.players.indexOf(user.id) : 0;
      const partnerId = data.players[(myIdx + 2) % 4]!;
      const leftId = data.players[(myIdx + 1) % 4]!;
      const rightId = data.players[(myIdx + 3) % 4]!;
      const latestSignal = satatSignals[satatSignals.length - 1] ?? null;

      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
            <span className="rounded-full bg-black/30 px-3 py-1">
              {t('games.satat.scoresLabel', { a: data.teamScores.A, b: data.teamScores.B })}
            </span>
            <span>
              {t('games.satat.tricksLabel', { a: data.teamTricks.A, b: data.teamTricks.B })}
            </span>
            {data.trumpSuit ? (
              <span className="rounded-full bg-amber-400/25 px-3 py-1 text-amber-100">
                {t('games.satat.trumpLabel', { suit: t(`cards.suits.${data.trumpSuit}`) })}
              </span>
            ) : null}
          </div>

          <div className="rounded-xl bg-black/25 px-3 py-1 text-xs font-semibold">
            {t('games.satat.partnerLabel')}: {seatName(partnerId)} ({data.handCounts[partnerId] ?? 0})
          </div>

          <div className="flex w-full items-center justify-between gap-2 text-xs">
            <div className="rounded-xl bg-black/25 px-3 py-1">
              {seatName(leftId)} ({data.handCounts[leftId] ?? 0})
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {data.currentTrick.map((entry) => (
                <div key={entry.card.id} className="flex flex-col items-center gap-1">
                  <Card
                    card={entry.card}
                    compact
                    jokerLabel={t('cards.joker')}
                    ariaLabel={formatCardAriaLabel(entry.card, t)}
                  />
                  <span className="text-[10px]">{seatName(entry.player)}</span>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-black/25 px-3 py-1">
              {seatName(rightId)} ({data.handCounts[rightId] ?? 0})
            </div>
          </div>

          {latestSignal ? (
            <div className="animate-bounce rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950">
              {latestSignal.name}: {t(`games.satat.signals.${latestSignal.signal}`)}
            </div>
          ) : null}

          {gameState.phase === 'play' ? (
            <div className="flex flex-wrap justify-center gap-1.5 text-xs">
              {SATAT_SIGNALS.map((sig) => (
                <button
                  key={sig}
                  type="button"
                  onClick={() => room.send('satat_signal', { signal: sig as SatatSignalId })}
                  className="rounded-lg border border-amber-300/60 bg-amber-500/20 px-2.5 py-1 font-bold text-amber-100 hover:bg-amber-500/35"
                >
                  {t(`games.satat.signals.${sig}`)}
                </button>
              ))}
            </div>
          ) : null}

          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              selectedIds={new Set(selectedCardIds)}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={(card) => {
                if (isHiddenCard(card) || !user || pendingSeq !== null) return;
                if (gameState.phase === 'kapot_exchange') {
                  setSelectedCardIds((prev) =>
                    prev.includes(card.id)
                      ? prev.filter((id) => id !== card.id)
                      : [...prev, card.id],
                  );
                  return;
                }
                const playAct = gameState.legalActions.find(
                  (a) =>
                    typeof a === 'object' &&
                    a !== null &&
                    (a as { type?: string; cardId?: string }).type === 'play_card' &&
                    (a as { cardId?: string }).cardId === card.id,
                );
                if (playAct) sendAction(playAct);
              }}
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'romi') {
      const data = gameState.view.data as RomiViewData;
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            {data.players.map((pid) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1">
                {seatName(pid)}: {data.handCounts[pid] ?? 0} ({data.scores[pid] ?? 0})
              </div>
            ))}
          </div>
          <div className="flex gap-4">
            <Pile
              label={t('sandbox.drawPile')}
              count={data.stockCount}
              faceDown
              emptyLabel={t('sandbox.emptyPile')}
            />
            <Pile
              label={t('sandbox.discardPile')}
              count={data.discardCount}
              topCard={data.topDiscard}
              emptyLabel={t('sandbox.emptyPile')}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          </div>
          {data.melds.length > 0 ? (
            <div className="flex flex-wrap justify-center gap-2">
              {data.melds.map((m) => (
                <div key={m.id} className="rounded-xl bg-black/25 p-1.5">
                  <Hand
                    cards={m.cards}
                    layout="row"
                    compact
                    jokerLabel={t('cards.joker')}
                    getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
                  />
                </div>
              ))}
            </div>
          ) : null}
          {gameState.phase === 'play' && user && data.currentPlayer === user.id ? (
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                disabled={selectedCardIds.length < 3 || pendingSeq !== null}
                onClick={() =>
                  sendAction({ type: 'meld', player: user.id, kind: 'set', cardIds: selectedCardIds })
                }
                className="min-h-[36px] rounded-xl bg-emerald-700 px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
              >
                {t('games.romi.meldSet')}
              </button>
              <button
                type="button"
                disabled={selectedCardIds.length < 3 || pendingSeq !== null}
                onClick={() =>
                  sendAction({ type: 'meld', player: user.id, kind: 'run', cardIds: selectedCardIds })
                }
                className="min-h-[36px] rounded-xl bg-emerald-700 px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
              >
                {t('games.romi.meldRun')}
              </button>
              <button
                type="button"
                disabled={selectedCardIds.length !== 1 || pendingSeq !== null}
                onClick={() =>
                  sendAction({ type: 'discard', player: user.id, cardId: selectedCardIds[0]! })
                }
                className="min-h-[36px] rounded-xl bg-rose-600 px-3 py-1 text-xs font-bold text-white disabled:opacity-50"
              >
                {t('games.romi.discard')}
              </button>
            </div>
          ) : null}
          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              selectedIds={new Set(selectedCardIds)}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
              onCardClick={(card) => {
                if (isHiddenCard(card)) return;
                setSelectedCardIds((prev) =>
                  prev.includes(card.id)
                    ? prev.filter((id) => id !== card.id)
                    : [...prev, card.id],
                );
              }}
            />
          ) : null}
        </div>
      );
    }

    if (gameState.gameId === 'famme-p') {
      const data = gameState.view.data as FammePViewData;
      return (
        <div className="flex flex-col items-center gap-4">
          <div className="flex flex-wrap justify-center gap-2 text-xs">
            {data.players.map((pid) => (
              <div key={pid} className="rounded-xl bg-black/25 px-3 py-1">
                {seatName(pid)}: {data.handCounts[pid] ?? 0} ({t('games.fammeP.lossesLabel', { count: data.losses[pid] ?? 0 })})
              </div>
            ))}
          </div>
          {gameState.phase === 'draw_neighbor' &&
          user &&
          data.currentPlayer === user.id &&
          data.neighborPlayer ? (
            <div className="flex flex-wrap justify-center gap-1">
              {Array.from({ length: data.neighborCardCount }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={pendingSeq !== null}
                  onClick={() =>
                    sendAction({ type: 'draw_from_neighbor', player: user.id, cardIndex: idx })
                  }
                >
                  <Card
                    card={{ id: `n-${idx}`, hidden: true }}
                    compact
                    jokerLabel={t('cards.joker')}
                    ariaLabel={`${seatName(data.neighborPlayer!)} #${idx + 1}`}
                  />
                </button>
              ))}
            </div>
          ) : null}
          {data.hand.length > 0 ? (
            <Hand
              cards={data.hand}
              layout={handLayout}
              jokerLabel={t('cards.joker')}
              getCardAriaLabel={(c) => formatCardAriaLabel(c, t)}
            />
          ) : null}
        </div>
      );
    }

    const solData = gameState.view.data as SolitaireViewData;
    return (
      <div className="text-center text-xs">
        {t('games.solitaire.scoreLabel', { score: solData.score })} |{' '}
        {t('games.solitaire.movesLabel', { moves: solData.moves })}
      </div>
    );
  };

  const formatActionLabel = (action: unknown): string => {
    if (typeof action !== 'object' || action === null) return String(action);
    const act = action as Record<string, unknown>;
    if (act.type === 'place_bet') {
      return t('games.blackjack.actions.bet', { amount: act.amount });
    }
    if (act.type === 'ask') {
      return `${String(act.rank)} -> ${seatName(String(act.target))}`;
    }
    if (act.type === 'raise') {
      return `${t('games.texasHoldem.actions.raise')} -> $${String(act.amount)}`;
    }
    if (act.type === 'play_claim') {
      const count = Array.isArray(act.cardIds) ? act.cardIds.length : 1;
      return `play_claim (${count})`;
    }
    if (act.type === 'play_set') {
      const count = Array.isArray(act.cardIds) ? act.cardIds.length : 1;
      return `play_set (${count})`;
    }
    if (act.type === 'swap_own') {
      return `swap #${Number(act.cardIndex ?? 0) + 1}`;
    }
    if (act.type === 'snap') {
      return `snap #${Number(act.cardIndex ?? 0) + 1}`;
    }
    if (act.type === 'use_queen_peek') {
      return `peek #${Number(act.cardIndex ?? 0) + 1}`;
    }
    return String(act.type);
  };

  const displayedLegalActions = (gameState?.legalActions ?? []).filter((act) => {
    if (typeof act !== 'object' || act === null) return true;
    const tName = (act as { type?: string }).type;
    if (
      (tName === 'play_claim' ||
        tName === 'play_set' ||
        tName === 'discard' ||
        tName === 'meld' ||
        tName === 'draw_from_neighbor') &&
      (gameState?.legalActions.length ?? 0) > 10
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-3 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="connection-status"
            className={`rounded-full px-2.5 py-0.5 font-bold ${
              connStatus === 'connected'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200'
            }`}
          >
            {t(`multiplayer.connection.${connStatus}`)}
          </span>
          <span className="font-mono font-bold">{snapshot.code}</span>
          {gameState ? (
            <span>
              {t('sandbox.roundLabel', { round: gameState.round })} | {gameState.phase}
            </span>
          ) : null}
          {gameState?.unrankedDueToHint ? (
            <span className="rounded-full bg-amber-500/20 px-2 py-0.5 font-bold text-amber-700 dark:text-amber-300">
              {t('multiplayer.unrankedByHint')}
            </span>
          ) : null}
          {snapshot.spectators.length > 0 ? (
            <span className="rounded-full bg-slate-200 px-2 py-0.5 font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
              {t('multiplayer.spectatorsBadge', { count: snapshot.spectators.length })}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <TimerRing timer={gameState?.timer ?? null} />
          <button
            type="button"
            onClick={() => {
              intentionalLeaveRef.current = true;
              void room.leave();
              onLeave();
            }}
            className="min-h-[34px] rounded-lg border border-rose-300 bg-rose-50 px-3 py-1 font-semibold text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {t('lobby.room.leaveRoom')}
          </button>
        </div>
      </div>

      {isBotTakeover ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <span>{t('multiplayer.botTakeoverBanner')}</span>
          <button
            type="button"
            onClick={() => room.send('reclaim_seat')}
            className="min-h-[36px] rounded-xl bg-amber-500 px-3 py-1 font-bold text-slate-950 hover:bg-amber-400"
          >
            {t('multiplayer.reclaimSeat')}
          </button>
        </div>
      ) : null}

      {unlockedToast ? (
        <div
          role="status"
          className="animate-bounce rounded-2xl border border-amber-400 bg-amber-100 px-4 py-2 text-center text-xs font-extrabold text-amber-950"
        >
          {t('multiplayer.achievementUnlocked', { title: t(unlockedToast.titleKey) })}
        </div>
      ) : null}

      {errorMsg ? (
        <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-white shadow-inner">
        {renderGameBody()}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold">
            {gameState && gameState.legalActions.length > 0
              ? t('multiplayer.yourTurn')
              : t('multiplayer.waitingTurn')}
          </span>
          {displayedLegalActions.map((act, idx) => (
            <button
              key={idx}
              type="button"
              disabled={pendingSeq !== null}
              onClick={() => sendAction(act)}
              className="min-h-[40px] rounded-xl bg-sky-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              {formatActionLabel(act)}
            </button>
          ))}
        </div>

        {hintsAllowed && gameState && gameState.legalActions.length > 0 ? (
          <button
            type="button"
            onClick={() =>
              room.send('request_hint', { level: snapshot.lobbySettings.hintsAllowed })
            }
            className="min-h-[36px] rounded-xl border border-amber-400 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900"
          >
            {t('multiplayer.requestHint')}
          </button>
        ) : null}
      </div>

      {hintResult ? (
        <div className="rounded-2xl border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          {t(hintResult.reasonKey, hintResult.reasonParams)}
        </div>
      ) : null}

      <EmoteBar
        recentEmotes={emotes}
        mutedUserIds={mutedUserIds}
        onSendEmote={(emoteId: EmoteId) => room.send('quick_emote', { emoteId })}
        onSendPhrase={(phraseId: QuickPhraseId) => room.send('quick_emote', { phraseId })}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 font-bold">{t('solo.seatCountLabel')}</h3>
          <ul className="flex flex-col gap-1.5">
            {snapshot.seats
              .filter((s) => s.userId !== null)
              .map((s) => {
                const uid = s.userId!;
                const isSelf = uid === user?.id;
                const isMuted = mutedUserIds.has(uid);
                const isReported = reportedIds.has(uid);
                return (
                  <li key={s.seatIndex} className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {s.name}{' '}
                      {s.selectedTitleId ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                          {t(`titles.${s.selectedTitleId}`)}
                        </span>
                      ) : null}{' '}
                      {s.botControlled && !s.isBot ? `(${t('lobby.room.botBadge')})` : ''}
                    </span>
                    {!isSelf && !s.isBot ? (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => toggleMute(uid)}
                          className="rounded border border-slate-300 px-2 py-0.5 text-[11px] dark:border-slate-700"
                        >
                          {isMuted ? t('multiplayer.unmute') : t('multiplayer.mute')}
                        </button>
                        <button
                          type="button"
                          disabled={isReported}
                          onClick={() => reportPlayer(uid)}
                          className="rounded border border-rose-300 px-2 py-0.5 text-[11px] text-rose-700 disabled:opacity-50 dark:border-rose-800 dark:text-rose-300"
                        >
                          {isReported ? t('multiplayer.reported') : t('multiplayer.report')}
                        </button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>

        {snapshot.lobbySettings.allowFreeTextChat ? (
          <section className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold">{t('lobby.room.chatTitle')}</h3>
            <ul className="flex max-h-24 flex-col gap-1 overflow-y-auto">
              {snapshot.chat
                .filter((msg) => !mutedUserIds.has(msg.userId))
                .map((msg) => (
                  <li key={msg.id}>
                    <strong>{msg.name}:</strong> {msg.text}
                  </li>
                ))}
            </ul>
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                room.send('chat_message', { text: chatText });
                setChatText('');
              }}
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={t('lobby.room.chatPlaceholder')}
                className="min-h-[34px] flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="min-h-[34px] rounded-lg bg-sky-700 px-3 font-semibold text-white"
              >
                {t('lobby.room.sendChat')}
              </button>
            </form>
          </section>
        ) : null}

        {snapshot.spectators.some((sp) => sp.userId === user?.id) ? (
          <section className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-bold">{t('multiplayer.spectatorChat.title')}</h3>
            <ul className="flex max-h-24 flex-col gap-1 overflow-y-auto">
              {specMessages.map((msg) => (
                <li key={msg.id}>
                  <strong>{msg.name}:</strong> {msg.text}
                </li>
              ))}
            </ul>
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (!specChatText.trim()) return;
                room.send('spectator_chat', { text: specChatText });
                setSpecChatText('');
              }}
            >
              <input
                type="text"
                value={specChatText}
                onChange={(e) => setSpecChatText(e.target.value)}
                placeholder={t('multiplayer.spectatorChat.placeholder')}
                className="min-h-[34px] flex-1 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="min-h-[34px] rounded-lg bg-sky-700 px-3 font-semibold text-white"
              >
                {t('lobby.room.sendChat')}
              </button>
            </form>
          </section>
        ) : null}
      </div>
    </div>
  );
}
