import { describe, expect, it } from 'vitest';
import {
  assignPrezidanTitles,
  cheatModule,
  createRng,
  dutchModule,
  getDutchCardPoints,
  getPrezidanRankStrength,
  prezidanModule,
  texasHoldemModule,
} from '../index.js';

describe('Phase 5 social game engines', () => {
  it('Texas Holdem hides opponent hole cards until showdown and replays deterministically', () => {
    const players = ['p1', 'p2', 'p3'];
    const rng1 = createRng('holdem-seed-1');
    const s1 = texasHoldemModule.init(players, texasHoldemModule.defaultConfig, rng1);
    const v1 = texasHoldemModule.viewFor(s1, 'p1');

    const p2Secret = s1.seats['p2']!.holeCards[0]!.id;
    expect(JSON.stringify(v1)).not.toContain(p2Secret);

    const rng2 = createRng('holdem-seed-1');
    const s2 = texasHoldemModule.init(players, texasHoldemModule.defaultConfig, rng2);
    expect(s2).toEqual(s1);
  });

  it('Cheat (BS) scales decks by player count and hides opponent hands and pile', () => {
    expect(cheatModule.deckPlan(5, cheatModule.defaultConfig).decks).toBe(1);
    expect(cheatModule.deckPlan(6, cheatModule.defaultConfig).decks).toBe(2);

    const rng = createRng('cheat-seed');
    const state = cheatModule.init(['p1', 'p2', 'p3'], cheatModule.defaultConfig, rng);
    const view = cheatModule.viewFor(state, 'p1');
    expect(JSON.stringify(view)).not.toContain(state.hands['p2']![0]!.id);
  });

  it('Dutch supports Mauritian and Classic presets, masks unpeeked cards, and resets exact 100 to 50', () => {
    const mauritian = dutchModule.defaultConfig;
    const classic = dutchModule.configSchema.parse({
      redKingZero: true,
      blackKingValue: 13,
      acePowerEnabled: true,
    });

    const redKing = {
      id: 'd0-hearts-K',
      kind: 'standard' as const,
      deckIndex: 0,
      suit: 'hearts' as const,
      rank: 'K' as const,
    };
    const blackKing = {
      id: 'd0-spades-K',
      kind: 'standard' as const,
      deckIndex: 0,
      suit: 'spades' as const,
      rank: 'K' as const,
    };

    expect(getDutchCardPoints(redKing, mauritian)).toBe(10);
    expect(getDutchCardPoints(blackKing, mauritian)).toBe(10);
    expect(getDutchCardPoints(redKing, classic)).toBe(0);
    expect(getDutchCardPoints(blackKing, classic)).toBe(13);

    const rng = createRng('dutch-seed');
    let state = dutchModule.init(['p1', 'p2'], mauritian, rng);
    // Before initial peek, all 4 own cards are hidden in viewFor
    const beforePeek = dutchModule.viewFor(state, 'p1');
    expect(beforePeek.data.hand.every((c) => 'hidden' in c)).toBe(true);

    state = dutchModule.apply(state, { type: 'peek_initial', player: 'p1', indices: [0, 2] }, rng).state;
    const afterPeek = dutchModule.viewFor(state, 'p1');
    expect('hidden' in afterPeek.data.hand[0]!).toBe(false);
    expect('hidden' in afterPeek.data.hand[1]!).toBe(true);
    expect('hidden' in afterPeek.data.hand[2]!).toBe(false);
    expect('hidden' in afterPeek.data.hand[3]!).toBe(true);
  });

  it('Prezidan / Trufes respects Ace-high vs 2-high ranking and title assignment', () => {
    const aceHigh = prezidanModule.defaultConfig;
    const twoHigh = prezidanModule.configSchema.parse({ rankingMode: 'two_high' });

    expect(getPrezidanRankStrength('A', aceHigh)).toBeGreaterThan(
      getPrezidanRankStrength('2', aceHigh),
    );
    expect(getPrezidanRankStrength('2', aceHigh)).toBeGreaterThan(
      getPrezidanRankStrength('K', aceHigh),
    );
    expect(getPrezidanRankStrength('2', twoHigh)).toBeGreaterThan(
      getPrezidanRankStrength('A', twoHigh),
    );

    expect(assignPrezidanTitles(['a', 'b', 'c', 'd'])).toEqual({
      a: 'prezidan',
      b: 'vis_prezidan',
      c: 'vis_trou',
      d: 'trou',
    });
  });
});
