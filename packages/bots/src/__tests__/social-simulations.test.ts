import { describe, expect, it } from 'vitest';
import {
  cheatModule,
  createRng,
  dutchModule,
  prezidanModule,
  texasHoldemModule,
  type AnyGameModule,
} from '@card-game/engine';
import { chooseBotActionForGame, type BotDifficulty } from '../index.js';

const SIM_COUNT = 10_000;

async function simulateGames(
  mod: AnyGameModule,
  players: string[],
  config: unknown,
  seedPrefix: string,
  maxStepsPerGame: number,
) {
  const diffs: BotDifficulty[] = ['easy', 'medium', 'hard'];
  for (let i = 0; i < SIM_COUNT; i += 1) {
    if (i % 1000 === 999) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    const rng = createRng(`${seedPrefix}-${i}`);
    let state = mod.init(players, config, rng);
    let steps = 0;

    while (!mod.isMatchOver(state, config) && steps < maxStepsPerGame) {
      steps += 1;
      let acted = false;
      for (let pIdx = 0; pIdx < players.length; pIdx += 1) {
        const p = players[pIdx]!;
        const legal = mod.legalActions(state, p);
        if (legal.length === 0) continue;
        const view = mod.viewFor(state, p);
        const action = chooseBotActionForGame(
          mod.id,
          diffs[(i + pIdx) % 3]!,
          view,
          legal,
          rng,
        );
        state = mod.apply(state, action, rng).state;
        acted = true;
        break;
      }
      expect(acted).toBe(true);
    }

    expect(mod.isMatchOver(state, config)).toBe(true);
  }
}

describe('Phase 5: 10,000 bot-only games per game', () => {
  it('completes 10,000 Texas Holdem bot games with zero illegal moves', { timeout: 120_000 }, async () => {
    await simulateGames(
      texasHoldemModule,
      ['b1', 'b2', 'b3'],
      { ...texasHoldemModule.defaultConfig, targetHands: 2 },
      'holdem-sim',
      200,
    );
  });

  it('completes 10,000 Cheat (BS) bot games with zero illegal moves', { timeout: 120_000 }, async () => {
    await simulateGames(
      cheatModule,
      ['b1', 'b2', 'b3'],
      cheatModule.defaultConfig,
      'cheat-sim',
      2500,
    );
  });

  it('completes 10,000 Dutch bot games with zero illegal moves', { timeout: 120_000 }, async () => {
    await simulateGames(
      dutchModule,
      ['b1', 'b2', 'b3'],
      { ...dutchModule.defaultConfig, targetScore: 30 },
      'dutch-sim',
      400,
    );
  });

  it('completes 10,000 Prezidan bot games with zero illegal moves', { timeout: 120_000 }, async () => {
    await simulateGames(
      prezidanModule,
      ['b1', 'b2', 'b3', 'b4'],
      { ...prezidanModule.defaultConfig, endMode: 'fixed_rounds', fixedRounds: 2 },
      'prez-sim',
      500,
    );
  });
});
