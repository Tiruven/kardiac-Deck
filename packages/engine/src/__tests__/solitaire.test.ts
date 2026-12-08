import { describe, expect, it } from 'vitest';
import {
  createRng,
  createSolitaireTutorial,
  solitaireModule,
} from '../index.js';

describe('solitaireModule', () => {
  it('hides stock and faceDown tableau cards in viewFor', () => {
    const rng = createRng('sol-privacy');
    const state = solitaireModule.init(['solo'], solitaireModule.defaultConfig, rng);
    const view = solitaireModule.viewFor(state, 'solo');
    const serialized = JSON.stringify(view);

    for (const stockCard of state.stock) {
      expect(serialized).not.toContain(stockCard.id);
    }
    for (const col of state.tableau) {
      for (const hiddenCard of col.faceDown) {
        expect(serialized).not.toContain(hiddenCard.id);
      }
    }
  });

  it('supports draw, undo, vegas scoring, and drawCount=3', () => {
    const rng = createRng('sol-rules');
    const config = {
      ...solitaireModule.defaultConfig,
      drawCount: '3' as const,
      scoringMode: 'vegas' as const,
      allowUndo: true,
    };
    const s0 = solitaireModule.init(['solo'], config, rng);
    expect(s0.score).toBe(-52);

    const s1 = solitaireModule.apply(s0, { type: 'draw', player: 'solo' }, rng).state;
    expect(s1.waste).toHaveLength(3);
    expect(s1.stock).toHaveLength(21);

    const s2 = solitaireModule.apply(s1, { type: 'undo', player: 'solo' }, rng).state;
    expect(s2.waste).toHaveLength(0);
    expect(s2.stock).toHaveLength(24);
  });

  it('runs solitaireTutorial end-to-end on the real engine', () => {
    const tut = createSolitaireTutorial();
    let state = tut.createInitialState();
    const rng = createRng('tut-sol');
    for (const step of tut.steps) {
      const legal = solitaireModule.legalActions(state, step.action.player);
      expect(legal).toContainEqual(step.action);
      state = solitaireModule.apply(state, step.action, rng).state;
    }
    expect(state.foundations.spades).toHaveLength(1);
    expect(state.waste).toHaveLength(1);
  });
});
