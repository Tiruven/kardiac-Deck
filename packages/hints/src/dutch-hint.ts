import {
  getDutchCardPoints,
  type DutchAction,
  type DutchView,
} from '@card-game/engine';
import { isHiddenCard } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export function getDutchHint(
  view: DutchView,
  legalActions: readonly DutchAction[],
  level: HintLevel,
): Hint<DutchAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  let knownTotal = 0;
  let unknownCount = 0;
  let worstKnownIdx = -1;
  let worstKnownPts = -1;

  view.data.hand.forEach((card, idx) => {
    if (isHiddenCard(card)) {
      unknownCount += 1;
    } else {
      const pts = getDutchCardPoints(card, view.data.config);
      knownTotal += pts;
      if (pts > worstKnownPts) {
        worstKnownPts = pts;
        worstKnownIdx = idx;
      }
    }
  });

  const estimatedTotal = knownTotal + unknownCount * 6;
  const safeToCallDutch = unknownCount === 0 && knownTotal <= 7;

  const snapAction = legalActions.find((a) => a.type === 'snap');
  if (snapAction && snapAction.type === 'snap') {
    const snappedCard = view.data.hand[snapAction.cardIndex];
    return {
      recommendedAction: snapAction,
      reasonKey: 'games.dutch.hints.snapNow',
      reasonParams: { estimatedTotal },
      highlightCardIds: snappedCard ? [snappedCard.id] : undefined,
    };
  }

  const callDutch = legalActions.find((a) => a.type === 'call_dutch');
  if (callDutch && safeToCallDutch) {
    return {
      recommendedAction: callDutch,
      reasonKey: 'games.dutch.hints.safeDutch',
      reasonParams: { estimatedTotal },
    };
  }

  if (view.phase === 'drawn_stock' || view.phase === 'drawn_discard') {
    const drawnPts = view.data.drawnCard
      ? getDutchCardPoints(view.data.drawnCard, view.data.config)
      : 10;
    const discardDrawn = legalActions.find((a) => a.type === 'discard_drawn');
    if (discardDrawn && drawnPts >= Math.max(6, worstKnownPts)) {
      return {
        recommendedAction: discardDrawn,
        reasonKey: 'games.dutch.hints.discardHigh',
        reasonParams: { estimatedTotal, points: drawnPts },
      };
    }
    const targetIdx = worstKnownIdx >= 0 ? worstKnownIdx : 0;
    const swapAction =
      legalActions.find((a) => a.type === 'swap_own' && a.cardIndex === targetIdx) ??
      legalActions.find((a) => a.type === 'swap_own') ??
      legalActions[0]!;
    return {
      recommendedAction: swapAction,
      reasonKey: 'games.dutch.hints.swapCard',
      reasonParams: { estimatedTotal, points: drawnPts },
    };
  }

  if (view.phase === 'power_decision') {
    const queenPeek = legalActions.find(
      (a) => a.type === 'use_queen_peek' && !view.data.knownIndices.includes(a.cardIndex),
    );
    if (queenPeek) {
      return {
        recommendedAction: queenPeek,
        reasonKey: 'games.dutch.hints.useQueenPeek',
        reasonParams: { estimatedTotal },
      };
    }
    const acePenalty = legalActions.find((a) => a.type === 'use_ace_penalty');
    if (acePenalty) {
      return {
        recommendedAction: acePenalty,
        reasonKey: 'games.dutch.hints.useAcePenalty',
        reasonParams: { estimatedTotal },
      };
    }
  }

  const preferred =
    legalActions.find((a) => a.type === 'draw_discard' && view.data.topDiscard && getDutchCardPoints(view.data.topDiscard, view.data.config) <= 3) ??
    legalActions.find((a) => a.type === 'draw_stock') ??
    legalActions[0]!;

  return {
    recommendedAction: preferred,
    reasonKey:
      level === 'full'
        ? 'games.dutch.hints.statusFull'
        : 'games.dutch.hints.statusBasic',
    reasonParams: {
      estimatedTotal,
      known: view.data.knownIndices.length,
    },
  };
}
