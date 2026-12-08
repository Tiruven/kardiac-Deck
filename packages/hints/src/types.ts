import type { CardId } from '@card-game/shared';

export type HintLevel = 'off' | 'basic' | 'full';

export interface Hint<Action> {
  readonly recommendedAction: Action | null;
  readonly reasonKey: string;
  readonly reasonParams?: Record<string, string | number>;
  readonly highlightCardIds?: readonly CardId[];
}

export function resolveEffectiveHintLevel(requested: HintLevel, isRanked: boolean): HintLevel {
  return isRanked ? 'off' : requested;
}
