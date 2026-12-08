import { describe, expect, it } from 'vitest';
import type { StandardCard } from '@card-game/shared';
import {
  computeSidePots,
  countPokerOuts,
  evaluatePokerHand,
  type HoldemSeat,
} from '../index.js';

function c(rank: StandardCard['rank'], suit: StandardCard['suit']): StandardCard {
  return { id: `d0-${suit}-${rank}`, kind: 'standard', deckIndex: 0, suit, rank };
}

describe('evaluatePokerHand', () => {
  it('ranks all 10 standard poker hand categories in strict ascending order', () => {
    const highCard = evaluatePokerHand([
      c('A', 'spades'),
      c('K', 'hearts'),
      c('9', 'diamonds'),
      c('6', 'clubs'),
      c('2', 'spades'),
    ]);
    const onePair = evaluatePokerHand([
      c('J', 'spades'),
      c('J', 'hearts'),
      c('9', 'diamonds'),
      c('6', 'clubs'),
      c('2', 'spades'),
    ]);
    const twoPair = evaluatePokerHand([
      c('K', 'spades'),
      c('K', 'hearts'),
      c('5', 'diamonds'),
      c('5', 'clubs'),
      c('2', 'spades'),
    ]);
    const trips = evaluatePokerHand([
      c('Q', 'spades'),
      c('Q', 'hearts'),
      c('Q', 'diamonds'),
      c('8', 'clubs'),
      c('3', 'spades'),
    ]);
    const wheel = evaluatePokerHand([
      c('A', 'spades'),
      c('2', 'hearts'),
      c('3', 'diamonds'),
      c('4', 'clubs'),
      c('5', 'spades'),
    ]);
    const broadway = evaluatePokerHand([
      c('10', 'spades'),
      c('J', 'hearts'),
      c('Q', 'diamonds'),
      c('K', 'clubs'),
      c('A', 'spades'),
    ]);
    const flush = evaluatePokerHand([
      c('A', 'hearts'),
      c('J', 'hearts'),
      c('8', 'hearts'),
      c('5', 'hearts'),
      c('2', 'hearts'),
    ]);
    const fullHouse = evaluatePokerHand([
      c('9', 'spades'),
      c('9', 'hearts'),
      c('9', 'diamonds'),
      c('4', 'clubs'),
      c('4', 'spades'),
    ]);
    const quads = evaluatePokerHand([
      c('7', 'spades'),
      c('7', 'hearts'),
      c('7', 'diamonds'),
      c('7', 'clubs'),
      c('A', 'spades'),
    ]);
    const straightFlush = evaluatePokerHand([
      c('9', 'clubs'),
      c('8', 'clubs'),
      c('7', 'clubs'),
      c('6', 'clubs'),
      c('5', 'clubs'),
    ]);
    const royalFlush = evaluatePokerHand([
      c('A', 'diamonds'),
      c('K', 'diamonds'),
      c('Q', 'diamonds'),
      c('J', 'diamonds'),
      c('10', 'diamonds'),
    ]);

    expect(highCard.label).toBe('high_card');
    expect(onePair.label).toBe('one_pair');
    expect(twoPair.label).toBe('two_pair');
    expect(trips.label).toBe('three_of_a_kind');
    expect(wheel.label).toBe('straight');
    expect(broadway.label).toBe('straight');
    expect(flush.label).toBe('flush');
    expect(fullHouse.label).toBe('full_house');
    expect(quads.label).toBe('four_of_a_kind');
    expect(straightFlush.label).toBe('straight_flush');
    expect(royalFlush.label).toBe('royal_flush');

    const ordered = [
      highCard,
      onePair,
      twoPair,
      trips,
      wheel,
      broadway,
      flush,
      fullHouse,
      quads,
      straightFlush,
      royalFlush,
    ];
    for (let i = 1; i < ordered.length; i += 1) {
      expect(ordered[i]!.score).toBeGreaterThan(ordered[i - 1]!.score);
    }
  });

  it('resolves kicker ties and exact 7-card ties accurately', () => {
    const pairAceKing = evaluatePokerHand([
      c('A', 'spades'),
      c('A', 'hearts'),
      c('K', 'diamonds'),
      c('7', 'clubs'),
      c('2', 'spades'),
    ]);
    const pairAceQueen = evaluatePokerHand([
      c('A', 'clubs'),
      c('A', 'diamonds'),
      c('Q', 'spades'),
      c('7', 'hearts'),
      c('2', 'clubs'),
    ]);
    expect(pairAceKing.score).toBeGreaterThan(pairAceQueen.score);

    // 7-card board plays the board straight identically for both players
    const board = [
      c('10', 'spades'),
      c('J', 'hearts'),
      c('Q', 'diamonds'),
      c('K', 'clubs'),
      c('A', 'spades'),
    ];
    const p1 = evaluatePokerHand([c('2', 'clubs'), c('3', 'hearts'), ...board]);
    const p2 = evaluatePokerHand([c('4', 'diamonds'), c('6', 'spades'), ...board]);
    expect(p1.score).toBe(p2.score);
    expect(p1.label).toBe('straight');
  });

  it('counts flush outs on flop and computes side pots cleanly', () => {
    const outs = countPokerOuts(
      [c('A', 'hearts'), c('K', 'hearts')],
      [c('9', 'hearts'), c('4', 'hearts'), c('2', 'clubs')],
    );
    expect(outs).toBeGreaterThanOrEqual(9); // 9 remaining hearts

    const seats: Record<string, HoldemSeat> = {
      p1: {
        player: 'p1',
        chips: 0,
        holeCards: [],
        currentBet: 0,
        totalContribution: 100,
        folded: false,
        allIn: true,
        actedThisStreet: true,
        eliminated: false,
      },
      p2: {
        player: 'p2',
        chips: 0,
        holeCards: [],
        currentBet: 0,
        totalContribution: 300,
        folded: false,
        allIn: true,
        actedThisStreet: true,
        eliminated: false,
      },
      p3: {
        player: 'p3',
        chips: 500,
        holeCards: [],
        currentBet: 0,
        totalContribution: 300,
        folded: true,
        allIn: false,
        actedThisStreet: true,
        eliminated: false,
      },
    };
    const pots = computeSidePots(['p1', 'p2', 'p3'], seats);
    expect(pots).toEqual([
      { amount: 300, eligiblePlayers: ['p1', 'p2'] },
      { amount: 400, eligiblePlayers: ['p2'] },
    ]);
  });
});
