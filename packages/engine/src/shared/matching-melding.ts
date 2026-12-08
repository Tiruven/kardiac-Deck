import type { Card, PlayerId, Rank, Suit } from '@card-game/shared';

export type MeldKind = 'set' | 'run';

export interface Meld {
  readonly id: string;
  readonly owner: PlayerId;
  readonly kind: MeldKind;
  readonly cards: readonly Card[];
}

export type AceRunMode = 'both' | 'low' | 'high';
export type PairRule = 'rank_only' | 'rank_and_color';

export interface MeldOptions {
  readonly allowJokers?: boolean;
  readonly maxJokers?: number;
  readonly aceMode?: AceRunMode;
  readonly allowWrapAround?: boolean;
  readonly allowDuplicateSuits?: boolean;
}

const RANK_INDEX_ACE_LOW: Record<Rank, number> = {
  A: 1,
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
};

const RANK_INDEX_ACE_HIGH: Record<Rank, number> = {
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

function suitColor(suit: Suit): 'red' | 'black' {
  return suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black';
}

export function isValidSet(cards: readonly Card[], options: MeldOptions = {}): boolean {
  if (cards.length < 3 || cards.length > 4) return false;
  const allowJokers = options.allowJokers ?? true;
  const maxJokers = options.maxJokers ?? cards.length - 1;
  const allowDuplicateSuits = options.allowDuplicateSuits ?? false;

  const naturals = cards.filter((c) => c.kind === 'standard');
  const jokerCount = cards.length - naturals.length;

  if (jokerCount > 0 && !allowJokers) return false;
  if (jokerCount > maxJokers) return false;
  if (naturals.length === 0) return false;

  const targetRank = naturals[0]!.rank;
  const suitsSeen = new Set<Suit>();
  for (const card of naturals) {
    if (card.rank !== targetRank) return false;
    if (!allowDuplicateSuits && suitsSeen.has(card.suit)) return false;
    suitsSeen.add(card.suit);
  }
  return true;
}

function checkOrderedRunValues(
  values: readonly number[],
  jokerCount: number,
  maxRankVal: number,
  minRankVal: number,
): boolean {
  const uniqueSorted = [...values].sort((a, b) => a - b);
  for (let i = 1; i < uniqueSorted.length; i += 1) {
    if (uniqueSorted[i] === uniqueSorted[i - 1]) {
      return false;
    }
  }
  const span = uniqueSorted[uniqueSorted.length - 1]! - uniqueSorted[0]! + 1;
  const totalLen = values.length + jokerCount;
  if (span > totalLen) return false;
  const gapsNeeded = span - values.length;
  if (gapsNeeded > jokerCount) return false;
  const extraJokers = jokerCount - gapsNeeded;
  // Extra jokers can extend left or right within [minRankVal, maxRankVal]
  const roomLeft = uniqueSorted[0]! - minRankVal;
  const roomRight = maxRankVal - uniqueSorted[uniqueSorted.length - 1]!;
  return extraJokers <= roomLeft + roomRight;
}

function checkWrapAroundRun(values: readonly number[], jokerCount: number): boolean {
  const totalLen = values.length + jokerCount;
  if (totalLen > 13 || totalLen < 3) return false;
  const valueSet = new Set(values);
  if (valueSet.size !== values.length) return false;

  // Slide a window of size totalLen across cyclic ranks 1..13
  for (let start = 1; start <= 13; start += 1) {
    const windowSet = new Set<number>();
    for (let offset = 0; offset < totalLen; offset += 1) {
      windowSet.add(((start - 1 + offset) % 13) + 1);
    }
    let allFit = true;
    for (const v of valueSet) {
      if (!windowSet.has(v)) {
        allFit = false;
        break;
      }
    }
    if (allFit) return true;
  }
  return false;
}

export function isValidRun(cards: readonly Card[], options: MeldOptions = {}): boolean {
  if (cards.length < 3) return false;
  const allowJokers = options.allowJokers ?? true;
  const maxJokers = options.maxJokers ?? cards.length - 1;
  const aceMode = options.aceMode ?? 'both';
  const allowWrapAround = options.allowWrapAround ?? false;

  const naturals = cards.filter((c) => c.kind === 'standard');
  const jokerCount = cards.length - naturals.length;

  if (jokerCount > 0 && !allowJokers) return false;
  if (jokerCount > maxJokers) return false;
  if (naturals.length === 0) return false;

  const targetSuit = naturals[0]!.suit;
  if (naturals.some((c) => c.suit !== targetSuit)) return false;

  if (allowWrapAround) {
    const lowVals = naturals.map((c) => RANK_INDEX_ACE_LOW[c.rank]);
    if (checkWrapAroundRun(lowVals, jokerCount)) return true;
  }

  if (aceMode === 'low' || aceMode === 'both') {
    const lowVals = naturals.map((c) => RANK_INDEX_ACE_LOW[c.rank]);
    if (checkOrderedRunValues(lowVals, jokerCount, 13, 1)) return true;
  }
  if (aceMode === 'high' || aceMode === 'both') {
    const highVals = naturals.map((c) => RANK_INDEX_ACE_HIGH[c.rank]);
    if (checkOrderedRunValues(highVals, jokerCount, 14, 2)) return true;
  }
  return false;
}

export function isPureRun(cards: readonly Card[], options: MeldOptions = {}): boolean {
  if (cards.some((c) => c.kind === 'joker')) return false;
  return isValidRun(cards, { ...options, allowJokers: false });
}

export function findPossiblePairs(
  hand: readonly Card[],
  pairRule: PairRule = 'rank_only',
): Array<[Card, Card]> {
  const pairs: Array<[Card, Card]> = [];
  for (let i = 0; i < hand.length; i += 1) {
    const a = hand[i]!;
    for (let j = i + 1; j < hand.length; j += 1) {
      const b = hand[j]!;
      if (a.kind === 'joker' && b.kind === 'joker') {
        pairs.push([a, b]);
      } else if (a.kind === 'standard' && b.kind === 'standard' && a.rank === b.rank) {
        if (pairRule === 'rank_only' || suitColor(a.suit) === suitColor(b.suit)) {
          pairs.push([a, b]);
        }
      }
    }
  }
  return pairs;
}

export function findPossibleMelds(
  hand: readonly Card[],
  options: MeldOptions = {},
): Array<{ kind: MeldKind; cards: Card[] }> {
  const results: Array<{ kind: MeldKind; cards: Card[] }> = [];
  const jokers = hand.filter((c) => c.kind === 'joker');
  const naturals = hand.filter((c) => c.kind === 'standard');
  const allowJokers = options.allowJokers ?? true;
  const maxJokers = allowJokers ? Math.min(options.maxJokers ?? 2, jokers.length) : 0;

  // 1. Candidate sets by rank
  const byRank = new Map<Rank, Card[]>();
  for (const c of naturals) {
    const list = byRank.get(c.rank) ?? [];
    list.push(c);
    byRank.set(c.rank, list);
  }
  for (const group of byRank.values()) {
    const uniqueBySuit: Card[] = [];
    const seenSuits = new Set<Suit>();
    for (const c of group) {
      if (c.kind === 'standard' && (!seenSuits.has(c.suit) || options.allowDuplicateSuits)) {
        seenSuits.add(c.suit);
        uniqueBySuit.push(c);
      }
    }
    if (uniqueBySuit.length >= 3) {
      results.push({ kind: 'set', cards: uniqueBySuit.slice(0, 4) });
    }
    if (uniqueBySuit.length === 2 && maxJokers >= 1) {
      const candidate = [uniqueBySuit[0]!, uniqueBySuit[1]!, jokers[0]!];
      if (isValidSet(candidate, options)) {
        results.push({ kind: 'set', cards: candidate });
      }
    }
  }

  // 2. Candidate runs by suit
  const bySuit = new Map<Suit, Card[]>();
  for (const c of naturals) {
    if (c.kind !== 'standard') continue;
    const list = bySuit.get(c.suit) ?? [];
    list.push(c);
    bySuit.set(c.suit, list);
  }
  for (const suitCards of bySuit.values()) {
    const aceMode = options.aceMode ?? 'both';
    const orderModes: Array<'low' | 'high'> =
      aceMode === 'both' ? ['low', 'high'] : [aceMode];

    for (const mode of orderModes) {
      const mapFn = mode === 'low' ? RANK_INDEX_ACE_LOW : RANK_INDEX_ACE_HIGH;
      const dedup = new Map<number, Card>();
      for (const c of suitCards) {
        if (c.kind === 'standard') {
          const val = mapFn[c.rank];
          if (!dedup.has(val)) dedup.set(val, c);
        }
      }
      const sorted = [...dedup.entries()].sort((a, b) => a[0] - b[0]);
      // Pure consecutive runs of length >= 3
      let run: Card[] = [];
      let prevVal = -999;
      for (const [val, card] of sorted) {
        if (val === prevVal + 1) {
          run.push(card);
        } else {
          if (run.length >= 3) results.push({ kind: 'run', cards: [...run] });
          run = [card];
        }
        prevVal = val;
      }
      if (run.length >= 3) results.push({ kind: 'run', cards: [...run] });

      // 1-joker-assisted 3-card runs
      if (maxJokers >= 1 && sorted.length >= 2) {
        for (let i = 0; i < sorted.length - 1; i += 1) {
          const [v1, c1] = sorted[i]!;
          const [v2, c2] = sorted[i + 1]!;
          if (v2 - v1 === 1 || v2 - v1 === 2) {
            const candidate = [c1, c2, jokers[0]!];
            if (isValidRun(candidate, options)) {
              results.push({ kind: 'run', cards: candidate });
            }
          }
        }
      }
    }
  }

  // Deduplicate identical card-id sets
  const seenKeys = new Set<string>();
  return results.filter((item) => {
    const key = `${item.kind}:${item.cards
      .map((c) => c.id)
      .sort()
      .join(',')}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });
}

export function canLayOffCard(
  card: Card,
  meld: Meld,
  options: MeldOptions = {},
): boolean {
  const nextCards = [...meld.cards, card];
  return meld.kind === 'set'
    ? isValidSet(nextCards, options)
    : isValidRun(nextCards, options);
}

export function computeCardPoints(
  card: Card,
  acePoints: 1 | 11 = 11,
  jokerPoints = 20,
): number {
  if (card.kind === 'joker') return jokerPoints;
  if (card.rank === 'A') return acePoints;
  if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J' || card.rank === '10') {
    return 10;
  }
  return Number(card.rank);
}

export function computeMeldPoints(
  cards: readonly Card[],
  acePoints: 1 | 11 = 11,
  jokerPoints = 20,
): number {
  return cards.reduce((sum, card) => sum + computeCardPoints(card, acePoints, jokerPoints), 0);
}
