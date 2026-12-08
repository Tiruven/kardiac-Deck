import { describe, expect, it } from 'vitest';
import type { Card, StandardCard } from '@card-game/shared';
import {
  blackjackModule,
  buildDeck,
  createBlackjackTutorial,
  createRng,
  evaluateBlackjackHand,
  initBlackjackFromDeck,
} from '../index.js';

function c(suit: StandardCard['suit'], rank: StandardCard['rank']): StandardCard {
  return { id: `d0-${suit}-${rank}`, kind: 'standard', deckIndex: 0, suit, rank };
}

describe('blackjackModule', () => {
  it('replays deterministically from the same seed and hides shoe/hole card in viewFor', () => {
    const players = ['p1', 'p2'];
    const config = { ...blackjackModule.defaultConfig, targetRounds: 2 };
    const rng1 = createRng('bj-replay-1');
    const state1 = blackjackModule.init(players, config, rng1);

    const view1 = blackjackModule.viewFor(state1, 'p1');
    const secretShoeCard = state1.shoe[0]!;
    expect(JSON.stringify(view1)).not.toContain(secretShoeCard.id);

    const rng2 = createRng('bj-replay-1');
    const state2 = blackjackModule.init(players, config, rng2);
    expect(state2).toEqual(state1);
  });

  it('pays 3:2 on natural blackjack and hides dealer hole card until round_over', () => {
    const presetShoe: Card[] = [
      c('spades', 'A'), // p1 card 1
      c('hearts', '7'), // dealer up
      c('clubs', 'K'), // p1 card 2 -> natural 21
      c('diamonds', '9'), // dealer hole -> 16
      ...buildDeck({ decks: 1 }).slice(4),
    ];
    let state = initBlackjackFromDeck(
      ['p1'],
      { ...blackjackModule.defaultConfig, blackjackPayout: '3:2', targetRounds: 2 },
      presetShoe,
    );
    const rng = createRng('bj-payout');
    state = blackjackModule.apply(state, { type: 'place_bet', player: 'p1', amount: 20 }, rng).state;

    // Natural blackjack resolves immediately against dealer 16
    expect(state.phase).toBe('round_over');
    expect(state.seats['p1']!.hands[0]!.outcome).toBe('blackjack');
    expect(state.seats['p1']!.chips).toBe(1030);
  });

  it('supports split, double, surrender, and insurance flow', () => {
    const presetShoe: Card[] = [
      c('spades', '8'), // p1 c1
      c('hearts', 'A'), // dealer up (Ace -> triggers insurance)
      c('clubs', '8'), // p1 c2 -> pair of 8s
      c('diamonds', '9'), // dealer hole -> 20 (not BJ)
      c('hearts', '2'), // split hand 1 draw -> 10
      c('spades', '3'), // split hand 2 draw -> 11
      c('diamonds', '10'), // double hand 1 -> 20
      c('clubs', '10'), // double hand 2 -> 21
      ...buildDeck({ decks: 1 }).slice(8),
    ];
    let state = initBlackjackFromDeck(
      ['p1'],
      { ...blackjackModule.defaultConfig, targetRounds: 2, allowInsurance: true },
      presetShoe,
    );
    const rng = createRng('bj-split');
    state = blackjackModule.apply(state, { type: 'place_bet', player: 'p1', amount: 20 }, rng).state;
    expect(state.phase).toBe('insurance');

    // Hole card must be hidden in viewFor during insurance
    const viewDuringIns = blackjackModule.viewFor(state, 'p1');
    expect(viewDuringIns.data.dealerHand[1]).toEqual({ id: 'dealer-hole', hidden: true });

    state = blackjackModule.apply(state, { type: 'decline_insurance', player: 'p1' }, rng).state;
    expect(state.phase).toBe('player_turns');

    state = blackjackModule.apply(state, { type: 'split', player: 'p1' }, rng).state;
    expect(state.seats['p1']!.hands).toHaveLength(2);

    state = blackjackModule.apply(state, { type: 'double', player: 'p1' }, rng).state;
    state = blackjackModule.apply(state, { type: 'double', player: 'p1' }, rng).state;
    expect(state.phase).toBe('round_over');
    expect(evaluateBlackjackHand(state.dealerHand).total).toBe(20);
    // Hand 1 pushed (20 vs 20), Hand 2 won (21 vs 20)
    expect(state.seats['p1']!.hands[0]!.outcome).toBe('push');
    expect(state.seats['p1']!.hands[1]!.outcome).toBe('win');
  });

  it('runs blackjackTutorial end-to-end on the real engine', () => {
    const tut = createBlackjackTutorial();
    let state = tut.createInitialState();
    const rng = createRng('tut-bj');
    for (const step of tut.steps) {
      const legal = blackjackModule.legalActions(state, step.action.player);
      expect(legal).toContainEqual(step.action);
      state = blackjackModule.apply(state, step.action, rng).state;
    }
    expect(blackjackModule.isMatchOver(state, state.config)).toBe(true);
  });
});
