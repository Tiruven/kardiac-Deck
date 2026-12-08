import type { Rank, Rng, StandardCard } from '@card-game/shared';
import { buildDeck } from '../deck.js';

export type PokerHandCategory = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type PokerHandLabel =
  | 'high_card'
  | 'one_pair'
  | 'two_pair'
  | 'three_of_a_kind'
  | 'straight'
  | 'flush'
  | 'full_house'
  | 'four_of_a_kind'
  | 'straight_flush'
  | 'royal_flush';

export interface EvaluatedPokerHand {
  readonly category: PokerHandCategory;
  readonly label: PokerHandLabel;
  readonly score: number;
  readonly tiebreakers: readonly number[];
  readonly bestFive: readonly StandardCard[];
}

const RANK_VALUE: Record<Rank, number> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export function getPokerRankValue(rank: Rank): number {
  return RANK_VALUE[rank];
}

function encodeScore(category: PokerHandCategory, tiebreakers: readonly number[]): number {
  let score = category * 16 ** 5;
  for (let i = 0; i < 5; i += 1) {
    score += (tiebreakers[i] ?? 0) * 16 ** (4 - i);
  }
  return score;
}

function getStraightHigh(sortedDescValues: readonly number[]): number | null {
  const unique = Array.from(new Set(sortedDescValues));
  if (unique.length !== 5) return null;
  if (unique[0]! - unique[4]! === 4) {
    return unique[0]!;
  }
  // Wheel straight: A-2-3-4-5 -> [14, 5, 4, 3, 2]
  if (
    unique[0] === 14 &&
    unique[1] === 5 &&
    unique[2] === 4 &&
    unique[3] === 3 &&
    unique[4] === 2
  ) {
    return 5;
  }
  return null;
}

function evaluateFiveCards(cards: readonly StandardCard[]): EvaluatedPokerHand {
  const sorted = cards
    .slice()
    .sort((a, b) => RANK_VALUE[b.rank] - RANK_VALUE[a.rank]);
  const values = sorted.map((c) => RANK_VALUE[c.rank]);
  const isFlush = sorted.every((c) => c.suit === sorted[0]!.suit);
  const straightHigh = getStraightHigh(values);

  if (isFlush && straightHigh !== null) {
    const label: PokerHandLabel = straightHigh === 14 ? 'royal_flush' : 'straight_flush';
    const tb = [straightHigh];
    return {
      category: 8,
      label,
      score: encodeScore(8, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  const counts = new Map<number, number>();
  for (const v of values) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  if (groups[0]![1] === 4) {
    const tb = [groups[0]![0], groups[1]![0]];
    return {
      category: 7,
      label: 'four_of_a_kind',
      score: encodeScore(7, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (groups[0]![1] === 3 && groups[1]![1] === 2) {
    const tb = [groups[0]![0], groups[1]![0]];
    return {
      category: 6,
      label: 'full_house',
      score: encodeScore(6, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (isFlush) {
    return {
      category: 5,
      label: 'flush',
      score: encodeScore(5, values),
      tiebreakers: values,
      bestFive: sorted,
    };
  }

  if (straightHigh !== null) {
    const tb = [straightHigh];
    return {
      category: 4,
      label: 'straight',
      score: encodeScore(4, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (groups[0]![1] === 3) {
    const tb = [groups[0]![0], groups[1]![0], groups[2]![0]];
    return {
      category: 3,
      label: 'three_of_a_kind',
      score: encodeScore(3, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (groups[0]![1] === 2 && groups[1]![1] === 2) {
    const tb = [groups[0]![0], groups[1]![0], groups[2]![0]];
    return {
      category: 2,
      label: 'two_pair',
      score: encodeScore(2, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (groups[0]![1] === 2) {
    const tb = [groups[0]![0], groups[1]![0], groups[2]![0], groups[3]![0]];
    return {
      category: 1,
      label: 'one_pair',
      score: encodeScore(1, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  return {
    category: 0,
    label: 'high_card',
    score: encodeScore(0, values),
    tiebreakers: values,
    bestFive: sorted,
  };
}

export function evaluatePokerHand(cards: readonly StandardCard[]): EvaluatedPokerHand {
  if (cards.length < 5) {
    // Preflop / partial hand summary
    const sorted = cards
      .slice()
      .sort((a, b) => RANK_VALUE[b.rank] - RANK_VALUE[a.rank]);
    const isPair =
      sorted.length === 2 && RANK_VALUE[sorted[0]!.rank] === RANK_VALUE[sorted[1]!.rank];
    const tb = sorted.map((c) => RANK_VALUE[c.rank]);
    const cat: PokerHandCategory = isPair ? 1 : 0;
    return {
      category: cat,
      label: isPair ? 'one_pair' : 'high_card',
      score: encodeScore(cat, tb),
      tiebreakers: tb,
      bestFive: sorted,
    };
  }

  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best: EvaluatedPokerHand | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a += 1) {
    for (let b = a + 1; b < n - 3; b += 1) {
      for (let c = b + 1; c < n - 2; c += 1) {
        for (let d = c + 1; d < n - 1; d += 1) {
          for (let e = d + 1; e < n; e += 1) {
            const candidate = evaluateFiveCards([
              cards[a]!,
              cards[b]!,
              cards[c]!,
              cards[d]!,
              cards[e]!,
            ]);
            if (!best || candidate.score > best.score) {
              best = candidate;
            }
          }
        }
      }
    }
  }
  return best!;
}

const STANDARD_52_DECK: readonly StandardCard[] = buildDeck({
  decks: 1,
  jokersPerDeck: 0,
}) as StandardCard[];

export function countPokerOuts(
  holeCards: readonly StandardCard[],
  communityCards: readonly StandardCard[],
): number {
  if (holeCards.length < 2 || communityCards.length < 3 || communityCards.length >= 5) {
    return 0;
  }
  const current = evaluatePokerHand([...holeCards, ...communityCards]);
  const usedIds = new Set([...holeCards, ...communityCards].map((c) => c.id));
  let outs = 0;

  for (const card of STANDARD_52_DECK) {
    if (usedIds.has(card.id)) continue;
    const nextEval = evaluatePokerHand([...holeCards, ...communityCards, card]);
    if (nextEval.category > current.category) {
      outs += 1;
    }
  }
  return outs;
}

export function estimateHoldemEquity(
  holeCards: readonly StandardCard[],
  communityCards: readonly StandardCard[],
  opponentCount: number,
  rng: Rng,
  samples = 50,
): number {
  if (holeCards.length < 2 || opponentCount <= 0) {
    return 1;
  }
  const usedIds = new Set([...holeCards, ...communityCards].map((c) => c.id));
  const remaining = STANDARD_52_DECK.filter((c) => !usedIds.has(c.id));
  const neededBoard = 5 - communityCards.length;
  const oppCardsNeeded = opponentCount * 2;
  if (remaining.length < neededBoard + oppCardsNeeded) {
    return 0.5;
  }

  let equitySum = 0;
  for (let s = 0; s < samples; s += 1) {
    const shuffled = rng.shuffle(remaining);
    const board = [...communityCards, ...shuffled.slice(0, neededBoard)];
    const myEval = evaluatePokerHand([...holeCards, ...board]);

    let bestOppScore = -1;
    let tiedCount = 1;
    let lost = false;
    let cursor = neededBoard;

    for (let o = 0; o < opponentCount; o += 1) {
      const oppHole = [shuffled[cursor]!, shuffled[cursor + 1]!];
      cursor += 2;
      const oppEval = evaluatePokerHand([...oppHole, ...board]);
      if (oppEval.score > myEval.score) {
        lost = true;
        break;
      }
      if (oppEval.score === myEval.score) {
        tiedCount += 1;
      }
      if (oppEval.score > bestOppScore) {
        bestOppScore = oppEval.score;
      }
    }

    if (!lost) {
      equitySum += 1 / tiedCount;
    }
  }

  return Number((equitySum / samples).toFixed(3));
}
