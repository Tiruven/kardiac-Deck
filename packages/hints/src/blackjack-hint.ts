import {
  evaluateBlackjackHand,
  getBlackjackCardValue,
  type BlackjackAction,
  type BlackjackView,
} from '@card-game/engine';
import type { Card } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export type BasicStrategyPlay = 'hit' | 'stand' | 'double' | 'split' | 'surrender';

export interface BasicStrategyOptions {
  readonly dealerSoft17: 'stand' | 'hit';
  readonly canDouble: boolean;
  readonly canSplit: boolean;
  readonly canSurrender: boolean;
  readonly doubleAfterSplit?: boolean;
}

// Dealer upcard value mapped to column index: 2..10 -> 0..8, Ace(11) -> 9
function upcardCol(dealerUpcard: Card): number {
  const v = getBlackjackCardValue(dealerUpcard);
  return v - 2; // 2->0 ... 10->8, 11(A)->9
}

// Published 6-deck S17 DAS Basic Strategy tables (columns: 2, 3, 4, 5, 6, 7, 8, 9, 10, A)
const PAIR_TABLE: Record<number, readonly ('Y' | 'N' | 'D')[]> = {
  // 2,2 - 3,3: split vs 2-7 (with DAS)
  2: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N'],
  3: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N'],
  // 4,4: split vs 5-6 with DAS
  4: ['N', 'N', 'N', 'Y', 'Y', 'N', 'N', 'N', 'N', 'N'],
  // 5,5: never split (treat as hard 10)
  5: ['N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N'],
  // 6,6: split vs 2-6
  6: ['Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N', 'N'],
  // 7,7: split vs 2-7
  7: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'N', 'N', 'N', 'N'],
  // 8,8: always split
  8: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y'],
  // 9,9: split vs 2-6, 8-9; stand vs 7, 10, A
  9: ['Y', 'Y', 'Y', 'Y', 'Y', 'N', 'Y', 'Y', 'N', 'N'],
  // 10,10: never split
  10: ['N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N', 'N'],
  // A,A: always split
  11: ['Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y', 'Y'],
};

// Soft totals 13..21 (rows A+2 .. A+10)
const SOFT_TABLE: Record<number, readonly ('H' | 'S' | 'D' | 'Ds')[]> = {
  13: ['H', 'H', 'H', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  14: ['H', 'H', 'H', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  15: ['H', 'H', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  16: ['H', 'H', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  17: ['H', 'D', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  18: ['S', 'Ds', 'Ds', 'Ds', 'Ds', 'S', 'S', 'H', 'H', 'H'],
  19: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
  20: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
  21: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
};

// Hard totals 8..17
const HARD_TABLE: Record<number, readonly ('H' | 'S' | 'D')[]> = {
  8: ['H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H', 'H'],
  9: ['H', 'D', 'D', 'D', 'D', 'H', 'H', 'H', 'H', 'H'],
  10: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H', 'H'],
  11: ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'D', 'H'],
  12: ['H', 'H', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  13: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  14: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  15: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  16: ['S', 'S', 'S', 'S', 'S', 'H', 'H', 'H', 'H', 'H'],
  17: ['S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S', 'S'],
};

export function getBlackjackBasicStrategyDecision(
  playerCards: readonly Card[],
  dealerUpcard: Card,
  opts: BasicStrategyOptions,
): BasicStrategyPlay {
  const evalHand = evaluateBlackjackHand(playerCards);
  const col = upcardCol(dealerUpcard);
  const dealerVal = getBlackjackCardValue(dealerUpcard);

  // 1. Surrender check (late surrender)
  if (opts.canSurrender && !evalHand.isSoft) {
    if (evalHand.total === 16 && (dealerVal === 9 || dealerVal === 10 || dealerVal === 11)) {
      return 'surrender';
    }
    if (evalHand.total === 15 && dealerVal === 10) {
      return 'surrender';
    }
    if (opts.dealerSoft17 === 'hit' && dealerVal === 11 && (evalHand.total === 15 || evalHand.total === 17)) {
      return 'surrender';
    }
  }

  // 2. Pair splitting
  if (opts.canSplit && evalHand.isPair && evalHand.pairRankValue !== null) {
    const row = PAIR_TABLE[evalHand.pairRankValue];
    if (row) {
      const code = row[col];
      if (code === 'Y') {
        return 'split';
      }
    }
  }

  // 3. Soft totals
  if (evalHand.isSoft) {
    const total = Math.min(21, Math.max(13, evalHand.total));
    if (opts.dealerSoft17 === 'hit') {
      if (total === 18 && dealerVal === 2) {
        return opts.canDouble ? 'double' : 'stand';
      }
      if (total === 19 && dealerVal === 6) {
        return opts.canDouble ? 'double' : 'stand';
      }
    }
    const row = SOFT_TABLE[total]!;
    const code = row[col]!;
    if (code === 'D') {
      return opts.canDouble ? 'double' : 'hit';
    }
    if (code === 'Ds') {
      return opts.canDouble ? 'double' : 'stand';
    }
    return code === 'S' ? 'stand' : 'hit';
  }

  // 4. Hard totals
  if (evalHand.total <= 7) {
    return 'hit';
  }
  if (evalHand.total >= 17) {
    return 'stand';
  }
  if (opts.dealerSoft17 === 'hit' && evalHand.total === 11 && dealerVal === 11) {
    return opts.canDouble ? 'double' : 'hit';
  }
  const row = HARD_TABLE[evalHand.total]!;
  const code = row[col]!;
  if (code === 'D') {
    return opts.canDouble ? 'double' : 'hit';
  }
  return code === 'S' ? 'stand' : 'hit';
}

export function getBlackjackHint(
  view: BlackjackView,
  legalActions: readonly BlackjackAction[],
  level: HintLevel,
): Hint<BlackjackAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  if (view.phase === 'betting') {
    const minBetAction = legalActions[0]!;
    return {
      recommendedAction: minBetAction,
      reasonKey:
        level === 'full'
          ? 'games.blackjack.hints.betFull'
          : 'games.blackjack.hints.betBasic',
      reasonParams:
        minBetAction.type === 'place_bet' ? { amount: minBetAction.amount } : undefined,
    };
  }

  if (view.phase === 'insurance') {
    const decline =
      legalActions.find((a) => a.type === 'decline_insurance') ?? legalActions[0]!;
    return {
      recommendedAction: decline,
      reasonKey: 'games.blackjack.hints.declineInsurance',
    };
  }

  if (view.phase === 'round_over') {
    return {
      recommendedAction: legalActions[0]!,
      reasonKey: 'games.blackjack.hints.nextRound',
    };
  }

  const seat = view.data.seats[view.viewer];
  const hand = seat?.hands[view.data.activeHandIndex];
  const dealerUp = view.data.dealerHand[0];
  if (!hand || !dealerUp || 'hidden' in dealerUp) {
    return {
      recommendedAction: legalActions[0]!,
      reasonKey: 'games.blackjack.hints.standDefault',
    };
  }

  const canDouble = legalActions.some((a) => a.type === 'double');
  const canSplit = legalActions.some((a) => a.type === 'split');
  const canSurrender = legalActions.some((a) => a.type === 'surrender');

  const play = getBlackjackBasicStrategyDecision(hand.cards, dealerUp, {
    dealerSoft17: view.data.config.dealerSoft17,
    canDouble,
    canSplit,
    canSurrender,
    doubleAfterSplit: view.data.config.allowDoubleAfterSplit,
  });

  const matched =
    legalActions.find((a) => a.type === play) ??
    legalActions.find((a) => a.type === 'stand') ??
    legalActions[0]!;

  const evalHand = evaluateBlackjackHand(hand.cards, hand.isFromSplit);
  const dealerRank = dealerUp.kind === 'joker' ? '10' : dealerUp.rank;

  return {
    recommendedAction: matched,
    reasonKey:
      level === 'full'
        ? `games.blackjack.hints.${matched.type}Full`
        : `games.blackjack.hints.${matched.type}Basic`,
    reasonParams: {
      total: evalHand.total,
      dealer: dealerRank,
    },
    highlightCardIds: hand.cards.map((c) => c.id),
  };
}
