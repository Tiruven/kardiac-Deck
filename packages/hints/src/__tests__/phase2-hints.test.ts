import { describe, expect, it } from 'vitest';
import {
  blackjackModule,
  createRng,
  goFishModule,
  solitaireModule,
} from '@card-game/engine';
import type { Rank, StandardCard } from '@card-game/shared';
import {
  getBlackjackBasicStrategyDecision,
  getBlackjackHint,
  getGoFishHint,
  getSolitaireHint,
  resolveEffectiveHintLevel,
} from '../index.js';

function card(rank: Rank, suit: StandardCard['suit'] = 'spades'): StandardCard {
  return { id: `test-${suit}-${rank}`, kind: 'standard', deckIndex: 0, suit, rank };
}

const DEALER_RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];

describe('Blackjack Basic Strategy table (6-deck S17 DAS)', () => {
  it('matches published hard total basic strategy across all dealer upcards', () => {
    const expectedHard: Record<number, string> = {
      8: 'HHHHHHHHHH',
      9: 'HDDDDHHHHH',
      10: 'DDDDDDDDHH',
      11: 'DDDDDDDDDH',
      12: 'HHSSSHHHHH',
      13: 'SSSSSHHHHH',
      14: 'SSSSSHHHHH',
      15: 'SSSSSHHHHH',
      16: 'SSSSSHHHHH',
      17: 'SSSSSSSSSS',
    };

    const handMap: Record<number, [Rank, Rank]> = {
      8: ['5', '3'],
      9: ['6', '3'],
      10: ['6', '4'],
      11: ['6', '5'],
      12: ['10', '2'],
      13: ['10', '3'],
      14: ['10', '4'],
      15: ['10', '5'],
      16: ['10', '6'],
      17: ['10', '7'],
    };

    const codeToPlay = { H: 'hit', S: 'stand', D: 'double' } as const;

    for (const [totalStr, pattern] of Object.entries(expectedHard)) {
      const total = Number(totalStr);
      const [r1, r2] = handMap[total]!;
      DEALER_RANKS.forEach((dealerRank, idx) => {
        const expected = codeToPlay[pattern[idx]! as 'H' | 'S' | 'D'];
        const actual = getBlackjackBasicStrategyDecision(
          [card(r1, 'spades'), card(r2, 'hearts')],
          card(dealerRank, 'clubs'),
          {
            dealerSoft17: 'stand',
            canDouble: true,
            canSplit: false,
            canSurrender: false,
          },
        );
        expect(actual, `Hard ${total} vs ${dealerRank}`).toBe(expected);
      });
    }
  });

  it('matches published soft total and pair splitting basic strategy', () => {
    const expectedSoft: Record<number, string> = {
      13: 'HHHDDHHHHH',
      14: 'HHHDDHHHHH',
      15: 'HHDDDHHHHH',
      16: 'HHDDDHHHHH',
      17: 'HDDDDHHHHH',
      18: 'SDDDDSSHHH',
      19: 'SSSSSSSSSS',
      20: 'SSSSSSSSSS',
    };

    const softSecond: Record<number, Rank> = {
      13: '2',
      14: '3',
      15: '4',
      16: '5',
      17: '6',
      18: '7',
      19: '8',
      20: '9',
    };

    const codeToPlay = { H: 'hit', S: 'stand', D: 'double' } as const;

    for (const [totalStr, pattern] of Object.entries(expectedSoft)) {
      const total = Number(totalStr);
      DEALER_RANKS.forEach((dealerRank, idx) => {
        const expected = codeToPlay[pattern[idx]! as 'H' | 'S' | 'D'];
        const actual = getBlackjackBasicStrategyDecision(
          [card('A', 'spades'), card(softSecond[total]!, 'hearts')],
          card(dealerRank, 'clubs'),
          {
            dealerSoft17: 'stand',
            canDouble: true,
            canSplit: false,
            canSurrender: false,
          },
        );
        expect(actual, `Soft ${total} vs ${dealerRank}`).toBe(expected);
      });
    }

    // Pairs: 8,8 and A,A always split; 10,10 and 5,5 never split
    for (const dealerRank of DEALER_RANKS) {
      expect(
        getBlackjackBasicStrategyDecision(
          [card('8', 'spades'), card('8', 'hearts')],
          card(dealerRank, 'clubs'),
          { dealerSoft17: 'stand', canDouble: true, canSplit: true, canSurrender: false },
        ),
      ).toBe('split');
      expect(
        getBlackjackBasicStrategyDecision(
          [card('A', 'spades'), card('A', 'hearts')],
          card(dealerRank, 'clubs'),
          { dealerSoft17: 'stand', canDouble: true, canSplit: true, canSurrender: false },
        ),
      ).toBe('split');
      expect(
        getBlackjackBasicStrategyDecision(
          [card('10', 'spades'), card('10', 'hearts')],
          card(dealerRank, 'clubs'),
          { dealerSoft17: 'stand', canDouble: true, canSplit: true, canSurrender: false },
        ),
      ).toBe('stand');
    }
  });
});

describe('Phase 2 Hints', () => {
  it('disables hints in ranked mode', () => {
    expect(resolveEffectiveHintLevel('full', true)).toBe('off');
    expect(resolveEffectiveHintLevel('basic', true)).toBe('off');
    expect(resolveEffectiveHintLevel('full', false)).toBe('full');
  });

  it('provides a legal Full hint at every decision point for Blackjack, Go Fish, and Solitaire', () => {
    const bjRng = createRng('hint-bj');
    let bjState = blackjackModule.init(['p1'], { ...blackjackModule.defaultConfig, targetRounds: 2 }, bjRng);
    for (let step = 0; step < 30 && !blackjackModule.isMatchOver(bjState, bjState.config); step += 1) {
      const legal = blackjackModule.legalActions(bjState, 'p1');
      const view = blackjackModule.viewFor(bjState, 'p1');
      const hint = getBlackjackHint(view, legal, 'full');
      expect(hint?.recommendedAction).not.toBeNull();
      expect(legal).toContainEqual(hint!.recommendedAction);
      bjState = blackjackModule.apply(bjState, hint!.recommendedAction!, bjRng).state;
    }

    const gfRng = createRng('hint-gf');
    let gfState = goFishModule.init(['p1', 'p2'], goFishModule.defaultConfig, gfRng);
    for (let step = 0; step < 40 && !goFishModule.isMatchOver(gfState, gfState.config); step += 1) {
      const active = gfState.players[gfState.currentPlayerIndex]!;
      const legal = goFishModule.legalActions(gfState, active);
      const view = goFishModule.viewFor(gfState, active);
      const hint = getGoFishHint(view, legal, 'full');
      expect(hint?.recommendedAction).not.toBeNull();
      expect(legal).toContainEqual(hint!.recommendedAction);
      gfState = goFishModule.apply(gfState, hint!.recommendedAction!, gfRng).state;
    }

    const solRng = createRng('hint-sol');
    let solState = solitaireModule.init(['p1'], solitaireModule.defaultConfig, solRng);
    for (let step = 0; step < 30 && !solitaireModule.isMatchOver(solState, solState.config); step += 1) {
      const legal = solitaireModule.legalActions(solState, 'p1');
      const view = solitaireModule.viewFor(solState, 'p1');
      const hint = getSolitaireHint(view, legal, 'full');
      expect(hint?.recommendedAction).not.toBeNull();
      expect(legal).toContainEqual(hint!.recommendedAction);
      solState = solitaireModule.apply(solState, hint!.recommendedAction!, solRng).state;
    }
  });
});
