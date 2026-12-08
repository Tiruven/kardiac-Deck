import { describe, expect, it } from 'vitest';
import type { JokerCard, StandardCard } from '@card-game/shared';
import {
  canLayOffCard,
  computeMeldPoints,
  findPossibleMelds,
  findPossiblePairs,
  isPureRun,
  isValidRun,
  isValidSet,
} from '../index.js';

function c(suit: StandardCard['suit'], rank: StandardCard['rank'], deckIndex = 0): StandardCard {
  return { id: `d${deckIndex}-${suit}-${rank}`, kind: 'standard', deckIndex, suit, rank };
}

function joker(idx = 0): JokerCard {
  return { id: `d0-joker-${idx}`, kind: 'joker', deckIndex: 0, color: 'red', jokerIndex: idx };
}

describe('Shared matching-melding module', () => {
  it('validates sets with distinct suits and optional jokers', () => {
    expect(isValidSet([c('spades', '7'), c('hearts', '7'), c('clubs', '7')])).toBe(true);
    expect(isValidSet([c('spades', '7'), c('spades', '7', 1), c('clubs', '7')])).toBe(false);
    expect(isValidSet([c('spades', '7'), c('hearts', '7'), joker(0)], { allowJokers: true })).toBe(true);
    expect(isValidSet([c('spades', '7'), c('hearts', '7'), joker(0)], { allowJokers: false })).toBe(false);
  });

  it('validates runs with Ace low, Ace high, wrap-around off/on, and pure sequences', () => {
    expect(isValidRun([c('hearts', 'A'), c('hearts', '2'), c('hearts', '3')], { aceMode: 'low' })).toBe(true);
    expect(isValidRun([c('hearts', 'Q'), c('hearts', 'K'), c('hearts', 'A')], { aceMode: 'high' })).toBe(true);
    expect(isValidRun([c('hearts', 'K'), c('hearts', 'A'), c('hearts', '2')], { allowWrapAround: false })).toBe(false);
    expect(isValidRun([c('hearts', 'K'), c('hearts', 'A'), c('hearts', '2')], { allowWrapAround: true })).toBe(true);

    const impure = [c('clubs', '4'), joker(0), c('clubs', '6')];
    expect(isValidRun(impure, { allowJokers: true })).toBe(true);
    expect(isPureRun(impure)).toBe(false);
    expect(isPureRun([c('clubs', '4'), c('clubs', '5'), c('clubs', '6')])).toBe(true);
  });

  it('finds pairs under rank_only and rank_and_color, finds melds, and supports layoff + points', () => {
    const hand = [
      c('spades', 'Q'),
      c('hearts', 'Q'),
      c('diamonds', 'Q'),
      c('clubs', '9'),
      c('clubs', '10'),
      c('clubs', 'J'),
    ];
    expect(findPossiblePairs(hand, 'rank_only')).toHaveLength(3);
    expect(findPossiblePairs(hand, 'rank_and_color')).toHaveLength(1); // only Q hearts + Q diamonds

    const melds = findPossibleMelds(hand);
    expect(melds.some((m) => m.kind === 'set')).toBe(true);
    expect(melds.some((m) => m.kind === 'run')).toBe(true);

    const clubRun = {
      id: 'm1',
      owner: 'p1',
      kind: 'run' as const,
      cards: [c('clubs', '9'), c('clubs', '10'), c('clubs', 'J')],
    };
    expect(canLayOffCard(c('clubs', 'Q'), clubRun)).toBe(true);
    expect(canLayOffCard(c('spades', 'Q'), clubRun)).toBe(false);
    expect(computeMeldPoints([c('spades', 'A'), c('hearts', 'K'), c('clubs', '5')], 11)).toBe(26);
  });
});
