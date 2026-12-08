import type { Transition, Variants } from 'framer-motion';
import type { AnimationSpeed } from '@card-game/shared';

export type CardAnimationKind = 'deal' | 'flip' | 'slide' | 'snap' | 'winGlow';

const BASE_DURATIONS: Record<CardAnimationKind, number> = {
  deal: 0.28,
  flip: 0.34,
  slide: 0.24,
  snap: 0.18,
  winGlow: 0.9,
};

export function getAnimationDuration(
  speed: AnimationSpeed,
  reducedMotion: boolean,
  baseSeconds: number,
): number {
  if (speed === 'skip' || reducedMotion) {
    return 0;
  }
  if (speed === 'fast') {
    return Number((baseSeconds * 0.45).toFixed(3));
  }
  return baseSeconds;
}

export function getCardTransition(
  speed: AnimationSpeed,
  reducedMotion: boolean,
  kind: CardAnimationKind,
): Transition {
  const duration = getAnimationDuration(speed, reducedMotion, BASE_DURATIONS[kind]);
  if (duration === 0) {
    return { duration: 0 };
  }
  if (kind === 'snap') {
    return { type: 'spring', stiffness: 460, damping: 24, duration };
  }
  if (kind === 'winGlow') {
    return { duration, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' };
  }
  return { duration, ease: [0.22, 1, 0.36, 1] };
}

export const cardMotionVariants: Variants = {
  idle: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 },
  deal: {
    opacity: [0, 1],
    y: [-28, 0],
    scale: [0.85, 1],
  },
  slide: {
    opacity: [0.6, 1],
    x: [-24, 0],
  },
  snap: {
    scale: [1.14, 0.96, 1],
    y: [-8, 0],
  },
};
