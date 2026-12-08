import { describe, expect, it } from 'vitest';
import { createRng, highCardModule } from '@card-game/engine';
import { getHighCardHint } from '../index.js';

describe('getHighCardHint', () => {
  it('provides a valid legal hint at every decision point and returns null when off', () => {
    const players = ['p1', 'p2'];
    const config = { ...highCardModule.defaultConfig, targetScore: 2 };
    const rng = createRng('hint-seed-1');
    let state = highCardModule.init(players, config, rng);

    let steps = 0;
    while (!highCardModule.isMatchOver(state, config)) {
      steps += 1;
      expect(steps).toBeLessThan(100);

      for (const player of players) {
        const legal = highCardModule.legalActions(state, player);
        if (legal.length === 0) {
          continue;
        }
        const view = highCardModule.viewFor(state, player);
        expect(getHighCardHint(view, legal, 'off')).toBeNull();

        const basic = getHighCardHint(view, legal, 'basic');
        const full = getHighCardHint(view, legal, 'full');
        expect(basic?.recommendedAction).not.toBeNull();
        expect(full?.recommendedAction).not.toBeNull();
        expect(legal).toContainEqual(basic!.recommendedAction);
        expect(legal).toContainEqual(full!.recommendedAction);

        state = highCardModule.apply(state, full!.recommendedAction!, rng).state;
      }
    }
  });
});
