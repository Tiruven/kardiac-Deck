import type { Rng } from '@card-game/shared';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface Bot<View, Action> {
  readonly difficulty: BotDifficulty;
  chooseAction(view: View, legalActions: readonly Action[], rng: Rng): Action;
}
