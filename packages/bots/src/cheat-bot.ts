import type { CheatAction, CheatView } from '@card-game/engine';
import type { Rng } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export function createCheatBot(
  difficulty: BotDifficulty = 'medium',
): Bot<CheatView, CheatAction> {
  return {
    difficulty,
    chooseAction(
      view: CheatView,
      legalActions: readonly CheatAction[],
      rng: Rng,
    ): CheatAction {
      if (legalActions.length === 0) {
        throw new Error('No legal actions for Cheat bot');
      }

      if (difficulty === 'easy') {
        if (view.phase === 'challenge') {
          const pass = legalActions.find((a) => a.type === 'pass_challenge');
          const call = legalActions.find((a) => a.type === 'call_cheat');
          if (pass && call) {
            return rng.next() < 0.2 ? call : pass;
          }
        }
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      const requiredRank = view.data.requiredRank;
      const matchingIds = new Set(
        view.data.hand
          .filter((c) => c.kind === 'joker' || c.rank === requiredRank)
          .map((c) => c.id),
      );

      if (view.phase === 'challenge') {
        const call = legalActions.find((a) => a.type === 'call_cheat');
        const pass = legalActions.find((a) => a.type === 'pass_challenge') ?? legalActions[0]!;
        const claim = view.data.lastClaim;
        if (!claim || !call) return pass;

        const deckMult =
          view.data.config.deckCountMode === '2' ||
          (view.data.config.deckCountMode === 'auto' && view.data.players.length > 5)
            ? 2
            : 1;
        const unseen = Math.max(0, 4 * deckMult - matchingIds.size);

        if (claim.count > unseen) {
          return call;
        }
        if (difficulty === 'hard' && claim.count >= 3 && rng.next() < 0.35) {
          return call;
        }
        return pass;
      }

      const plays = legalActions.filter(
        (a): a is Extract<CheatAction, { type: 'play_claim' }> => a.type === 'play_claim',
      );
      const truthful = plays
        .filter((a) => a.cardIds.every((id) => matchingIds.has(id)))
        .sort((a, b) => b.cardIds.length - a.cardIds.length);

      if (truthful.length > 0) {
        return truthful[0]!;
      }
      return plays[0] ?? legalActions[0]!;
    },
  };
}
