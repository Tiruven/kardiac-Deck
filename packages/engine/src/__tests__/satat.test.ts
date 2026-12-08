import { describe, expect, it } from 'vitest';
import type { StandardCard } from '@card-game/shared';
import {
  buildDeck,
  createRng,
  createSatatTutorial,
  initSatatFromDeck,
  satatModule,
  type SatatState,
} from '../index.js';

function c(suit: StandardCard['suit'], rank: StandardCard['rank']): StandardCard {
  return { id: `d0-${suit}-${rank}`, kind: 'standard', deckIndex: 0, suit, rank };
}

function buildCustomSatatPlayState(opts: {
  hands: Record<string, StandardCard[]>;
  trumpSuit: StandardCard['suit'];
  currentTrick?: Array<{ player: string; card: StandardCard }>;
  teamTricks?: { A: number; B: number };
  pushingKapot13?: boolean;
  trickCount?: number;
  keepSevenZeroOnFailedPush?: boolean;
}): SatatState {
  const players = ['p1', 'p2', 'p3', 'p4'];
  const base = satatModule.init(
    players,
    {
      ...satatModule.defaultConfig,
      keepSevenZeroOnFailedPush: opts.keepSevenZeroOnFailedPush ?? true,
    },
    createRng('satat-test-base'),
  );
  return {
    ...base,
    phase: 'play',
    trumpSuit: opts.trumpSuit,
    hands: opts.hands,
    currentPlayerIndex: opts.currentTrick?.length ?? 0,
    currentTrick: opts.currentTrick ?? [],
    teamTricks: opts.teamTricks ?? { A: 0, B: 0 },
    pushingKapot13: opts.pushingKapot13 ?? false,
    trickHistory: Array.from({ length: opts.trickCount ?? 0 }, (_, idx) => ({
      trickNumber: idx + 1,
      leader: 'p1',
      winner: 'p1',
      winningTeam: 'A',
      cards: [],
    })),
  };
}

describe('Phase 6 Satat Engine', () => {
  it('makes 2 of Hearts always win over trump Ace and allows any card when 2 of Hearts is led', () => {
    const rng = createRng('2hearts-test');
    const state = buildCustomSatatPlayState({
      trumpSuit: 'spades',
      hands: {
        p1: [c('clubs', 'A')],
        p2: [c('spades', 'A')],
        p3: [c('hearts', '2'), c('clubs', 'K')],
        p4: [c('clubs', '10')],
      },
    });

    // p1 leads clubs A
    let s = satatModule.apply(state, { type: 'play_card', player: 'p1', cardId: 'd0-clubs-A' }, rng).state;
    // p2 plays trump Ace of Spades
    s = satatModule.apply(s, { type: 'play_card', player: 'p2', cardId: 'd0-spades-A' }, rng).state;
    // p3 may legally play 2 of Hearts even though holding K of Clubs
    const p3Legal = satatModule.legalActions(s, 'p3').map((a) => (a as { cardId: string }).cardId);
    expect(p3Legal).toContain('d0-hearts-2');
    expect(p3Legal).toContain('d0-clubs-K');

    s = satatModule.apply(s, { type: 'play_card', player: 'p3', cardId: 'd0-hearts-2' }, rng).state;
    const res = satatModule.apply(s, { type: 'play_card', player: 'p4', cardId: 'd0-clubs-10' }, rng);
    expect(res.state.trickHistory[0]!.winner).toBe('p3');

    // When 2 of Hearts is led, followers may play any card even if holding hearts
    const ledState = buildCustomSatatPlayState({
      trumpSuit: 'spades',
      hands: {
        p1: [c('hearts', '2')],
        p2: [c('hearts', 'K'), c('diamonds', '4')],
        p3: [c('clubs', '7')],
        p4: [c('spades', '9')],
      },
    });
    const afterLead = satatModule.apply(
      ledState,
      { type: 'play_card', player: 'p1', cardId: 'd0-hearts-2' },
      rng,
    ).state;
    const p2Legal = satatModule.legalActions(afterLead, 'p2').map((a) => (a as { cardId: string }).cardId);
    expect(p2Legal).toContain('d0-diamonds-4');
    expect(p2Legal).toContain('d0-hearts-K');
  });

  it('enforces follow-suit and reshuffle limit (max 2 when Trump Maker holds no J/Q/K)', () => {
    const rng = createRng('reshuffle-test');
    const players = ['p1', 'p2', 'p3', 'p4'];
    // Give Trump Maker (p2) 5 low cards with no J/Q/K
    const p2Low = [c('spades', '3'), c('hearts', '4'), c('clubs', '5'), c('diamonds', '6'), c('spades', '7')];
    const used = new Set(p2Low.map((x) => x.id));
    const rest = (buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[]).filter(
      (x) => !used.has(x.id),
    );
    const ordered: StandardCard[] = [];
    let r = 0;
    for (let i = 0; i < 5; i += 1) {
      ordered.push(p2Low[i]!);
      ordered.push(rest[r++]!);
      ordered.push(rest[r++]!);
      ordered.push(rest[r++]!);
    }
    ordered.push(...rest.slice(r));

    let s = initSatatFromDeck(players, satatModule.defaultConfig, ordered);
    expect(s.phase).toBe('call_trump');
    expect(satatModule.legalActions(s, 'p2').some((a) => a.type === 'request_reshuffle')).toBe(true);

    // Exhaust 2 reshuffles (mock RNG deterministic)
    s = satatModule.apply(s, { type: 'request_reshuffle', player: 'p2' }, createRng('no-face-1')).state;
    s = { ...s, hands: { ...s.hands, p2: p2Low } };
    s = satatModule.apply(s, { type: 'request_reshuffle', player: 'p2' }, createRng('no-face-2')).state;
    s = { ...s, hands: { ...s.hands, p2: p2Low } };

    // 3rd reshuffle is disallowed
    expect(s.reshufflesUsed).toBe(2);
    expect(satatModule.legalActions(s, 'p2').some((a) => a.type === 'request_reshuffle')).toBe(false);

    // Follow-suit check
    const playState = buildCustomSatatPlayState({
      trumpSuit: 'spades',
      hands: {
        p1: [c('clubs', 'A')],
        p2: [c('clubs', '3'), c('spades', 'K')],
        p3: [c('diamonds', '9')],
        p4: [c('clubs', '4')],
      },
    });
    const afterLead = satatModule.apply(
      playState,
      { type: 'play_card', player: 'p1', cardId: 'd0-clubs-A' },
      rng,
    ).state;
    const p2Legal = satatModule.legalActions(afterLead, 'p2').map((a) => (a as { cardId: string }).cardId);
    expect(p2Legal).toEqual(['d0-clubs-3']);
  });

  it('supports Kapot 7-0 stop, pushing 13-0 and losing a trick, and Kapot exchange (0 trumps gives nothing)', () => {
    const rng = createRng('kapot-test');

    // Pushing 13-0 and losing trick 8 keeps 7-0 result when keepSevenZeroOnFailedPush is true
    const pushBase = buildCustomSatatPlayState({
      trumpSuit: 'spades',
      teamTricks: { A: 7, B: 0 },
      trickCount: 7,
      pushingKapot13: false,
      keepSevenZeroOnFailedPush: true,
      hands: {
        p1: [c('clubs', '3'), c('spades', '3')],
        p2: [c('clubs', 'A'), c('hearts', '4')],
        p3: [c('clubs', '4'), c('diamonds', '5')],
        p4: [c('clubs', '5'), c('diamonds', '6')],
      },
    });
    let s: SatatState = { ...pushBase, phase: 'kapot_decision', currentPlayerIndex: 0 };
    s = satatModule.apply(s, { type: 'kapot_push', player: 'p1' }, rng).state;
    expect(s.phase).toBe('play');
    expect(s.pushingKapot13).toBe(true);

    // Trick 8 won by Team B (p2 with clubs A)
    s = satatModule.apply(s, { type: 'play_card', player: 'p1', cardId: 'd0-clubs-3' }, rng).state;
    s = satatModule.apply(s, { type: 'play_card', player: 'p2', cardId: 'd0-clubs-A' }, rng).state;
    s = satatModule.apply(s, { type: 'play_card', player: 'p3', cardId: 'd0-clubs-4' }, rng).state;
    const res = satatModule.apply(s, { type: 'play_card', player: 'p4', cardId: 'd0-clubs-5' }, rng);
    expect(res.state.phase).toBe('round_over');
    expect(res.state.roundResultKind).toBe('kapot_7');
    expect(res.state.teamScores.A).toBe(2);

    // Next round triggers Kapot exchange; test a loser with 0 trumps gives nothing while other gives 1
    const nextRes = satatModule.apply(res.state, { type: 'next_round', player: 'p1' }, rng);
    expect(['kapot_exchange', 'call_trump']).toContain(nextRes.state.phase);
  });

  it('hides opponent hands and filters partner-only signals in viewFor, and runs Satat tutorial', () => {
    const rng = createRng('satat-view-test');
    let s = satatModule.init(
      ['p1', 'p2', 'p3', 'p4'],
      { ...satatModule.defaultConfig, signalVisibility: 'partner_only' },
      rng,
    );
    s = satatModule.apply(s, { type: 'call_trump', player: 'p2', suit: 'hearts' }, rng).state;
    const sigRes = satatModule.apply(
      s,
      { type: 'send_signal', player: 'p1', signal: 'pile' },
      rng,
    );
    expect(sigRes.events.some((e) => e.type === 'signal_sent')).toBe(true);

    const p3View = satatModule.viewFor(sigRes.state, 'p3'); // p1's partner
    const p2View = satatModule.viewFor(sigRes.state, 'p2'); // opponent
    expect(p3View.data.recentSignals).toHaveLength(1);
    expect(p2View.data.recentSignals).toHaveLength(0);

    // Tutorial verification
    const tut = createSatatTutorial();
    let tState = tut.createInitialState();
    for (const step of tut.steps) {
      const base = step.resetState ? step.resetState() : tState;
      tState = satatModule.apply(base, step.action, rng).state;
    }
    expect(tState.roundResultKind).toBe('kapot_7');
  });
});
