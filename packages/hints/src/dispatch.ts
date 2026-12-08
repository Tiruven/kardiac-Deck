import type {
  BlackjackAction,
  BlackjackView,
  CheatAction,
  CheatView,
  DutchAction,
  DutchView,
  GoFishAction,
  GoFishView,
  HighCardAction,
  HighCardView,
  HoldemAction,
  HoldemView,
  PrezidanAction,
  PrezidanView,
  RomiAction,
  SatatAction,
  FammePAction,
  SolitaireAction,
  SolitaireView,
} from '@card-game/engine';
import type { PlayerView } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';
import { getHighCardHint } from './high-card-hint.js';
import { getBlackjackHint } from './blackjack-hint.js';
import { getGoFishHint } from './go-fish-hint.js';
import { getSolitaireHint } from './solitaire-hint.js';
import { getHoldemHint } from './holdem-hint.js';
import { getCheatHint } from './cheat-hint.js';
import { getDutchHint } from './dutch-hint.js';
import { getPrezidanHint } from './prezidan-hint.js';
import { getSatatHint, type SatatView } from './satat-hint.js';
import { getRomiHint, type RomiView } from './romi-hint.js';
import { getFammePHint, type FammePView } from './famme-p-hint.js';

export function getHintForGame(
  gameId: string,
  view: PlayerView,
  legalActions: readonly unknown[],
  level: HintLevel,
): Hint<unknown> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }
  switch (gameId) {
    case 'blackjack':
      return getBlackjackHint(
        view as BlackjackView,
        legalActions as readonly BlackjackAction[],
        level,
      );
    case 'go-fish':
      return getGoFishHint(
        view as GoFishView,
        legalActions as readonly GoFishAction[],
        level,
      );
    case 'solitaire':
      return getSolitaireHint(
        view as SolitaireView,
        legalActions as readonly SolitaireAction[],
        level,
      );
    case 'high-card':
      return getHighCardHint(
        view as HighCardView,
        legalActions as readonly HighCardAction[],
        level,
      );
    case 'texas-holdem':
      return getHoldemHint(
        view as HoldemView,
        legalActions as readonly HoldemAction[],
        level,
      );
    case 'cheat':
      return getCheatHint(
        view as CheatView,
        legalActions as readonly CheatAction[],
        level,
      );
    case 'dutch':
      return getDutchHint(
        view as DutchView,
        legalActions as readonly DutchAction[],
        level,
      );
    case 'prezidan':
      return getPrezidanHint(
        view as PrezidanView,
        legalActions as readonly PrezidanAction[],
        level,
      );
    case 'satat':
      return getSatatHint(
        view as SatatView,
        legalActions as readonly SatatAction[],
        level,
      );
    case 'romi':
      return getRomiHint(
        view as RomiView,
        legalActions as readonly RomiAction[],
        level,
      );
    case 'famme-p':
      return getFammePHint(
        view as FammePView,
        legalActions as readonly FammePAction[],
        level,
      );
    default:
      return null;
  }
}
