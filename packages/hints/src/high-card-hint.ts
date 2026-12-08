import {
  getHighCardValue,
  type HighCardAction,
  type HighCardView,
} from '@card-game/engine';
import type { Hint, HintLevel } from './types.js';

export function getHighCardHint(
  view: HighCardView,
  legalActions: readonly HighCardAction[],
  level: HintLevel,
): Hint<HighCardAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const nextRoundAction = legalActions.find((a) => a.type === 'next_round');
  if (nextRoundAction) {
    return {
      recommendedAction: nextRoundAction,
      reasonKey: 'games.highCard.hints.nextRound',
      highlightCardIds: [],
    };
  }

  const playActions = legalActions.filter(
    (action): action is Extract<HighCardAction, { type: 'play_card' }> =>
      action.type === 'play_card',
  );
  if (playActions.length === 0) {
    return null;
  }

  const handById = new Map(view.data.hand.map((card) => [card.id, card]));
  let bestAction = playActions[0]!;
  let bestValue = -1;
  let bestLabel = '';

  for (const action of playActions) {
    const card = handById.get(action.cardId);
    if (!card) {
      continue;
    }
    const value = getHighCardValue(card, view.data.config.aceHigh);
    if (value > bestValue) {
      bestValue = value;
      bestAction = action;
      bestLabel = card.kind === 'joker' ? 'Joker' : card.rank;
    }
  }

  return {
    recommendedAction: bestAction,
    reasonKey:
      level === 'full'
        ? 'games.highCard.hints.playHighestFull'
        : 'games.highCard.hints.playHighestBasic',
    reasonParams: {
      rank: bestLabel,
      value: bestValue,
    },
    highlightCardIds: [bestAction.cardId],
  };
}
