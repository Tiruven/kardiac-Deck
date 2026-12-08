import {
  evaluateBlackjackHand,
  type BlackjackAction,
  type BlackjackView,
} from '@card-game/engine';
import { getBlackjackBasicStrategyDecision } from '@card-game/hints';
import type { Card, Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

function hiLoValue(card: Card): number {
  if (card.kind === 'joker') {
    return -1;
  }
  if (card.rank === 'A' || card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') {
    return -1;
  }
  const num = Number(card.rank);
  if (num >= 2 && num <= 6) {
    return 1;
  }
  return 0;
}

function computeTrueCount(view: BlackjackView): number {
  let running = 0;
  for (const c of view.data.discardPile) {
    running += hiLoValue(c);
  }
  for (const c of view.data.dealerHand) {
    if (!('hidden' in c)) {
      running += hiLoValue(c);
    }
  }
  for (const p of view.data.players) {
    const seat = view.data.seats[p];
    if (!seat) continue;
    for (const h of seat.hands) {
      for (const c of h.cards) {
        running += hiLoValue(c);
      }
    }
  }
  const decksRemaining = Math.max(0.5, view.data.shoeCount / 52);
  return running / decksRemaining;
}

export function createBlackjackBot(
  difficulty: BotDifficulty = 'medium',
): Bot<BlackjackView, BlackjackAction> {
  return {
    difficulty,
    chooseAction(
      view: BlackjackView,
      legalActions: readonly BlackjackAction[],
      rng: Rng,
    ): BlackjackAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Blackjack bot');
      }

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      if (view.phase === 'betting') {
        if (difficulty === 'hard') {
          const tc = computeTrueCount(view);
          if (tc >= 2) {
            return legalActions[Math.min(legalActions.length - 1, 1)]!;
          }
        }
        return legalActions[0]!;
      }

      if (view.phase === 'insurance') {
        if (difficulty === 'hard' && computeTrueCount(view) >= 3) {
          return legalActions.find((a) => a.type === 'take_insurance') ?? legalActions[0]!;
        }
        return legalActions.find((a) => a.type === 'decline_insurance') ?? legalActions[0]!;
      }

      if (view.phase === 'round_over') {
        return legalActions[0]!;
      }

      const seat = view.data.seats[view.viewer];
      const hand = seat?.hands[view.data.activeHandIndex];
      const dealerUp = view.data.dealerHand[0];
      if (!hand || !dealerUp || 'hidden' in dealerUp) {
        return legalActions[0]!;
      }

      if (difficulty === 'medium') {
        const evalHand = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
        if (evalHand.total < 17) {
          return legalActions.find((a) => a.type === 'hit') ?? legalActions[0]!;
        }
        return legalActions.find((a) => a.type === 'stand') ?? legalActions[0]!;
      }

      const decision = getBlackjackBasicStrategyDecision(hand.cards, dealerUp, {
        dealerSoft17: view.data.config.dealerSoft17,
        canDouble: legalActions.some((a) => a.type === 'double'),
        canSplit: legalActions.some((a) => a.type === 'split'),
        canSurrender: legalActions.some((a) => a.type === 'surrender'),
        doubleAfterSplit: view.data.config.allowDoubleAfterSplit,
      });

      return (
        legalActions.find((a) => a.type === decision) ??
        legalActions.find((a) => a.type === 'stand') ??
        legalActions[0]!
      );
    },
  };
}
