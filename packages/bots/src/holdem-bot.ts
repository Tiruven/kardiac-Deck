import {
  estimateHoldemEquity,
  type HoldemAction,
  type HoldemView,
} from '@card-game/engine';
import type { Rng, StandardCard } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createHoldemBot(
  difficulty: BotDifficulty = 'medium',
): Bot<HoldemView, HoldemAction> {
  return {
    difficulty,
    chooseAction(
      view: HoldemView,
      legalActions: readonly HoldemAction[],
      rng: Rng,
    ): HoldemAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Holdem bot');
      }

      const nextHand = legalActions.find((a) => a.type === 'next_hand');
      if (nextHand) return nextHand;

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const checkAction = legalActions.find((a) => a.type === 'check');
      const callAction = legalActions.find((a) => a.type === 'call');
      const foldAction = legalActions.find((a) => a.type === 'fold');
      const raiseAction = legalActions.find((a) => a.type === 'raise');

      if (difficulty === 'medium') {
        const cat = view.data.myBestHand?.category ?? 0;
        if (cat >= 2 && raiseAction && rng.next() < 0.65) return raiseAction;
        if (cat >= 1) return callAction ?? checkAction ?? legalActions[0]!;
        return checkAction ?? (rng.next() < 0.5 ? callAction : foldAction) ?? legalActions[0]!;
      }

      const seat = view.data.seats[view.viewer];
      const hole = (seat?.holeCards ?? []).filter(
        (c): c is StandardCard => !('hidden' in c),
      );
      const activeOpp = Math.max(
        1,
        view.data.players.filter(
          (p) => p !== view.viewer && !view.data.seats[p]?.folded && !view.data.seats[p]?.eliminated,
        ).length,
      );
      const equity = estimateHoldemEquity(hole, view.data.communityCards, activeOpp, rng, 6);
      const toCall = Math.max(0, view.data.currentBet - (seat?.currentBet ?? 0));
      const potOdds = toCall > 0 ? toCall / Math.max(1, view.data.pot + toCall) : 0;

      if (equity >= 0.62 && raiseAction) return raiseAction;
      if (equity >= potOdds) return callAction ?? checkAction ?? legalActions[0]!;
      return checkAction ?? foldAction ?? legalActions[0]!;
    },
  };
}
