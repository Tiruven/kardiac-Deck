import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Room } from 'colyseus.js';
import type {
  RoomSnapshot,
  SeatSwapRequest,
  ServerGameStateMessage,
} from '@card-game/shared';
import { useAuthStore } from '../store/auth.js';
import { OnlineGameView } from '../games/OnlineGameView.js';

export interface RoomWaitingPageProps {
  readonly room: Room;
  readonly initialSnapshot: RoomSnapshot | null;
  readonly onRoomReconnected: (nextRoom: Room) => void;
  readonly onLeave: (kicked?: boolean) => void;
}

export function RoomWaitingPage({
  room,
  initialSnapshot,
  onRoomReconnected,
  onLeave,
}: RoomWaitingPageProps) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(initialSnapshot);
  const [initialGameState, setInitialGameState] = useState<ServerGameStateMessage | null>(null);
  const [incomingSwap, setIncomingSwap] = useState<SeatSwapRequest | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  useEffect(() => {
    room.onMessage('room_snapshot', (snap: RoomSnapshot) => {
      setSnapshot(snap);
    });
    room.onMessage('game_state', (msg: ServerGameStateMessage) => {
      setInitialGameState(msg);
    });
    room.onMessage('swap_request', (req: SeatSwapRequest) => {
      setIncomingSwap(req);
    });
    room.onMessage('room_error', (err: { code?: string }) => {
      setRoomError(err.code ?? 'ROOM_ERROR');
    });
    room.onLeave((code) => {
      if (code === 4001) {
        onLeaveRef.current(true);
      }
    });
    room.send('request_snapshot');
  }, [room]);

  if (!snapshot) {
    return (
      <div className="p-6 text-center text-sm text-slate-600 dark:text-slate-300">{t('solo.loading')}</div>
    );
  }

  if (snapshot.status === 'started' || snapshot.status === 'ended') {
    return (
      <OnlineGameView
        room={room}
        snapshot={snapshot}
        initialGameState={initialGameState}
        onRoomReconnected={onRoomReconnected}
        onLeave={() => onLeave(false)}
      />
    );
  }

  const isHost = user?.id === snapshot.hostId;
  const selfSeat = snapshot.seats.find((s) => s.userId === user?.id) ?? null;
  const isSpectator = snapshot.spectators.some((sp) => sp.userId === user?.id);

  const copyInvite = async () => {
    const url = `${window.location.origin}/?join=${snapshot.code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard may be unavailable in headless contexts
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 p-3 sm:p-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('lobby.room.codeLabel')}:
            </span>
            <code
              data-testid="room-code-badge"
              className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-extrabold tracking-widest text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {snapshot.code}
            </code>
          </div>
          <span className="text-xs text-slate-600 dark:text-slate-300">
            {snapshot.lobbySettings.gameId} | {snapshot.lobbySettings.timerMode} |{' '}
            {snapshot.lobbySettings.ranked ? t('solo.rankedLocked') : snapshot.lobbySettings.hintsAllowed}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void copyInvite()}
            className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
          >
            {copied ? t('lobby.room.inviteCopied') : t('lobby.room.copyInvite')}
          </button>
          <button
            type="button"
            onClick={() => {
              void room.leave();
              onLeave(false);
            }}
            className="min-h-[38px] rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
          >
            {t('lobby.room.leaveRoom')}
          </button>
        </div>
      </section>

      {roomError ? (
        <div role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
          {roomError}
        </div>
      ) : null}

      {incomingSwap ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <span>
            {t('lobby.room.swapPrompt', { seat: incomingSwap.fromSeatIndex + 1 })}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                room.send('respond_seat_swap', { requestId: incomingSwap.requestId, accept: true });
                setIncomingSwap(null);
              }}
              className="rounded-lg bg-emerald-700 px-3 py-1 text-white"
            >
              {t('lobby.room.accept')}
            </button>
            <button
              type="button"
              onClick={() => {
                room.send('respond_seat_swap', { requestId: incomingSwap.requestId, accept: false });
                setIncomingSwap(null);
              }}
              className="rounded-lg bg-slate-200 px-3 py-1 text-slate-800"
            >
              {t('lobby.room.decline')}
            </button>
          </div>
        </div>
      ) : null}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {snapshot.seats.map((seat) => {
          const isSeatHost = seat.userId !== null && seat.userId === snapshot.hostId;
          const isSelf = seat.userId !== null && seat.userId === user?.id;

          return (
            <div
              key={seat.seatIndex}
              data-testid={`seat-${seat.seatIndex}`}
              className={`flex flex-col justify-between gap-2 rounded-2xl border p-3 ${seat.ready
                ? 'border-emerald-400 bg-emerald-50/40 dark:border-emerald-700 dark:bg-emerald-950/30'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">#{seat.seatIndex + 1}</span>
                  <span className="text-sm font-bold">
                    {seat.name ?? t('lobby.room.emptySeat')}
                  </span>
                  {isSeatHost ? (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      {t('lobby.room.hostBadge')}
                    </span>
                  ) : null}
                  {seat.isBot ? (
                    <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      {t('lobby.room.botBadge')}
                    </span>
                  ) : null}
                  {seat.team ? (
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      {t('lobby.room.teamBadge', { team: seat.team })}
                    </span>
                  ) : null}
                </div>

                {seat.userId ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${seat.ready
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                  >
                    {seat.ready ? t('lobby.room.ready') : t('lobby.room.notReady')}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {isHost && seat.userId === null ? (
                  <button
                    type="button"
                    onClick={() =>
                      room.send('host_fill_bot', { seatIndex: seat.seatIndex, difficulty: 'medium' })
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
                  >
                    {t('lobby.room.addBot')}
                  </button>
                ) : null}

                {isHost && seat.isBot ? (
                  <button
                    type="button"
                    onClick={() =>
                      room.send('host_fill_bot', { seatIndex: seat.seatIndex, remove: true })
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
                  >
                    {t('lobby.room.removeBot')}
                  </button>
                ) : null}

                {selfSeat && seat.userId && !seat.isBot && !isSelf ? (
                  <button
                    type="button"
                    onClick={() =>
                      room.send('request_seat_swap', { targetSeatIndex: seat.seatIndex })
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
                  >
                    {t('lobby.room.requestSwap')}
                  </button>
                ) : null}

                {isHost && seat.userId && !seat.isBot && !isSelf ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        room.send('host_transfer', { targetUserId: seat.userId })
                      }
                      className="rounded-lg border border-sky-400 px-2 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300"
                    >
                      {t('lobby.room.makeHost')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        room.send('host_kick', { targetUserId: seat.userId })
                      }
                      className="rounded-lg border border-rose-400 px-2 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300"
                    >
                      {t('lobby.room.kick')}
                    </button>
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {selfSeat && snapshot.status === 'waiting' ? (
            <button
              type="button"
              onClick={() => room.send('toggle_ready')}
              className={`min-h-[42px] rounded-xl px-5 py-2 text-sm font-bold text-white ${selfSeat.ready
                ? 'bg-slate-600 hover:bg-slate-500'
                : 'bg-emerald-700 hover:bg-emerald-500'
                }`}
            >
              {selfSeat.ready ? t('lobby.room.cancelReady') : t('lobby.room.toggleReady')}
            </button>
          ) : null}

          {isSpectator && snapshot.status === 'waiting' ? (
            <button
              type="button"
              onClick={() => room.send('spectator_claim_seat')}
              className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
            >
              {t('lobby.room.claimSeat')}
            </button>
          ) : null}
        </div>

        {isHost && snapshot.status === 'waiting' ? (
          <button
            type="button"
            onClick={() => room.send('host_start')}
            className="min-h-[42px] rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            {t('lobby.room.startMatch')}
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 font-bold">
            {t('lobby.room.spectatorsTitle', { count: snapshot.spectators.length })}
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {snapshot.spectators.map((sp) => (
              <li key={sp.userId} className="rounded-lg bg-slate-100 px-2 py-1 dark:bg-slate-800">
                {sp.name}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="font-bold">{t('lobby.room.chatTitle')}</h3>
          <ul className="flex max-h-28 flex-col gap-1 overflow-y-auto">
            {snapshot.chat.map((msg) => (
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
      </div>
    </div>
  );
}
