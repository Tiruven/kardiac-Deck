import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createEmptySoloStats,
  type GameId,
  type SoloGameStats,
} from '@card-game/shared';

export type MatchOutcome = 'win' | 'loss' | 'push';

export interface StatsState {
  readonly statsByGame: Readonly<Record<string, SoloGameStats>>;
  recordMatchResult: (gameId: GameId, outcome: MatchOutcome, score?: number) => void;
  getStatsForGame: (gameId: GameId) => SoloGameStats;
}

export const useStatsStore = create<StatsState>()(
  persist(
    (set, get) => ({
      statsByGame: {},
      getStatsForGame: (gameId) =>
        get().statsByGame[gameId] ?? createEmptySoloStats(),
      recordMatchResult: (gameId, outcome, score) =>
        set((state) => {
          const prev = state.statsByGame[gameId] ?? createEmptySoloStats();
          const nextStreak = outcome === 'win' ? prev.streak + 1 : outcome === 'loss' ? 0 : prev.streak;
          const nextBestScore =
            typeof score === 'number'
              ? prev.bestScore === null
                ? score
                : Math.max(prev.bestScore, score)
              : prev.bestScore;

          return {
            statsByGame: {
              ...state.statsByGame,
              [gameId]: {
                games: prev.games + 1,
                wins: prev.wins + (outcome === 'win' ? 1 : 0),
                losses: prev.losses + (outcome === 'loss' ? 1 : 0),
                pushes: prev.pushes + (outcome === 'push' ? 1 : 0),
                streak: nextStreak,
                bestStreak: Math.max(prev.bestStreak, nextStreak),
                bestScore: nextBestScore,
              },
            },
          };
        }),
    }),
    {
      name: 'card-game-solo-stats-v1',
    },
  ),
);
