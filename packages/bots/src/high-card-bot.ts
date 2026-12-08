import {
  getHighCardValue,
  type HighCardAction,
  type HighCardView,
} from '@card-game/engine';
import type { Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createHighCardBot(
  difficulty: BotDifficulty = 'medium',
): Bot<HighCardView, HighCardAction> {
  return {
    difficulty,
    chooseAction(view: HighCardView, legalActions: readonly HighCardAction[], rng: Rng): HighCardAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions available for bot');
      }

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const playActions = legalActions.filter(
        (action): action is Extract<HighCardAction, { type: 'play_card' }> =>
          action.type === 'play_card',
      );
      if (playActions.length === 0) {
        return legalActions[0]!;
      }

      const handById = new Map(view.data.hand.map((card) => [card.id, card]));
      let bestAction = playActions[0]!;
      let bestScore = -1;

      for (const action of playActions) {
        const card = handById.get(action.cardId);
        if (!card) {
          continue;
        }
        const value = getHighCardValue(card, view.data.config.aceHigh);
        if (value > bestScore) {
          bestScore = value;
          bestAction = action;
        }
      }

      return bestAction;
    },
  };
}

export const highCardBot = createHighCardBot('medium');
