import {
  getPrezidanRankStrength,
  isPrezidanBombRank,
  type PrezidanAction,
  type PrezidanView,
} from '@card-game/engine';
import type { Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createPrezidanBot(
  difficulty: BotDifficulty = 'medium',
): Bot<PrezidanView, PrezidanAction> {
  return {
    difficulty,
    chooseAction(
      view: PrezidanView,
      legalActions: readonly PrezidanAction[],
      rng: Rng,
    ): PrezidanAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Prezidan bot');
      }

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const nextRound = legalActions.find((a) => a.type === 'next_round');
      if (nextRound) return nextRound;
      const exchange = legalActions.find((a) => a.type === 'exchange_return');
      if (exchange) return exchange;

      const plays = legalActions.filter(
        (a): a is Extract<PrezidanAction, { type: 'play_set' }> => a.type === 'play_set',
      );
      if (plays.length > 0) {
        const handMap = new Map(view.data.hand.map((c) => [c.id, c]));
        const sorted = plays.slice().sort((a, b) => {
          const cardA = handMap.get(a.cardIds[0]!)!;
          const cardB = handMap.get(b.cardIds[0]!)!;
          if (difficulty === 'hard') {
            const bombA = isPrezidanBombRank(cardA.rank, view.data.config) ? 1 : 0;
            const bombB = isPrezidanBombRank(cardB.rank, view.data.config) ? 1 : 0;
            if (bombA !== bombB) return bombA - bombB;
          }
          if (view.data.pileRank === null && b.cardIds.length !== a.cardIds.length) {
            return b.cardIds.length - a.cardIds.length;
          }
          return (
            getPrezidanRankStrength(cardA.rank, view.data.config, view.data.revolutionActive) -
            getPrezidanRankStrength(cardB.rank, view.data.config, view.data.revolutionActive)
          );
        });
        return sorted[0]!;
      }

      return legalActions.find((a) => a.type === 'pass') ?? legalActions[0]!;
    },
  };
}
