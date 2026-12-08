import type { CheatAction, CheatView } from '@card-game/engine';
import type { Hint, HintLevel } from './types.js';

export function getCheatHint(
  view: CheatView,
  legalActions: readonly CheatAction[],
  level: HintLevel,
): Hint<CheatAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const requiredRank = view.data.requiredRank;
  const matchingInHand = view.data.hand.filter(
    (c) => c.kind === 'joker' || c.rank === requiredRank,
  );
  const deckMultiplier =
    view.data.config.deckCountMode === '2' ||
    (view.data.config.deckCountMode === 'auto' && view.data.players.length > 5)
      ? 2
      : 1;
  const totalOfRank = 4 * deckMultiplier;
  const unseenCount = Math.max(0, totalOfRank - matchingInHand.length);

  if (view.phase === 'challenge') {
    const claim = view.data.lastClaim;
    const callAction = legalActions.find((a) => a.type === 'call_cheat');
    const passAction = legalActions.find((a) => a.type === 'pass_challenge') ?? legalActions[0]!;

    if (claim && callAction && claim.count > unseenCount) {
      return {
        recommendedAction: callAction,
        reasonKey: 'games.cheat.hints.callImpossible',
        reasonParams: { rank: requiredRank, unseen: unseenCount, claimed: claim.count },
      };
    }
    return {
      recommendedAction: passAction,
      reasonKey: 'games.cheat.hints.passChallenge',
      reasonParams: { rank: requiredRank, unseen: unseenCount },
    };
  }

  // Play phase: prefer truthful play with largest matching set, else 1-card bluff
  const matchingIds = new Set(matchingInHand.map((c) => c.id));
  const playActions = legalActions.filter(
    (a): a is Extract<CheatAction, { type: 'play_claim' }> => a.type === 'play_claim',
  );
  const truthful = playActions
    .filter((a) => a.cardIds.every((id) => matchingIds.has(id)))
    .sort((a, b) => b.cardIds.length - a.cardIds.length);

  const chosen = truthful[0] ?? playActions[0]!;
  const isTruth = truthful.length > 0;

  return {
    recommendedAction: chosen,
    reasonKey: isTruth
      ? 'games.cheat.hints.playTruthful'
      : 'games.cheat.hints.playBluff',
    reasonParams: {
      rank: requiredRank,
      unseen: unseenCount,
      count: chosen.cardIds.length,
    },
    highlightCardIds: chosen.cardIds,
  };
}
