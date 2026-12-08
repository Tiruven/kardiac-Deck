import type { FammePAction, FammePViewData } from '@card-game/engine';
import type { PlayerView } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export type FammePView = PlayerView<FammePViewData>;

export function createFammePBot(
  difficulty: BotDifficulty,
): Bot<FammePView, FammePAction> {
  return {
    difficulty,
    chooseAction(view, legalActions, rng) {
      if (legalActions.length === 0) throw new Error('No legal actions for Famme P bot');

      const allPairs = legalActions.find((a) => a.type === 'discard_all_pairs');
      if (allPairs) return allPairs;

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      // Draw randomly from neighbor's fanned hand to avoid deterministic 2-card cycles
      const draws = legalActions.filter(
        (a): a is Extract<FammePAction, { type: 'draw_from_neighbor' }> =>
          a.type === 'draw_from_neighbor',
      );
      if (draws.length > 0) {
        return draws[rng.nextInt(draws.length)]!;
      }

      return legalActions[0]!;
    },
  };
}
