import {
  computeCardPoints,
  type RomiAction,
  type RomiViewData,
} from '@card-game/engine';
import type { Card, PlayerView } from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export type RomiView = PlayerView<RomiViewData>;

export function createRomiBot(difficulty: BotDifficulty): Bot<RomiView, RomiAction> {
  return {
    difficulty,
    chooseAction(view, legalActions, rng) {
      if (legalActions.length === 0) throw new Error('No legal actions for Romi bot');

      if (difficulty === 'easy') {
        const meldOrDiscard = legalActions.filter((a) => a.type !== 'meld' || rng.next() < 0.3);
        const pool = meldOrDiscard.length > 0 ? meldOrDiscard : legalActions;
        return pool[rng.nextInt(pool.length)]!;
      }

      if (view.phase === 'draw') {
        const top = view.data.topDiscard;
        if (difficulty === 'hard' && top && top.kind === 'standard') {
          const hand = view.data.hand.filter((c): c is Card => !('hidden' in c));
          const sameRank = hand.filter((c) => c.kind === 'standard' && c.rank === top.rank).length;
          if (sameRank >= 2) {
            const takeDiscard = legalActions.find((a) => a.type === 'draw_discard');
            if (takeDiscard) return takeDiscard;
          }
        }
        return (
          legalActions.find((a) => a.type === 'draw_stock') ??
          legalActions[0]!
        );
      }

      // Greedy meld & layoff first
      const meld = legalActions.find((a) => a.type === 'meld');
      if (meld) return meld;
      const layOff = legalActions.find((a) => a.type === 'lay_off');
      if (layOff) return layOff;

      // Discard highest deadwood card
      const discards = legalActions.filter(
        (a): a is Extract<RomiAction, { type: 'discard' }> => a.type === 'discard',
      );
      if (discards.length > 0) {
        const hand = view.data.hand.filter((c): c is Card => !('hidden' in c));
        const rankFreq = new Map<string, number>();
        for (const c of hand) {
          if (c.kind === 'standard') rankFreq.set(c.rank, (rankFreq.get(c.rank) ?? 0) + 1);
        }
        let best = discards[0]!;
        let bestScore = -Infinity;
        for (const act of discards) {
          const c = hand.find((x) => x.id === act.cardId);
          if (!c) continue;
          const keepPenalty =
            c.kind === 'joker'
              ? -30
              : c.kind === 'standard' && (rankFreq.get(c.rank) ?? 0) >= 2
                ? -12
                : 0;
          const score = computeCardPoints(c, 11) + keepPenalty;
          if (score > bestScore) {
            bestScore = score;
            best = act;
          }
        }
        return best;
      }

      return legalActions[0]!;
    },
  };
}
