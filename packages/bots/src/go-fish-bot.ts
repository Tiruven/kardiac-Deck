import type { GoFishAction, GoFishView } from '@card-game/engine';
import { inferGoFishKnownRanks } from '@card-game/hints';
import type { Rank, Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createGoFishBot(
  difficulty: BotDifficulty = 'medium',
): Bot<GoFishView, GoFishAction> {
  return {
    difficulty,
    chooseAction(
      view: GoFishView,
      legalActions: readonly GoFishAction[],
      rng: Rng,
    ): GoFishAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Go Fish bot');
      }

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const fishAction = legalActions.find((a) => a.type === 'fish');
      if (fishAction) {
        return fishAction;
      }

      const askActions = legalActions.filter(
        (a): a is Extract<GoFishAction, { type: 'ask' }> => a.type === 'ask',
      );
      if (askActions.length === 0) {
        return legalActions[0]!;
      }

      const rankCounts = new Map<Rank, number>();
      for (const card of view.data.hand) {
        if (card.kind === 'standard') {
          rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
        }
      }

      const recentHistory =
        difficulty === 'medium' ? view.data.history.slice(-4) : view.data.history;
      const known = inferGoFishKnownRanks(recentHistory, view.viewer, view.data.players);

      let best = askActions[0]!;
      let bestScore = -1;
      for (const action of askActions) {
        const ownCount = rankCounts.get(action.rank) ?? 1;
        const isKnown = known.get(action.target)?.has(action.rank) ?? false;
        const targetCards = view.data.handCounts[action.target] ?? 0;
        const score =
          (isKnown ? 100 : 0) +
          ownCount * 15 +
          Math.min(targetCards, 7) +
          (difficulty === 'medium' ? rng.next() * 5 : 0);
        if (score > bestScore) {
          bestScore = score;
          best = action;
        }
      }

      return best;
    },
  };
}
