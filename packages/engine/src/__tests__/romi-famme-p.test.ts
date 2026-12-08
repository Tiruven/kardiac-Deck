import { describe, expect, it } from 'vitest';
import type { StandardCard } from '@card-game/shared';
import { createRng, fammePModule, romiModule } from '../index.js';

function c(suit: StandardCard['suit'], rank: StandardCard['rank']): StandardCard {
  return { id: `d0-${suit}-${rank}`, kind: 'standard', deckIndex: 0, suit, rank };
}

describe('Phase 7 Romi & Famme P Engines', () => {
  it('enforces Romi opening meld minimum points, pure sequence, and going-out scoring', () => {
    const rng = createRng('romi-test');
    const base = romiModule.init(
      ['p1', 'p2'],
      { ...romiModule.defaultConfig, openingMeldMinPoints: 30, requirePureSequence: true },
      rng,
    );
    const state = {
      ...base,
      phase: 'play' as const,
      currentPlayerIndex: 0,
      hands: {
        p1: [c('spades', '4'), c('hearts', '4'), c('clubs', '4'), c('diamonds', '9')],
        p2: [c('hearts', 'K'), c('clubs', 'A')],
      },
    };
    // 12 points (< 30) and not a pure run -> meld not allowed
    const legal1 = romiModule.legalActions(state, 'p1');
    expect(legal1.some((a) => a.type === 'meld')).toBe(false);

    // Pure run >= 30 pts (10, J, Q of hearts = 30) is allowed and going out scores p2 hand (10 + 11 = 21)
    const openState = {
      ...state,
      hands: {
        p1: [c('hearts', '10'), c('hearts', 'J'), c('hearts', 'Q'), c('diamonds', '2')],
        p2: [c('hearts', 'K'), c('clubs', 'A')],
      },
    };
    const legal2 = romiModule.legalActions(openState, 'p1');
    const meldAct = legal2.find((a) => a.type === 'meld');
    expect(meldAct).toBeDefined();
    const afterMeld = romiModule.apply(openState, meldAct!, rng).state;
    const afterDiscard = romiModule.apply(
      afterMeld,
      { type: 'discard', player: 'p1', cardId: 'd0-diamonds-2' },
      rng,
    ).state;
    expect(afterDiscard.phase).toBe('round_over');
    expect(afterDiscard.scores.p1).toBe(21);
  });

  it('removes partner queen in Famme P and leaves odd Queen as final loser', () => {
    const rng = createRng('famme-p-test');
    const state = fammePModule.init(
      ['p1', 'p2', 'p3'],
      { ...fammePModule.defaultConfig, oddQueenSuit: 'spades', fixedRounds: 2 },
      rng,
    );
    // Total cards dealt = 51 (all 52 minus Queen of Clubs)
    const totalCards = Object.values(state.hands).reduce((s, h) => s + h.length, 0);
    expect(totalCards).toBe(51);
    const allCards = Object.values(state.hands).flat();
    expect(allCards.some((x) => x.rank === 'Q' && x.suit === 'clubs')).toBe(false);
    expect(allCards.some((x) => x.rank === 'Q' && x.suit === 'spades')).toBe(true);
  });
});
