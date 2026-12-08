import { describe, expect, it } from 'vitest';
import {
  cheatModule,
  createRng,
  dutchModule,
  prezidanModule,
  texasHoldemModule,
  type AnyGameModule,
} from '@card-game/engine';
import { getHintForGame } from '../index.js';

function verifyHintsForModule(mod: AnyGameModule, players: string[], seed: string, maxSteps = 80) {
  const rng = createRng(seed);
  let state = mod.init(players, mod.defaultConfig, rng);

  for (let step = 0; step < maxSteps && !mod.isMatchOver(state, mod.defaultConfig); step += 1) {
    let acted = false;
    for (const p of players) {
      const legal = mod.legalActions(state, p);
      if (legal.length === 0) continue;
      const view = mod.viewFor(state, p);
      const hint = getHintForGame(mod.id, view, legal, 'full');
      expect(hint?.recommendedAction).not.toBeNull();
      expect(legal).toContainEqual(hint!.recommendedAction);
      state = mod.apply(state, hint!.recommendedAction!, rng).state;
      acted = true;
      break;
    }
    if (!acted) break;
  }
}

describe('Phase 5 Hints', () => {
  it('provides a legal Full hint at every decision point for Holdem, Cheat, Dutch, and Prezidan', () => {
    verifyHintsForModule(texasHoldemModule, ['p1', 'p2', 'p3'], 'hint-holdem');
    verifyHintsForModule(cheatModule, ['p1', 'p2', 'p3'], 'hint-cheat');
    verifyHintsForModule(dutchModule, ['p1', 'p2', 'p3'], 'hint-dutch');
    verifyHintsForModule(prezidanModule, ['p1', 'p2', 'p3', 'p4'], 'hint-prez');
  });
});
