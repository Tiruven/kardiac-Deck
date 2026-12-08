export type GameId =
  | 'high-card'
  | 'blackjack'
  | 'go-fish'
  | 'solitaire'
  | 'texas-holdem'
  | 'cheat'
  | 'dutch'
  | 'prezidan'
  | 'satat'
  | 'romi'
  | 'famme-p';

export interface SoloGameStats {
  readonly games: number;
  readonly wins: number;
  readonly losses: number;
  readonly pushes: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly bestScore: number | null;
}

export function createEmptySoloStats(): SoloGameStats {
  return {
    games: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    streak: 0,
    bestStreak: 0,
    bestScore: null,
  };
}
