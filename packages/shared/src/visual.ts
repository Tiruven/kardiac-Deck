import { z } from 'zod';

export const ANIMATION_SPEEDS = ['normal', 'fast', 'skip'] as const;
export type AnimationSpeed = (typeof ANIMATION_SPEEDS)[number];

export const animationSpeedSchema = z.enum(ANIMATION_SPEEDS);

export interface CardVisualSettings {
  readonly animationSpeed: AnimationSpeed;
  readonly fourColorDeck: boolean;
  readonly largeCards: boolean;
  readonly colorblindSuits: boolean;
  readonly reducedMotion: boolean;
}

export const DEFAULT_CARD_VISUAL_SETTINGS: CardVisualSettings = {
  animationSpeed: 'normal',
  fourColorDeck: false,
  largeCards: false,
  colorblindSuits: false,
  reducedMotion: false,
};
