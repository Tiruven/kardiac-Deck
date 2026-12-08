import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import type { Room } from 'colyseus.js';
import { gameRegistry } from '@card-game/engine';
import {
  DEFAULT_LOBBY_SETTINGS,
  enforceRankedLobbySettings,
  lobbySettingsSchema,
  type LobbySettings,
  type PublicRoomSummary,
  type RoomSnapshot,
} from '@card-game/shared';
import { api, createColyseusClient } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';
import { SettingsForm } from '../components/SettingsForm.js';
import { AuthPage } from './AuthPage.js';
import { RoomWaitingPage } from './RoomWaitingPage.js';

export function LobbyPage() {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);

  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [lobbySettings, setLobbySettings] = useState<LobbySettings>(DEFAULT_LOBBY_SETTINGS);
  const [gameConfig, setGameConfig] = useState<Record<string, unknown>>(() => {
    const mod = gameRegistry.get(DEFAULT_LOBBY_SETTINGS.gameId);
    return (mod?.defaultConfig as Record<string, unknown>) ?? {};
  });
  const [error, setError] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<{
    room: Room;
    initialSnapshot: RoomSnapshot | null;
  } | null>(null);
  const [autoJoinConsumed, setAutoJoinConsumed] = useState(false);

  const refreshRooms = useCallback(async () => {
    try {
      const res = await api.listRooms();
      setRooms(res.rooms);
    } catch {
      // Server may be offline in pure solo mode
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    void refreshRooms();

    const client = createColyseusClient();
    let lobbyRoom: Room | null = null;
    let cancelled = false;

    void client
      .joinOrCreate('lobby')
      .then((room) => {
        if (cancelled) {
          void room.leave();
          return;
        }
        lobbyRoom = room;
        room.onMessage('rooms_list', (payload: { rooms: PublicRoomSummary[] }) => {
          setRooms(payload.rooms);
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (lobbyRoom) {
        void lobbyRoom.leave();
      }
    };
  }, [token, refreshRooms]);

  const attachRoom = useCallback((room: Room) => {
    let firstSnap: RoomSnapshot | null = null;
    room.onMessage('room_snapshot', (snap: RoomSnapshot) => {
      firstSnap = snap;
      setActiveRoom((prev) =>
        prev && prev.room === room ? { room, initialSnapshot: snap } : prev,
      );
    });
    setActiveRoom({ room, initialSnapshot: firstSnap });
  }, []);

  const joinRoomById = useCallback(
    async (roomId: string, spectate = false) => {
      if (!token) return;
      setError(null);
      try {
        const client = createColyseusClient();
        const room = await client.joinById(roomId, { token, spectate });
        attachRoom(room);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to join room');
      }
    },
    [token, attachRoom],
  );

  const joinByCode = useCallback(
    async (codeToJoin: string) => {
      if (!token) return;
      setError(null);
      try {
        const { room } = await api.findRoomByCode(codeToJoin);
        await joinRoomById(room.roomId, false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Room not found');
      }
    },
    [token, joinRoomById],
  );

  useEffect(() => {
    if (!token || autoJoinConsumed || activeRoom) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code && code.trim().length === 6) {
      setAutoJoinConsumed(true);
      void joinByCode(code);
    }
  }, [token, autoJoinConsumed, activeRoom, joinByCode]);

  if (!token || !user) {
    return (
      <div className="flex flex-col gap-2">
        <p className="pt-4 text-center text-sm text-slate-600 dark:text-slate-300">
          {t('lobby.signInPrompt')}
        </p>
        <AuthPage />
      </div>
    );
  }

  if (activeRoom) {
    return (
      <RoomWaitingPage
        room={activeRoom.room}
        initialSnapshot={activeRoom.initialSnapshot}
        onRoomReconnected={(nextRoom) =>
          setActiveRoom({ room: nextRoom, initialSnapshot: activeRoom.initialSnapshot })
        }
        onLeave={(kicked) => {
          setActiveRoom(null);
          if (kicked) {
            setError(t('lobby.room.kickedNotice'));
          }
          void refreshRooms();
        }}
      />
    );
  }

  const handleCreateRoom = async () => {
    setError(null);
    try {
      const client = createColyseusClient();
      const enforced = enforceRankedLobbySettings(lobbySettings);
      const room = await client.create('game_room', {
        token,
        lobbySettings: enforced,
        gameConfig,
      });
      attachRoom(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    }
  };

  const handleQuickPlay = async () => {
    setError(null);
    try {
      const { room } = await api.quickPlay(lobbySettings.gameId);
      await joinRoomById(room.roomId, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No open public room found');
    }
  };

  const selectedGameModule = gameRegistry.get(lobbySettings.gameId);

  return (
    <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-5 p-3 sm:p-5 lg:grid-cols-12">
      <div className="flex flex-col gap-4 lg:col-span-7">
        {error ? (
          <div role="alert" className="rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
            {error}
          </div>
        ) : null}

        <section className="flex flex-wrap items-end justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <form
            className="flex flex-1 flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (joinCode.trim().length === 6) {
                void joinByCode(joinCode);
              }
            }}
          >
            <div className="flex flex-col gap-1">
              <label htmlFor="join-code-input" className="text-xs font-bold">
                {t('lobby.joinByCodeTitle')}
              </label>
              <input
                id="join-code-input"
                type="text"
                maxLength={6}
                placeholder={t('lobby.codePlaceholder')}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="min-h-[42px] w-36 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm uppercase tracking-widest dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-500"
            >
              {t('lobby.joinButton')}
            </button>
          </form>

          <button
            type="button"
            onClick={() => void handleQuickPlay()}
            className="min-h-[42px] rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            {t('lobby.quickPlayButton')}
          </button>
        </section>

        <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">{t('lobby.browserTitle')}</h2>
            <button
              type="button"
              onClick={() => void refreshRooms()}
              className="min-h-[34px] rounded-lg border border-slate-300 px-3 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {t('lobby.refreshButton')}
            </button>
          </div>

          {rooms.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-600 dark:text-slate-300">{t('lobby.noRooms')}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {rooms.map((r) => (
                <div
                  key={r.roomId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-col gap-0.5 text-xs">
                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-sm">{r.gameId}</span>
                      <code className="rounded bg-slate-200 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                        {r.code}
                      </code>
                      {r.ranked ? (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          {t('solo.rankedLocked')}
                        </span>
                      ) : null}
                    </div>
                    <span className="text-slate-600 dark:text-slate-300">
                      {r.hostName} |{' '}
                      {t('lobby.seatsCount', { seated: r.seatedCount, max: r.maxPlayers })} |{' '}
                      {t('lobby.spectatorsCount', { count: r.spectatorCount })}
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void joinRoomById(r.roomId, false)}
                      className="min-h-[36px] rounded-xl bg-sky-700 px-3 py-1 text-xs font-bold text-white hover:bg-sky-500"
                    >
                      {t('lobby.joinButton')}
                    </button>
                    {r.allowSpectators ? (
                      <button
                        type="button"
                        onClick={() => void joinRoomById(r.roomId, true)}
                        className="min-h-[36px] rounded-xl border border-slate-300 px-3 py-1 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700"
                      >
                        {t('lobby.spectateButton')}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="lg:col-span-5">
        <section className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-extrabold">{t('lobby.createRoomTitle')}</h2>

          <SettingsForm
            schema={lobbySettingsSchema}
            value={lobbySettings}
            onChange={(next) => {
              const enforced = enforceRankedLobbySettings(next);
              if (enforced.gameId !== lobbySettings.gameId) {
                const mod = gameRegistry.get(enforced.gameId);
                setGameConfig((mod?.defaultConfig as Record<string, unknown>) ?? {});
              }
              setLobbySettings(enforced);
            }}
          />

          {selectedGameModule && !lobbySettings.ranked ? (
            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                {t('settingsForm.title')}
              </h3>
              <SettingsForm
                schema={
                  selectedGameModule.configSchema as z.ZodType<
                    Record<string, unknown>,
                    z.ZodTypeDef,
                    unknown
                  >
                }
                value={gameConfig}
                onChange={(next) => setGameConfig(next)}
              />
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCreateRoom()}
            className="min-h-[44px] rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
          >
            {t('lobby.createRoomButton')}
          </button>
        </section>
      </aside>
    </div>
  );
}
