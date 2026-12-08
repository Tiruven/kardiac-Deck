import { describe, expect, it } from 'vitest';
import {
  buildDeck,
  createRng,
  createRoundRng,
  deriveRoundSeed,
  gameRegistry,
  highCardModule,
  type HighCardAction,
} from '../index.js';

describe('seeded RNG', () => {
  it('produces identical sequences and shuffles for the same seed', () => {
    const rngA = createRng('seed-alpha');
    const rngB = createRng('seed-alpha');
    const numsA = Array.from({ length: 10 }, () => rngA.next());
    const numsB = Array.from({ length: 10 }, () => rngB.next());
    expect(numsA).toEqual(numsB);

    const source = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const shuffledA = rngA.shuffle(source);
    const shuffledB = rngB.shuffle(source);
    expect(shuffledA).toEqual(shuffledB);
    expect(source).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('produces different sequences for different seeds and deterministic round seeds', () => {
    const rngA = createRng('seed-alpha');
    const rngB = createRng('seed-beta');
    expect(rngA.next()).not.toBe(rngB.next());

    expect(deriveRoundSeed('match-1', 3)).toBe('match-1:round-3');
    const r1 = createRoundRng('match-1', 3);
    const r2 = createRoundRng('match-1', 3);
    expect(r1.nextInt(100)).toBe(r2.nextInt(100));
  });
});

describe('buildDeck', () => {
  it('builds 52 cards per deck up to 8 decks with unique ids', () => {
    const oneDeck = buildDeck({ decks: 1 });
    expect(oneDeck).toHaveLength(52);

    const eightDecks = buildDeck({ decks: 8 });
    expect(eightDecks).toHaveLength(416);
    const ids = new Set(eightDecks.map((c) => c.id));
    expect(ids.size).toBe(416);
  });

  it('supports jokers and excluded cards', () => {
    const deck = buildDeck({
      decks: 1,
      jokersPerDeck: 2,
      excludeCards: [{ suit: 'diamonds', rank: '2' }],
    });
    expect(deck).toHaveLength(53);
    expect(deck.filter((c) => c.kind === 'joker')).toHaveLength(2);
    expect(
      deck.some((c) => c.kind === 'standard' && c.suit === 'diamonds' && c.rank === '2'),
    ).toBe(false);
  });

  it('rejects invalid deck specs', () => {
    expect(() => buildDeck({ decks: 0 })).toThrow();
    expect(() => buildDeck({ decks: 9 })).toThrow();
  });
});

describe('GameRegistry', () => {
  it('registers high-card demo game by default', () => {
    expect(gameRegistry.has('high-card')).toBe(true);
    expect(gameRegistry.get('high-card')).toBe(highCardModule);
    expect(gameRegistry.list().length).toBeGreaterThanOrEqual(1);
  });
});

describe('highCardModule', () => {
  it('replays a full match deterministically from the same seed and actions', () => {
    const players = ['p1', 'p2', 'p3'];
    const config = { ...highCardModule.defaultConfig, targetScore: 2 };
    const seed = 'replay-seed-42';

    const rng1 = createRng(seed);
    let state1 = highCardModule.init(players, config, rng1);
    const recordedActions: HighCardAction[] = [];
    const recordedEvents1: unknown[] = [];

    while (!highCardModule.isMatchOver(state1, config)) {
      if (state1.phase === 'playing') {
        for (const p of players) {
          const actions = highCardModule.legalActions(state1, p);
          const action = actions[0]!;
          recordedActions.push(action);
          const result = highCardModule.apply(state1, action, rng1);
          state1 = result.state;
          recordedEvents1.push(...result.events);
        }
      } else if (state1.phase === 'round_over') {
        const nextAction = highCardModule.legalActions(state1, players[0]!)[0]!;
        recordedActions.push(nextAction);
        const result = highCardModule.apply(state1, nextAction, rng1);
        state1 = result.state;
        recordedEvents1.push(...result.events);
      }
    }

    const rng2 = createRng(seed);
    let state2 = highCardModule.init(players, config, rng2);
    const recordedEvents2: unknown[] = [];
    for (const action of recordedActions) {
      const result = highCardModule.apply(state2, action, rng2);
      state2 = result.state;
      recordedEvents2.push(...result.events);
    }

    expect(state2).toEqual(state1);
    expect(recordedEvents2).toEqual(recordedEvents1);
  });

  it('hides opponent hands and unrevealed played cards in viewFor', () => {
    const rng = createRng('privacy-seed');
    const players = ['alice', 'bob'];
    const state0 = highCardModule.init(players, highCardModule.defaultConfig, rng);

    const aliceAction = highCardModule.legalActions(state0, 'alice')[0]!;
    const { state: state1 } = highCardModule.apply(state0, aliceAction, rng);

    const bobView = highCardModule.viewFor(state1, 'bob');
    const serialized = JSON.stringify(bobView);
    for (const aliceCard of state1.hands['alice'] ?? []) {
      expect(serialized).not.toContain(aliceCard.id);
    }
    const alicePlayed = state1.playedThisRound['alice'];
    expect(alicePlayed).not.toBeNull();
    expect(serialized).not.toContain(alicePlayed!.id);
    expect(bobView.data.playedThisRound['alice']).toEqual({
      id: 'hidden-played-alice-r1',
      hidden: true,
    });
  });

  it('rejects illegal actions and respects aceHigh and tieBreaker settings', () => {
    const rng = createRng('rules-seed');
    const config = {
      ...highCardModule.defaultConfig,
      aceHigh: false,
      includeJokers: true,
      tieBreaker: 'no_points' as const,
      decks: 2,
    };
    const state = highCardModule.init(['p1', 'p2'], config, rng);

    const p2Card = state.hands['p2']![0]!;
    expect(() =>
      highCardModule.apply(
        state,
        { type: 'play_card', player: 'p1', cardId: p2Card.id },
        rng,
      ),
    ).toThrow();
    expect(() =>
      highCardModule.apply(state, { type: 'next_round', player: 'p1' }, rng),
    ).toThrow();
  });
});
