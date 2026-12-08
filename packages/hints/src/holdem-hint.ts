import {
  countPokerOuts,
  createRng,
  estimateHoldemEquity,
  type HoldemAction,
  type HoldemView,
} from '@card-game/engine';
import type { StandardCard } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export function getHoldemHint(
  view: HoldemView,
  legalActions: readonly HoldemAction[],
  level: HintLevel,
): Hint<HoldemAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const nextHand = legalActions.find((a) => a.type === 'next_hand');
  if (nextHand) {
    return {
      recommendedAction: nextHand,
      reasonKey: 'games.texasHoldem.hints.nextHand',
    };
  }

  const seat = view.data.seats[view.viewer];
  const holeCards = (seat?.holeCards ?? []).filter(
    (c): c is StandardCard => !('hidden' in c),
  );
  const toCall = Math.max(0, view.data.currentBet - (seat?.currentBet ?? 0));
  const potOdds =
    toCall > 0 ? Math.round((toCall / Math.max(1, view.data.pot + toCall)) * 100) : 0;

  const activeOpponents = view.data.players.filter(
    (p) => p !== view.viewer && !view.data.seats[p]?.folded && !view.data.seats[p]?.eliminated,
  ).length;

  const outs = countPokerOuts(holeCards, view.data.communityCards);
  const pureRng = createRng(`${view.data.roundSeed}:${view.viewer}:${view.data.street}`);
  const equityPct =
    level === 'full' && holeCards.length >= 2
      ? Math.round(
          estimateHoldemEquity(
            holeCards,
            view.data.communityCards,
            Math.max(1, activeOpponents),
            pureRng,
            40,
          ) * 100,
        )
      : Math.min(85, 25 + (view.data.myBestHand?.category ?? 0) * 12);

  let recommended: HoldemAction =
    legalActions.find((a) => a.type === 'check') ??
    legalActions.find((a) => a.type === 'call') ??
    legalActions[0]!;

  if (equityPct >= 62) {
    recommended =
      legalActions.find((a) => a.type === 'raise') ??
      legalActions.find((a) => a.type === 'call') ??
      recommended;
  } else if (toCall > 0 && equityPct < potOdds - 5) {
    recommended = legalActions.find((a) => a.type === 'fold') ?? recommended;
  }

  const bestLabel = view.data.myBestHand?.label ?? 'high_card';
  return {
    recommendedAction: recommended,
    reasonKey:
      level === 'full'
        ? 'games.texasHoldem.hints.adviceFull'
        : 'games.texasHoldem.hints.adviceBasic',
    reasonParams: {
      hand: bestLabel,
      outs,
      equity: equityPct,
      potOdds,
    },
    highlightCardIds: holeCards.map((c) => c.id),
  };
}
