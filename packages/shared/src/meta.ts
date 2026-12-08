import type { GameEvent } from './events.js';
import type { PresenceStatus } from './lobby.js';
import starterData from './achievements.json' with { type: 'json' };

export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';

export interface FriendSummary {
  readonly userId: string;
  readonly name: string;
  readonly avatar: string;
  readonly friendCode: string;
  readonly selectedTitleId: string | null;
  readonly status: FriendshipStatus;
  readonly direction: 'incoming' | 'outgoing' | 'mutual';
  readonly presence: PresenceStatus;
  readonly activeRoomCode: string | null;
}

export interface RoomInvite {
  readonly id: string;
  readonly fromUserId: string;
  readonly fromName: string;
  readonly toUserId: string;
  readonly roomId: string;
  readonly roomCode: string;
  readonly gameId: string;
  readonly createdAt: string;
}

export interface TitleDefinition {
  readonly id: string;
  readonly labelKey: string;
  readonly achievementId: string | null;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly eventType: string;
  readonly gameId: string | null;
  readonly targetCount: number;
  readonly rewardTitleId: string | null;
}

export interface UserAchievementState {
  readonly definition: AchievementDefinition;
  readonly progress: number;
  readonly unlockedAt: string | null;
}

export interface PerGameStats {
  readonly gameId: string;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly points: number;
}

export interface GlobalStats {
  readonly totalGames: number;
  readonly totalWins: number;
  readonly bestStreak: number;
  readonly level: number;
}

export type LeaderboardScope = 'global' | 'friends' | 'weekly';

export interface LeaderboardEntry {
  readonly rank: number;
  readonly userId: string;
  readonly name: string;
  readonly avatar: string;
  readonly selectedTitleId: string | null;
  readonly games: number;
  readonly wins: number;
  readonly winRate: number;
  readonly points: number;
}

export interface MatchSummary {
  readonly matchId: string;
  readonly gameId: string;
  readonly seed: string;
  readonly startedAt: string;
  readonly endedAt: string | null;
  readonly unrankedDueToHint: boolean;
  readonly myScore: number;
  readonly myResult: string;
}

export interface MatchReplayResult {
  readonly matchId: string;
  readonly gameId: string;
  readonly seed: string;
  readonly verified: boolean;
  readonly replayedScores: Readonly<Record<string, number>>;
  readonly storedScores: Readonly<Record<string, number>>;
  readonly actionCount: number;
  readonly eventCount: number;
}

export interface AdminReportEntry {
  readonly id: string;
  readonly reporterId: string;
  readonly targetId: string;
  readonly reason: string;
  readonly roomId: string;
  readonly status: 'open' | 'reviewed' | 'dismissed';
  readonly createdAt: string;
}

export interface PlayerMetaProfile {
  readonly userId: string;
  readonly friendCode: string;
  readonly selectedTitleId: string | null;
  readonly unlockedTitleIds: readonly string[];
  readonly globalStats: GlobalStats;
  readonly perGameStats: readonly PerGameStats[];
  readonly achievements: readonly UserAchievementState[];
  readonly recentMatches: readonly MatchSummary[];
}

export const STARTER_TITLES: readonly TitleDefinition[] = starterData.titles;
export const STARTER_ACHIEVEMENTS: readonly AchievementDefinition[] =
  starterData.achievements;

export function evaluateAchievements(
  definitions: readonly AchievementDefinition[],
  existingProgress: Readonly<Record<string, { progress: number; unlockedAt: string | null }>>,
  events: readonly GameEvent[],
  gameId: string,
  nowIso = new Date().toISOString(),
): {
  nextProgress: Record<string, { progress: number; unlockedAt: string | null }>;
  newlyUnlocked: AchievementDefinition[];
} {
  const nextProgress: Record<string, { progress: number; unlockedAt: string | null }> = {
    ...existingProgress,
  };
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const def of definitions) {
    if (def.gameId !== null && def.gameId !== gameId) continue;
    const prev = nextProgress[def.id] ?? { progress: 0, unlockedAt: null };
    if (prev.unlockedAt) continue;

    const matchingCount = events.filter((e) => e.type === def.eventType).length;
    if (matchingCount === 0) continue;

    const updated = Math.min(def.targetCount, prev.progress + matchingCount);
    const unlockedNow = updated >= def.targetCount ? nowIso : null;
    nextProgress[def.id] = { progress: updated, unlockedAt: unlockedNow };
    if (unlockedNow) {
      newlyUnlocked.push(def);
    }
  }

  return { nextProgress, newlyUnlocked };
}
