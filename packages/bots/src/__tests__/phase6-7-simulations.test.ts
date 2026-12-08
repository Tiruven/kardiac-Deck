import { describe, expect, it } from 'vitest';
import {
  createRng,
  fammePModule,
  romiModule,
  satatModule,
  type FammePAction,
  type RomiAction,
  type SatatAction,
} from '@card-game/engine';
import { createFammePBot, createRomiBot, createSatatBot } from '../index.js';

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe('Phase 6 & 7: 10,000 bot-only games per game', () => {
  it('completes 10,000 Satat bot-only rounds with zero illegal moves', async () => {
    const players = ['b1', 'b2', 'b3', 'b4'];
    const bot = createSatatBot('medium');
    let completed = 0;

    for (let i = 0; i < 10_000; i += 1) {
      if (i > 0 && i % 1000 === 0) await yieldToEventLoop();
      const rng = createRng(`satat-sim-${i}`);
      let state = satatModule.init(players, satatModule.defaultConfig, rng);

      for (let step = 0; step < 120; step += 1) {
        if (satatModule.isRoundOver(state)) break;
        const actor = state.players[
          state.phase === 'call_trump' ? state.trumpMakerIndex : state.currentPlayerIndex
        ]!;
        const legal = satatModule.legalActions(state, actor);
        const action = bot.chooseAction(satatModule.viewFor(state, actor), legal, rng);
        const match = legal.find((a) => JSON.stringify(a) === JSON.stringify(action));
        expect(match).toBeDefined();
        state = satatModule.apply(state, action as SatatAction, rng).state;
      }
      expect(satatModule.isRoundOver(state)).toBe(true);
      completed += 1;
    }
    expect(completed).toBe(10_000);
  }, 180_000);

  it('runs Hard ISMCTS Satat bots cleanly across 50 rounds', () => {
    const players = ['b1', 'b2', 'b3', 'b4'];
    const bot = createSatatBot('hard');
    for (let i = 0; i < 50; i += 1) {
      const rng = createRng(`satat-hard-${i}`);
      let state = satatModule.init(players, satatModule.defaultConfig, rng);
      for (let step = 0; step < 120; step += 1) {
        if (satatModule.isRoundOver(state)) break;
        const actor = state.players[
          state.phase === 'call_trump' ? state.trumpMakerIndex : state.currentPlayerIndex
        ]!;
        const legal = satatModule.legalActions(state, actor);
        const action = bot.chooseAction(satatModule.viewFor(state, actor), legal, rng);
        state = satatModule.apply(state, action as SatatAction, rng).state;
      }
      expect(satatModule.isRoundOver(state)).toBe(true);
    }
  });

  it('completes 10,000 Romi bot-only games with zero illegal moves', async () => {
    const players = ['b1', 'b2', 'b3'];
    const bot = createRomiBot('medium');
    let completed = 0;

    for (let i = 0; i < 10_000; i += 1) {
      if (i > 0 && i % 1000 === 0) await yieldToEventLoop();
      const rng = createRng(`romi-sim-${i}`);
      let state = romiModule.init(players, { ...romiModule.defaultConfig, targetScore: 30 }, rng);

      for (let step = 0; step < 800; step += 1) {
        if (romiModule.isRoundOver(state)) break;
        const actor = state.players[state.currentPlayerIndex]!;
        const legal = romiModule.legalActions(state, actor);
        const action = bot.chooseAction(romiModule.viewFor(state, actor), legal, rng);
        const match = legal.find((a) => JSON.stringify(a) === JSON.stringify(action));
        expect(match).toBeDefined();
        state = romiModule.apply(state, action as RomiAction, rng).state;
      }
      expect(romiModule.isRoundOver(state)).toBe(true);
      completed += 1;
    }
    expect(completed).toBe(10_000);
  }, 180_000);

  it('completes 10,000 Famme P bot-only games with zero illegal moves', async () => {
    const players = ['b1', 'b2', 'b3', 'b4'];
    const bot = createFammePBot('medium');
    let completed = 0;

    for (let i = 0; i < 10_000; i += 1) {
      if (i > 0 && i % 1000 === 0) await yieldToEventLoop();
      const rng = createRng(`famme-sim-${i}`);
      let state = fammePModule.init(
        players,
        { ...fammePModule.defaultConfig, fixedRounds: 1 },
        rng,
      );

      for (let step = 0; step < 800; step += 1) {
        if (fammePModule.isMatchOver(state, state.config)) break;
        const actor = state.players[state.currentPlayerIndex]!;
        const legal = fammePModule.legalActions(state, actor);
        const action = bot.chooseAction(fammePModule.viewFor(state, actor), legal, rng);
        const match = legal.find((a) => JSON.stringify(a) === JSON.stringify(action));
        expect(match).toBeDefined();
        state = fammePModule.apply(state, action as FammePAction, rng).state;
      }
      expect(fammePModule.isMatchOver(state, state.config)).toBe(true);
      completed += 1;
    }
    expect(completed).toBe(10_000);
  }, 180_000);
});
