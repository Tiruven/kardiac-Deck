import { describe, expect, it } from 'vitest';
import { getAnimationDuration, getCardTransition, getSuitStyle } from '../index.js';

describe('ui-cards animations', () => {
  it('computes durations for normal, fast, skip, and reducedMotion', () => {
    expect(getAnimationDuration('normal', false, 0.4)).toBe(0.4);
    expect(getAnimationDuration('fast', false, 0.4)).toBeCloseTo(0.18, 3);
    expect(getAnimationDuration('skip', false, 0.4)).toBe(0);
    expect(getAnimationDuration('normal', true, 0.4)).toBe(0);

    expect(getCardTransition('skip', false, 'flip')).toEqual({ duration: 0 });
    expect(getCardTransition('normal', true, 'deal')).toEqual({ duration: 0 });
  });

  it('returns distinct colors in four-color and colorblind modes', () => {
    const fourColor = {
      spades: getSuitStyle('spades', { fourColorDeck: true, colorblindSuits: false }).colorHex,
      hearts: getSuitStyle('hearts', { fourColorDeck: true, colorblindSuits: false }).colorHex,
      diamonds: getSuitStyle('diamonds', { fourColorDeck: true, colorblindSuits: false }).colorHex,
      clubs: getSuitStyle('clubs', { fourColorDeck: true, colorblindSuits: false }).colorHex,
    };
    expect(new Set(Object.values(fourColor)).size).toBe(4);

    const colorblind = {
      spades: getSuitStyle('spades', { fourColorDeck: false, colorblindSuits: true }).colorHex,
      hearts: getSuitStyle('hearts', { fourColorDeck: false, colorblindSuits: true }).colorHex,
      diamonds: getSuitStyle('diamonds', { fourColorDeck: false, colorblindSuits: true }).colorHex,
      clubs: getSuitStyle('clubs', { fourColorDeck: false, colorblindSuits: true }).colorHex,
    };
    expect(new Set(Object.values(colorblind)).size).toBe(4);
  });
});
