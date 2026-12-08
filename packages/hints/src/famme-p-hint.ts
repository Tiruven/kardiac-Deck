import type { FammePAction, FammePViewData } from '@card-game/engine';
import type { PlayerView } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export type FammePView = PlayerView<FammePViewData>;

export function getFammePHint(
  view: FammePView,
  legalActions: readonly FammePAction[],
  level: HintLevel,
): Hint<FammePAction> | null {
  if (level === 'off' || legalActions.length === 0) return null;

  const pairActions = legalActions.filter(
    (a): a is Extract<FammePAction, { type: 'discard_pair' }> => a.type === 'discard_pair',
  );
  const allPairs = legalActions.find((a) => a.type === 'discard_all_pairs');

  if (allPairs) {
    const highlightCardIds = Array.from(
      new Set(pairActions.flatMap((p) => p.cardIds)),
    );
    return {
      recommendedAction: allPairs,
      reasonKey: 'games.fammeP.hints.discardPairs',
      reasonParams: { count: pairActions.length },
      highlightCardIds,
    };
  }

  return {
    recommendedAction: legalActions[0]!,
    reasonKey: 'games.fammeP.hints.drawNeighbor',
    reasonParams: { count: view.data.neighborCardCount },
    highlightCardIds: [],
  };
}
