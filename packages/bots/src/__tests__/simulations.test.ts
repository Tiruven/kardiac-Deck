import { describe, expect, it } from 'vitest';
import {
  blackjackModule,
  createRng,
  goFishModule,
  solitaireModule,
} from '@card-game/engine';
import {
  createBlackjackBot,
  createGoFishBot,
  createSolitaireBot,
} from '../index.js';

const SIM_COUNT = 10_000;

describe('10,000-game bot simulations', () => {
  it(
    'completes 10,000 Blackjack bot games with zero illegal moves',
    { timeout: 60_000 },
    () => {
      const bots = [
        createBlackjackBot('hard'),
        createBlackjackBot('medium'),
        createBlackjackBot('easy'),
      ];
      const config = { ...blackjackModule.defaultConfig, targetRounds: 2 };
      const players = ['b1', 'b2', 'b3'];

      for (let i = 0; i < SIM_COUNT; i += 1) {
        const rng = createRng(`bj-sim-${i}`);
        let state = blackjackModule.init(players, config, rng);

        while (!blackjackModule.isMatchOver(state, config)) {
          let acted = false;
          for (let pIdx = 0; pIdx < players.length; pIdx += 1) {
            const p = players[pIdx]!;
            const legal = blackjackModule.legalActions(state, p);
            if (legal.length === 0) continue;
            const view = blackjackModule.viewFor(state, p);
            const action = bots[pIdx]!.chooseAction(view, legal, rng);
            state = blackjackModule.apply(state, action, rng).state;
            acted = true;
            if (state.phase === 'round_over' || state.phase === 'match_over') {
              break;
            }
          }
          expect(acted).toBe(true);
        }

        expect(blackjackModule.isMatchOver(state, config)).toBe(true);
      }
    },
  );

  it(
    'completes 10,000 Go Fish bot games with zero illegal moves',
    { timeout: 60_000 },
    () => {
      const bots = [
        createGoFishBot('hard'),
        createGoFishBot('medium'),
        createGoFishBot('easy'),
      ];
      const config = goFishModule.defaultConfig;
      const players = ['b1', 'b2', 'b3'];

      for (let i = 0; i < SIM_COUNT; i += 1) {
        const rng = createRng(`gf-sim-${i}`);
        let state = goFishModule.init(players, config, rng);
        let turns = 0;

        while (!goFishModule.isMatchOver(state, config)) {
          turns += 1;
          expect(turns).toBeLessThan(300);
          const activeIdx = state.currentPlayerIndex;
          const active = players[activeIdx]!;
          const legal = goFishModule.legalActions(state, active);
          const view = goFishModule.viewFor(state, active);
          const action = bots[activeIdx]!.chooseAction(view, legal, rng);
          state = goFishModule.apply(state, action, rng).state;
        }

        expect(goFishModule.isMatchOver(state, config)).toBe(true);
      }
    },
  );

  it(
    'completes 10,000 Solitaire bot games with zero illegal moves',
    { timeout: 60_000 },
    () => {
      const bots = [
        createSolitaireBot('hard'),
        createSolitaireBot('medium'),
        createSolitaireBot('easy'),
      ];
      const config = solitaireModule.defaultConfig;

      for (let i = 0; i < SIM_COUNT; i += 1) {
        const rng = createRng(`sol-sim-${i}`);
        let state = solitaireModule.init(['solo'], config, rng);
        const bot = bots[i % bots.length]!;

        while (!solitaireModule.isMatchOver(state, config)) {
          const legal = solitaireModule.legalActions(state, 'solo');
          const view = solitaireModule.viewFor(state, 'solo');
          const action = bot.chooseAction(view, legal, rng);
          state = solitaireModule.apply(state, action, rng).state;
        }

        expect(solitaireModule.isMatchOver(state, config)).toBe(true);
      }
    },
  );
});
