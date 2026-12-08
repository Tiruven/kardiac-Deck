import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LOBBY_GAME_IDS,
  type FriendSummary,
  type LeaderboardEntry,
  type LeaderboardScope,
  type RoomInvite,
} from '@card-game/shared';
import { api } from '../services/api.js';
import { useAuthStore } from '../store/auth.js';

export interface SocialPageProps {
  readonly onJoinRoomCode?: (code: string) => void;
}

export function SocialPage({ onJoinRoomCode }: SocialPageProps) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);

  const [subTab, setSubTab] = useState<'friends' | 'leaderboards'>('friends');
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [invites, setInvites] = useState<RoomInvite[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ userId: string; name: string; friendCode: string }>
  >([]);

  const [scope, setScope] = useState<LeaderboardScope>('global');
  const [gameFilter, setGameFilter] = useState<string>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);

  const loadFriends = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.getFriends(token);
      setFriends(res.friends);
      setInvites(res.invites);
    } catch {
      // Server may be offline in solo mode
    }
  }, [token]);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard({ scope, gameId: gameFilter }, token);
      setEntries(res.entries);
    } catch {
      // Server may be offline in solo mode
    }
  }, [scope, gameFilter, token]);

  useEffect(() => {
    if (subTab === 'friends') {
      void loadFriends();
    } else {
      void loadLeaderboard();
    }
  }, [subTab, loadFriends, loadLeaderboard]);

  const handleSearch = async () => {
    if (!token) return;
    try {
      const res = await api.searchUsers(token, searchQuery);
      setSearchResults(res.users);
    } catch {
      // Ignore offline
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-3 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('friends')}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold ${
            subTab === 'friends'
              ? 'bg-sky-700 text-white'
              : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
          }`}
        >
          {t('social.friendsTab')}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('leaderboards')}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-bold ${
            subTab === 'leaderboards'
              ? 'bg-sky-700 text-white'
              : 'border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
          }`}
        >
          {t('social.leaderboardsTab')}
        </button>
      </div>

      {subTab === 'friends' ? (
        !user || !token ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-900">
            {t('social.signInPrompt')}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs font-bold text-sky-700 dark:text-sky-300">
                {t('social.friendCodeLabel', {
                  code: user.friendCode ?? user.id.slice(0, 6).toUpperCase(),
                })}
              </div>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSearch();
                }}
              >
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('social.searchPlaceholder')}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white"
                >
                  {t('social.searchButton')}
                </button>
              </form>

              {searchResults.length > 0 ? (
                <ul className="flex flex-col gap-2">
                  {searchResults.map((u) => (
                    <li
                      key={u.userId}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                    >
                      <span className="font-bold">
                        {u.name} ({u.friendCode})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.sendFriendRequest(token, u.userId);
                          await loadFriends();
                        }}
                        className="min-h-[36px] rounded-lg bg-emerald-700 px-3 py-1 font-bold text-white"
                      >
                        {t('social.addFriend')}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>

            {invites.length > 0 ? (
              <section className="flex flex-col gap-2 rounded-3xl border border-amber-300 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/30">
                <h3 className="text-sm font-extrabold">{t('social.invitesTitle')}</h3>
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between text-xs font-semibold"
                  >
                    <span>
                      {inv.fromName}: {inv.gameId} ({inv.roomCode})
                    </span>
                    <button
                      type="button"
                      onClick={() => onJoinRoomCode?.(inv.roomCode)}
                      className="min-h-[36px] rounded-lg bg-sky-700 px-3 py-1 font-bold text-white"
                    >
                      {t('social.joinInvite', { code: inv.roomCode })}
                    </button>
                  </div>
                ))}
              </section>
            ) : null}

            <section className="flex flex-col gap-2 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-extrabold">{t('social.friendsTab')}</h3>
              {friends.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300">{t('social.noFriends')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {friends.map((f) => (
                    <li
                      key={f.userId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">{f.name}</span>
                        {f.selectedTitleId ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                            {t(`titles.${f.selectedTitleId}`)}
                          </span>
                        ) : null}
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold dark:bg-slate-800">
                          {t(`social.presence.${f.presence}`)}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {f.direction === 'incoming' && f.status === 'pending' ? (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.respondFriendRequest(token, f.userId, true);
                                await loadFriends();
                              }}
                              className="min-h-[36px] rounded-lg bg-emerald-700 px-2.5 py-1 font-bold text-white"
                            >
                              {t('social.acceptFriend')}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.respondFriendRequest(token, f.userId, false);
                                await loadFriends();
                              }}
                              className="min-h-[36px] rounded-lg bg-slate-200 px-2.5 py-1 font-bold text-slate-800"
                            >
                              {t('social.declineFriend')}
                            </button>
                          </>
                        ) : null}
                        {f.activeRoomCode ? (
                          <button
                            type="button"
                            onClick={() => onJoinRoomCode?.(f.activeRoomCode!)}
                            className="min-h-[36px] rounded-lg bg-sky-700 px-2.5 py-1 font-bold text-white"
                          >
                            {t('social.spectateFriend')}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={async () => {
                            await api.blockUser(token, f.userId, f.status === 'blocked');
                            await loadFriends();
                          }}
                          className="min-h-[36px] rounded-lg border border-rose-300 px-2.5 py-1 font-semibold text-rose-700 dark:border-rose-800 dark:text-rose-300"
                        >
                          {f.status === 'blocked' ? t('social.unblockUser') : t('social.blockUser')}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )
      ) : (
        <section className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(['global', 'friends', 'weekly'] as LeaderboardScope[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScope(s)}
                  className={`min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-bold ${
                    scope === s
                      ? 'bg-sky-700 text-white'
                      : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t(`leaderboards.scope.${s}`)}
                </button>
              ))}
            </div>

            <select
              aria-label={t('lobby.settings.gameId.label')}
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="all">{t('leaderboards.allGames')}</option>
              {LOBBY_GAME_IDS.map((gid) => (
                <option key={gid} value={gid}>
                  {t(
                    `games.${gid === 'high-card' ? 'highCard' : gid === 'go-fish' ? 'goFish' : gid === 'texas-holdem' ? 'texasHoldem' : gid === 'famme-p' ? 'fammeP' : gid}.title`,
                  )}
                </option>
              ))}
            </select>
          </div>

          {entries.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">{t('leaderboards.empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 pr-2">{t('leaderboards.columns.rank')}</th>
                    <th className="py-2 pr-2">{t('leaderboards.columns.player')}</th>
                    <th className="py-2 pr-2">{t('leaderboards.columns.wins')}</th>
                    <th className="py-2 pr-2">{t('leaderboards.columns.winRate')}</th>
                    <th className="py-2">{t('leaderboards.columns.points')}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.userId} className="border-b border-slate-100 dark:border-slate-800/60">
                      <td className="py-2 pr-2 font-bold">{entry.rank}</td>
                      <td className="py-2 pr-2">
                        <span className="font-semibold">{entry.name}</span>{' '}
                        {entry.selectedTitleId ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                            {t(`titles.${entry.selectedTitleId}`)}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2">{entry.wins}</td>
                      <td className="py-2 pr-2">{entry.winRate}</td>
                      <td className="py-2 font-bold">{entry.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
