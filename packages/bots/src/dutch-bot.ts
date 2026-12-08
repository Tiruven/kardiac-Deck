import {
  getDutchCardPoints,
  type DutchAction,
  type DutchView,
} from '@card-game/engine';
import { isHiddenCard, type Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createDutchBot(
  difficulty: BotDifficulty = 'medium',
): Bot<DutchView, DutchAction> {
  return {
    difficulty,
    chooseAction(
      view: DutchView,
      legalActions: readonly DutchAction[],
      rng: Rng,
    ): DutchAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Dutch bot');
      }

      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const snapAction = legalActions.find((a) => a.type === 'snap');
      if (snapAction && (difficulty === 'hard' || rng.next() < 0.6)) {
        return snapAction;
      }
      const closeSnap = legalActions.find((a) => a.type === 'close_snap_window');
      if (closeSnap) return closeSnap;

      const knownPts = view.data.hand.reduce((sum, card) => {
        if (isHiddenCard(card)) return sum;
        return sum + getDutchCardPoints(card, view.data.config);
      }, 0);
      const allKnown = view.data.hand.every((c) => !isHiddenCard(c));

      if (allKnown && knownPts <= 6) {
        const callDutch = legalActions.find((a) => a.type === 'call_dutch');
        if (callDutch) return callDutch;
      }

      if (view.phase === 'drawn_stock' || view.phase === 'drawn_discard') {
        const drawnPts = view.data.drawnCard
          ? getDutchCardPoints(view.data.drawnCard, view.data.config)
          : 10;
        const discard = legalActions.find((a) => a.type === 'discard_drawn');
        if (discard && drawnPts >= 7) return discard;
        return legalActions.find((a) => a.type === 'swap_own') ?? legalActions[0]!;
      }

      return (
        legalActions.find((a) => a.type === 'draw_stock') ??
        legalActions.find((a) => a.type === 'skip_power') ??
        legalActions[0]!
      );
    },
  };
}
