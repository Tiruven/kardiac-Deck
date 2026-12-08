import { randomUUID } from 'node:crypto';
import {
  STARTER_ACHIEVEMENTS,
  STARTER_TITLES,
  evaluateAchievements,
  type AchievementDefinition,
  type FriendSummary,
  type FriendshipStatus,
  type GameEvent,
  type GlobalStats,
  type LeaderboardEntry,
  type LeaderboardScope,
  type PerGameStats,
  type PlayerMetaProfile,
  type RoomInvite,
  type TitleDefinition,
  type UserAchievementState,
} from '@card-game/shared';
import type { AuthService } from './auth.js';
import type { MatchPersistenceService } from './persistence.js';
import type { PresenceService } from './presence.js';
import type { RoomDirectory } from './rooms/RoomDirectory.js';

interface FriendshipRecord {
  userId: string;
  friendId: string;
  status: FriendshipStatus;
}

interface StatBucket {
  games: number;
  wins: number;
  streak: number;
  bestStreak: number;
  points: number;
}

export class MetaService {
  private readonly auth: AuthService;
  private readonly presence: PresenceService;
  private readonly persistence: MatchPersistenceService;
  private readonly directory: RoomDirectory;

  private readonly friendships = new Map<string, FriendshipRecord>();
  private readonly invites = new Map<string, RoomInvite[]>();

  // All-game stats (includes unranked/hinted matches for personal profile)
  private readonly personalStats = new Map<string, Map<string, StatBucket>>();
  // Ranked-only leaderboard buckets (excludes unrankedDueToHint matches)
  private readonly rankedStats = new Map<string, Map<string, StatBucket>>();
  private readonly weeklyRankedStats = new Map<string, Map<string, StatBucket>>();

  private readonly achievementDefs: AchievementDefinition[] = [...STARTER_ACHIEVEMENTS];
  private readonly titleDefs: TitleDefinition[] = [...STARTER_TITLES];
  private readonly userProgress = new Map<
    string,
    Record<string, { progress: number; unlockedAt: string | null }>
  >();
  private readonly userTitles = new Map<string, Set<string>>();

  private readonly leaderboardCache = new Map<string, LeaderboardEntry[]>();

  constructor(
    auth: AuthService,
    presence: PresenceService,
    persistence: MatchPersistenceService,
    directory: RoomDirectory,
  ) {
    this.auth = auth;
    this.presence = presence;
    this.persistence = persistence;
    this.directory = directory;
  }

  private pairKey(a: string, b: string): string {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }

  registerAchievementDefinition(def: AchievementDefinition): void {
    const existing = this.achievementDefs.findIndex((d) => d.id === def.id);
    if (existing >= 0) {
      this.achievementDefs[existing] = def;
    } else {
      this.achievementDefs.push(def);
    }
    if (def.rewardTitleId && !this.titleDefs.some((t) => t.id === def.rewardTitleId)) {
      this.titleDefs.push({
        id: def.rewardTitleId,
        labelKey: `titles.${def.rewardTitleId}`,
        achievementId: def.id,
      });
    }
  }

  isBlocked(userA: string, userB: string): boolean {
    const rec = this.friendships.get(this.pairKey(userA, userB));
    return rec?.status === 'blocked';
  }

  sendFriendRequest(
    fromUserId: string,
    targetIdentifier: string,
  ): { ok: true; status: FriendshipStatus } | { ok: false; code: string } {
    const target =
      this.auth.getProfile(targetIdentifier) ??
      this.auth.findUserByFriendCode(targetIdentifier) ??
      this.auth
        .searchUsers(targetIdentifier, fromUserId)
        .find((u) => u.name.toLowerCase() === targetIdentifier.trim().toLowerCase()) ??
      null;

    if (!target || target.id === fromUserId) {
      return { ok: false, code: 'USER_NOT_FOUND' };
    }

    const key = this.pairKey(fromUserId, target.id);
    const existing = this.friendships.get(key);
    if (existing?.status === 'blocked') {
      return { ok: false, code: 'USER_BLOCKED' };
    }
    if (existing?.status === 'accepted') {
      return { ok: true, status: 'accepted' };
    }

    this.friendships.set(key, {
      userId: fromUserId,
      friendId: target.id,
      status: 'pending',
    });
    this.leaderboardCache.clear();
    return { ok: true, status: 'pending' };
  }

  respondFriendRequest(
    userId: string,
    otherUserId: string,
    accept: boolean,
  ): { ok: boolean } {
    const key = this.pairKey(userId, otherUserId);
    const rec = this.friendships.get(key);
    if (!rec || rec.status !== 'pending' || rec.friendId !== userId) {
      return { ok: false };
    }
    if (accept) {
      this.friendships.set(key, { ...rec, status: 'accepted' });
    } else {
      this.friendships.delete(key);
    }
    this.leaderboardCache.clear();
    return { ok: true };
  }

  blockUser(userId: string, targetUserId: string): void {
    const key = this.pairKey(userId, targetUserId);
    this.friendships.set(key, {
      userId,
      friendId: targetUserId,
      status: 'blocked',
    });
    this.leaderboardCache.clear();
  }

  unblockUser(userId: string, targetUserId: string): void {
    const key = this.pairKey(userId, targetUserId);
    const rec = this.friendships.get(key);
    if (rec && rec.status === 'blocked' && rec.userId === userId) {
      this.friendships.delete(key);
    }
  }

  async listFriends(userId: string): Promise<FriendSummary[]> {
    const result: FriendSummary[] = [];
    const publicRooms = this.directory.listPublic();

    for (const rec of this.friendships.values()) {
      if (rec.userId !== userId && rec.friendId !== userId) continue;
      const otherId = rec.userId === userId ? rec.friendId : rec.userId;
      const profile = this.auth.getProfile(otherId);
      if (!profile) continue;

      const presence = await this.presence.getStatus(otherId);
      const activeRoom = publicRooms.find((r) => r.hostId === otherId && r.allowSpectators);

      result.push({
        userId: profile.id,
        name: profile.name,
        avatar: profile.avatar,
        friendCode: profile.friendCode ?? profile.id.slice(0, 6).toUpperCase(),
        selectedTitleId: profile.selectedTitleId ?? null,
        status: rec.status,
        direction:
          rec.status === 'accepted'
            ? 'mutual'
            : rec.userId === userId
              ? 'outgoing'
              : 'incoming',
        presence,
        activeRoomCode: activeRoom ? activeRoom.code : null,
      });
    }
    return result;
  }

  sendInvite(
    fromUserId: string,
    toUserId: string,
    roomId: string,
    roomCode: string,
    gameId: string,
  ): { ok: true; invite: RoomInvite } | { ok: false; code: string } {
    if (this.isBlocked(fromUserId, toUserId)) {
      return { ok: false, code: 'USER_BLOCKED' };
    }
    const sender = this.auth.getProfile(fromUserId);
    const target = this.auth.getProfile(toUserId);
    if (!sender || !target) {
      return { ok: false, code: 'USER_NOT_FOUND' };
    }
    const invite: RoomInvite = {
      id: randomUUID(),
      fromUserId,
      fromName: sender.name,
      toUserId,
      roomId,
      roomCode,
      gameId,
      createdAt: new Date().toISOString(),
    };
    const list = this.invites.get(toUserId) ?? [];
    list.unshift(invite);
    this.invites.set(toUserId, list.slice(0, 20));
    return { ok: true, invite };
  }

  listInvites(userId: string): readonly RoomInvite[] {
    return (this.invites.get(userId) ?? []).filter(
      (inv) => !this.isBlocked(userId, inv.fromUserId),
    );
  }

  private bumpStat(
    store: Map<string, Map<string, StatBucket>>,
    userId: string,
    gameId: string,
    won: boolean,
    score: number,
  ): StatBucket {
    let byGame = store.get(userId);
    if (!byGame) {
      byGame = new Map();
      store.set(userId, byGame);
    }
    const cur = byGame.get(gameId) ?? {
      games: 0,
      wins: 0,
      streak: 0,
      bestStreak: 0,
      points: 0,
    };
    const nextStreak = won ? cur.streak + 1 : 0;
    const updated: StatBucket = {
      games: cur.games + 1,
      wins: cur.wins + (won ? 1 : 0),
      streak: nextStreak,
      bestStreak: Math.max(cur.bestStreak, nextStreak),
      points: cur.points + Math.max(0, score),
    };
    byGame.set(gameId, updated);
    return updated;
  }

  recordMatchCompletion(params: {
    gameId: string;
    unrankedDueToHint: boolean;
    players: ReadonlyArray<{
      userId: string | null;
      score: number;
      result: string;
      isBot: boolean;
    }>;
    events: readonly GameEvent[];
  }): Map<string, AchievementDefinition[]> {
    const unlockedByUser = new Map<string, AchievementDefinition[]>();
    const nowIso = new Date().toISOString();

    for (const p of params.players) {
      if (p.isBot || !p.userId) continue;
      const won = p.result === 'win';
      const bucket = this.bumpStat(this.personalStats, p.userId, params.gameId, won, p.score);

      // Hint-flagged matches NEVER update ranked / leaderboard buckets
      if (!params.unrankedDueToHint) {
        this.bumpStat(this.rankedStats, p.userId, params.gameId, won, p.score);
        this.bumpStat(this.weeklyRankedStats, p.userId, params.gameId, won, p.score);
      }

      // Build player-relevant event stream + synthetic match completion events
      const userEvents: GameEvent[] = [
        ...params.events.filter((e) => !e.actor || e.actor === p.userId),
        { type: 'match_completed', actor: p.userId, payload: { gameId: params.gameId } },
      ];
      if (won) {
        userEvents.push({ type: 'match_won', actor: p.userId, payload: { gameId: params.gameId } });
      }
      if (bucket.streak >= 3) {
        userEvents.push({ type: 'win_streak_3', actor: p.userId, payload: { streak: bucket.streak } });
      }

      const prevProg = this.userProgress.get(p.userId) ?? {};
      const { nextProgress, newlyUnlocked } = evaluateAchievements(
        this.achievementDefs,
        prevProg,
        userEvents,
        params.gameId,
        nowIso,
      );
      this.userProgress.set(p.userId, nextProgress);

      if (newlyUnlocked.length > 0) {
        let titleSet = this.userTitles.get(p.userId);
        if (!titleSet) {
          titleSet = new Set();
          this.userTitles.set(p.userId, titleSet);
        }
        for (const ach of newlyUnlocked) {
          if (ach.rewardTitleId) {
            titleSet.add(ach.rewardTitleId);
          }
        }
        unlockedByUser.set(p.userId, newlyUnlocked);
      }
    }

    // Invalidate leaderboard cache on match completion
    this.leaderboardCache.clear();
    return unlockedByUser;
  }

  selectTitle(userId: string, titleId: string | null): boolean {
    if (titleId !== null) {
      const unlocked = this.userTitles.get(userId);
      if (!unlocked || !unlocked.has(titleId)) {
        return false;
      }
    }
    return this.auth.setSelectedTitle(userId, titleId) !== null;
  }

  getPlayerMetaProfile(userId: string): PlayerMetaProfile | null {
    const user = this.auth.getProfile(userId);
    if (!user) return null;

    const byGame = this.personalStats.get(userId) ?? new Map<string, StatBucket>();
    const perGameStats: PerGameStats[] = [];
    let totalGames = 0;
    let totalWins = 0;
    let bestStreak = 0;

    for (const [gameId, bucket] of byGame.entries()) {
      totalGames += bucket.games;
      totalWins += bucket.wins;
      bestStreak = Math.max(bestStreak, bucket.bestStreak);
      perGameStats.push({
        gameId,
        games: bucket.games,
        wins: bucket.wins,
        winRate: bucket.games > 0 ? Math.round((bucket.wins / bucket.games) * 100) : 0,
        streak: bucket.streak,
        bestStreak: bucket.bestStreak,
        points: bucket.points,
      });
    }

    const globalStats: GlobalStats = {
      totalGames,
      totalWins,
      bestStreak,
      level: 1 + Math.floor(totalGames / 5),
    };

    const progMap = this.userProgress.get(userId) ?? {};
    const achievements: UserAchievementState[] = this.achievementDefs.map((definition) => {
      const cur = progMap[definition.id];
      return {
        definition,
        progress: cur?.progress ?? 0,
        unlockedAt: cur?.unlockedAt ?? null,
      };
    });

    const unlockedTitleIds = Array.from(this.userTitles.get(userId) ?? []);
    const recentMatches = this.persistence.listMatchesForUser(userId).slice(0, 15);

    return {
      userId,
      friendCode: user.friendCode ?? user.id.slice(0, 6).toUpperCase(),
      selectedTitleId: user.selectedTitleId ?? null,
      unlockedTitleIds,
      globalStats,
      perGameStats,
      achievements,
      recentMatches,
    };
  }

  getLeaderboard(params: {
    scope: LeaderboardScope;
    gameId?: string;
    viewerId?: string;
  }): LeaderboardEntry[] {
    const cacheKey = `${params.scope}:${params.gameId ?? 'all'}:${params.viewerId ?? 'anon'}`;
    const cached = this.leaderboardCache.get(cacheKey);
    if (cached) return cached;

    const sourceStore =
      params.scope === 'weekly' ? this.weeklyRankedStats : this.rankedStats;

    let allowedIds: Set<string> | null = null;
    if (params.scope === 'friends' && params.viewerId) {
      allowedIds = new Set([params.viewerId]);
      for (const rec of this.friendships.values()) {
        if (rec.status !== 'accepted') continue;
        if (rec.userId === params.viewerId) allowedIds.add(rec.friendId);
        if (rec.friendId === params.viewerId) allowedIds.add(rec.userId);
      }
    }

    const rows: Array<Omit<LeaderboardEntry, 'rank'>> = [];
    for (const [uid, byGame] of sourceStore.entries()) {
      if (allowedIds && !allowedIds.has(uid)) continue;
      const profile = this.auth.getProfile(uid);
      if (!profile) continue;

      let games = 0;
      let wins = 0;
      let points = 0;
      for (const [gid, bucket] of byGame.entries()) {
        if (params.gameId && params.gameId !== 'all' && gid !== params.gameId) continue;
        games += bucket.games;
        wins += bucket.wins;
        points += bucket.points;
      }
      if (games === 0) continue;

      rows.push({
        userId: uid,
        name: profile.name,
        avatar: profile.avatar,
        selectedTitleId: profile.selectedTitleId ?? null,
        games,
        wins,
        winRate: Math.round((wins / games) * 100),
        points,
      });
    }

    rows.sort((a, b) => b.wins - a.wins || b.points - a.points || a.name.localeCompare(b.name));
    const entries: LeaderboardEntry[] = rows.slice(0, 50).map((r, idx) => ({
      ...r,
      rank: idx + 1,
    }));

    this.leaderboardCache.set(cacheKey, entries);
    return entries;
  }

  getTitleDefinitions(): readonly TitleDefinition[] {
    return this.titleDefs;
  }
}
