import { describe, expect, it } from 'vitest';
import { createRng, fammePModule, romiModule, satatModule } from '@card-game/engine';
import { getHintForGame } from '../index.js';

describe('Phase 6 & 7 Hints', () => {
  it('provides Satat trump, trick play, and partner signal hints', () => {
    const rng = createRng('hint-satat');
    let state = satatModule.init(['p1', 'p2', 'p3', 'p4'], satatModule.defaultConfig, rng);
    const trumpHint = getHintForGame(
      'satat',
      satatModule.viewFor(state, 'p2'),
      satatModule.legalActions(state, 'p2'),
      'full',
    );
    expect(trumpHint?.recommendedAction).toMatchObject({ type: 'call_trump' });

    state = satatModule.apply(state, { type: 'call_trump', player: 'p2', suit: 'spades' }, rng).state;
    state = satatModule.apply(state, { type: 'send_signal', player: 'p4', signal: 'pile' }, rng).state;
    const playHint = getHintForGame(
      'satat',
      satatModule.viewFor(state, 'p2'),
      satatModule.legalActions(state, 'p2'),
      'full',
    );
    expect(playHint?.highlightCardIds?.length ?? 0).toBeGreaterThan(0);
    expect(playHint?.reasonKey).toBe('games.satat.hints.playWithSignal');
  });

  it('provides Romi draw/discard hints and Famme P pair hints', () => {
    const rng = createRng('hint-romi-famme');
    const romiState = romiModule.init(['p1', 'p2'], romiModule.defaultConfig, rng);
    const drawHint = getHintForGame(
      'romi',
      romiModule.viewFor(romiState, 'p1'),
      romiModule.legalActions(romiState, 'p1'),
      'basic',
    );
    expect(drawHint?.reasonKey).toBe('games.romi.hints.drawTurn');

    const fammeState = fammePModule.init(['p1', 'p2', 'p3'], fammePModule.defaultConfig, rng);
    const actor = fammeState.players[fammeState.currentPlayerIndex]!;
    const fammeHint = getHintForGame(
      'famme-p',
      fammePModule.viewFor(fammeState, actor),
      fammePModule.legalActions(fammeState, actor),
      'basic',
    );
    expect(fammeHint).not.toBeNull();
  });
});
