import type { SolitaireAction, SolitaireView } from '@card-game/engine';
import { getSolitaireHint } from '@card-game/hints';
import type { Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createSolitaireBot(
  difficulty: BotDifficulty = 'medium',
): Bot<SolitaireView, SolitaireAction> {
  return {
    difficulty,
    chooseAction(
      view: SolitaireView,
      legalActions: readonly SolitaireAction[],
      rng: Rng,
    ): SolitaireAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Solitaire bot');
      }

      const resignAction = legalActions.find((a) => a.type === 'resign');

      // Guard against infinite draw/redeal loops in automated simulations
      if (view.data.moves >= 220 && resignAction) {
        return resignAction;
      }

      if (difficulty === 'easy') {
        const nonResign = legalActions.filter(
          (a) => a.type !== 'resign' && a.type !== 'undo',
        );
        if (nonResign.length === 0 || view.data.moves >= 80) {
          return resignAction ?? legalActions[0]!;
        }
        return nonResign[rng.nextInt(nonResign.length)]!;
      }

      if (difficulty === 'medium' && rng.next() < 0.25) {
        const nonResign = legalActions.filter(
          (a) => a.type !== 'resign' && a.type !== 'undo' && a.type !== 'foundation_to_tableau',
        );
        if (nonResign.length > 0) {
          return nonResign[rng.nextInt(nonResign.length)]!;
        }
      }

      const hint = getSolitaireHint(view, legalActions, 'full');
      if (hint?.recommendedAction) {
        return hint.recommendedAction;
      }

      return resignAction ?? legalActions[0]!;
    },
  };
}
