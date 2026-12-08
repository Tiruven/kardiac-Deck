import { describe, expect, it } from 'vitest';
import { createRng, highCardModule } from '@card-game/engine';
import { createHighCardBot } from '../index.js';

describe('highCardBot', () => {
  it.each([2, 4, 6])('completes a full %i-player match with zero illegal moves', (playerCount) => {
    const players = Array.from({ length: playerCount }, (_, idx) => `bot-${idx + 1}`);
    const config = { ...highCardModule.defaultConfig, targetScore: 3 };
    const rng = createRng(`bot-match-${playerCount}`);
    let state = highCardModule.init(players, config, rng);

    const bots = new Map(
      players.map((p, idx) => [
        p,
        createHighCardBot(idx % 2 === 0 ? 'medium' : 'easy'),
      ]),
    );

    let safetyCounter = 0;
    while (!highCardModule.isMatchOver(state, config)) {
      safetyCounter += 1;
      expect(safetyCounter).toBeLessThan(500);

      if (state.phase === 'playing') {
        for (const player of players) {
          const legal = highCardModule.legalActions(state, player);
          if (legal.length === 0) {
            continue;
          }
          const view = highCardModule.viewFor(state, player);
          const chosen = bots.get(player)!.chooseAction(view, legal, rng);
          state = highCardModule.apply(state, chosen, rng).state;
        }
      } else if (state.phase === 'round_over') {
        const leader = players[0]!;
        const legal = highCardModule.legalActions(state, leader);
        const view = highCardModule.viewFor(state, leader);
        const chosen = bots.get(leader)!.chooseAction(view, legal, rng);
        state = highCardModule.apply(state, chosen, rng).state;
      }
    }

    expect(highCardModule.isMatchOver(state, config)).toBe(true);
    expect(state.phase).toBe('match_over');
  });
});
