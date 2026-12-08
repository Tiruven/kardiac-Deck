import { describe, expect, it } from 'vitest';
import {
  createGoFishTutorial,
  createRng,
  goFishModule,
} from '../index.js';

describe('goFishModule', () => {
  it('deals 7 cards for 2 to 3 players and 5 cards for 4+ players in auto mode', () => {
    const rng2 = createRng('gf-2p');
    const state2 = goFishModule.init(['p1', 'p2'], goFishModule.defaultConfig, rng2);
    const total2 =
      state2.hands['p1']!.length + (state2.books['p1']?.length ?? 0) * 4;
    expect(total2).toBe(7);

    const rng4 = createRng('gf-4p');
    const state4 = goFishModule.init(['p1', 'p2', 'p3', 'p4'], goFishModule.defaultConfig, rng4);
    const total4 =
      state4.hands['p1']!.length + (state4.books['p1']?.length ?? 0) * 4;
    expect(total4).toBe(5);
  });

  it('hides opponent hands and pond cards in viewFor', () => {
    const rng = createRng('gf-privacy');
    const state = goFishModule.init(['alice', 'bob'], goFishModule.defaultConfig, rng);
    const view = goFishModule.viewFor(state, 'alice');
    const serialized = JSON.stringify(view);

    for (const bobCard of state.hands['bob']!) {
      expect(serialized).not.toContain(bobCard.id);
    }
    for (const pondCard of state.pond) {
      expect(serialized).not.toContain(pondCard.id);
    }
  });

  it('runs goFishTutorial end-to-end on the real engine', () => {
    const tut = createGoFishTutorial();
    let state = tut.createInitialState();
    const rng = createRng('tut-gf');
    for (const step of tut.steps) {
      const legal = goFishModule.legalActions(state, step.action.player);
      expect(legal).toContainEqual(step.action);
      state = goFishModule.apply(state, step.action, rng).state;
    }
    expect(state.books['human']).toContain('A');
  });
});
