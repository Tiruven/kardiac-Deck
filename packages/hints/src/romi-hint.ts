import {
  computeCardPoints,
  type RomiAction,
  type RomiViewData,
} from '@card-game/engine';
import type { Card, PlayerView } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export type RomiView = PlayerView<RomiViewData>;

export function getRomiHint(
  view: RomiView,
  legalActions: readonly RomiAction[],
  level: HintLevel,
): Hint<RomiAction> | null {
  if (level === 'off' || legalActions.length === 0) return null;

  const meldAction = legalActions.find((a) => a.type === 'meld');
  if (meldAction && meldAction.type === 'meld') {
    return {
      recommendedAction: meldAction,
      reasonKey: 'games.romi.hints.suggestMeld',
      reasonParams: { count: meldAction.cardIds.length },
      highlightCardIds: [...meldAction.cardIds],
    };
  }

  const layOffAction = legalActions.find((a) => a.type === 'lay_off');
  if (layOffAction && layOffAction.type === 'lay_off') {
    return {
      recommendedAction: layOffAction,
      reasonKey: 'games.romi.hints.suggestLayOff',
      reasonParams: {},
      highlightCardIds: [layOffAction.cardId],
    };
  }

  const discards = legalActions.filter(
    (a): a is Extract<RomiAction, { type: 'discard' }> => a.type === 'discard',
  );
  if (discards.length > 0) {
    const handCards = view.data.hand.filter((c): c is Card => !('hidden' in c));
    // Flag pairs/near-runs as keepers; warn on highest deadwood >= 10 pts
    const rankCounts = new Map<string, number>();
    for (const c of handCards) {
      if (c.kind === 'standard') {
        rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
      }
    }
    let bestDiscard = discards[0]!;
    let highestPts = -1;
    for (const act of discards) {
      const card = handCards.find((c) => c.id === act.cardId);
      if (!card) continue;
      const keepBonus =
        card.kind === 'joker' || (card.kind === 'standard' && (rankCounts.get(card.rank) ?? 0) >= 2)
          ? -15
          : 0;
      const pts = computeCardPoints(card, 11) + keepBonus;
      if (pts > highestPts) {
        highestPts = pts;
        bestDiscard = act;
      }
    }
    const chosenCard = handCards.find((c) => c.id === bestDiscard.cardId);
    const chosenPts = chosenCard ? computeCardPoints(chosenCard, 11) : 0;
    return {
      recommendedAction: bestDiscard,
      reasonKey:
        chosenPts >= 10
          ? 'games.romi.hints.discardHighDeadwood'
          : 'games.romi.hints.discardSafe',
      reasonParams: { points: chosenPts },
      highlightCardIds: [bestDiscard.cardId],
    };
  }

  return {
    recommendedAction: legalActions[0]!,
    reasonKey: 'games.romi.hints.drawTurn',
    reasonParams: {},
    highlightCardIds: [],
  };
}
