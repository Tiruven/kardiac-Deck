import {
  getPrezidanRankStrength,
  isPrezidanBombRank,
  type PrezidanAction,
  type PrezidanView,
} from '@card-game/engine';
import type { Hint, HintLevel } from './types.js';

export function getPrezidanHint(
  view: PrezidanView,
  legalActions: readonly PrezidanAction[],
  level: HintLevel,
): Hint<PrezidanAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const nextRound = legalActions.find((a) => a.type === 'next_round');
  if (nextRound) {
    return { recommendedAction: nextRound, reasonKey: 'games.prezidan.hints.nextRound' };
  }

  const exchange = legalActions.find((a) => a.type === 'exchange_return');
  if (exchange && exchange.type === 'exchange_return') {
    return {
      recommendedAction: exchange,
      reasonKey: 'games.prezidan.hints.exchangeLowest',
      highlightCardIds: exchange.cardIds,
    };
  }

  const playActions = legalActions.filter(
    (a): a is Extract<PrezidanAction, { type: 'play_set' }> => a.type === 'play_set',
  );
  const handMap = new Map(view.data.hand.map((c) => [c.id, c]));

  if (playActions.length > 0) {
    // Prefer non-bomb lowest winning play; larger sets first when leading
    const sorted = playActions.slice().sort((a, b) => {
      const cardA = handMap.get(a.cardIds[0]!)!;
      const cardB = handMap.get(b.cardIds[0]!)!;
      const bombA = isPrezidanBombRank(cardA.rank, view.data.config) ? 1 : 0;
      const bombB = isPrezidanBombRank(cardB.rank, view.data.config) ? 1 : 0;
      if (bombA !== bombB) return bombA - bombB;

      if (view.data.pileRank === null && b.cardIds.length !== a.cardIds.length) {
        return b.cardIds.length - a.cardIds.length;
      }
      const sA = getPrezidanRankStrength(
        cardA.rank,
        view.data.config,
        view.data.revolutionActive,
      );
      const sB = getPrezidanRankStrength(
        cardB.rank,
        view.data.config,
        view.data.revolutionActive,
      );
      return sA - sB;
    });

    const best = sorted[0]!;
    const card = handMap.get(best.cardIds[0]!)!;
    return {
      recommendedAction: best,
      reasonKey: 'games.prezidan.hints.playLowest',
      reasonParams: { rank: card.rank, count: best.cardIds.length },
      highlightCardIds: playActions.flatMap((a) => a.cardIds),
    };
  }

  const passAction = legalActions.find((a) => a.type === 'pass') ?? legalActions[0]!;
  return {
    recommendedAction: passAction,
    reasonKey: 'games.prezidan.hints.passWarn',
  };
}
