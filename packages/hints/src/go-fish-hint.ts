import type { GoFishAction, GoFishTurnRecord, GoFishView } from '@card-game/engine';
import type { PlayerId, Rank } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export function inferGoFishKnownRanks(
  history: readonly GoFishTurnRecord[],
  viewer: PlayerId,
  players: readonly PlayerId[],
): Map<PlayerId, Set<Rank>> {
  const known = new Map<PlayerId, Set<Rank>>();
  for (const p of players) {
    if (p !== viewer) {
      known.set(p, new Set());
    }
  }

  for (const record of history) {
    if (record.rank === null) {
      continue;
    }
    const rank = record.rank;
    if (record.asker !== viewer) {
      known.get(record.asker)?.add(rank);
    }
    if (record.gotCount > 0 && record.target && record.target !== viewer) {
      known.get(record.target)?.delete(rank);
    }
    for (const formed of record.booksFormed) {
      for (const set of known.values()) {
        set.delete(formed);
      }
    }
  }

  return known;
}

export function getGoFishHint(
  view: GoFishView,
  legalActions: readonly GoFishAction[],
  level: HintLevel,
): Hint<GoFishAction> | null {
  if (level === 'off' || legalActions.length === 0) {
    return null;
  }

  const fishAction = legalActions.find((a) => a.type === 'fish');
  if (fishAction) {
    return {
      recommendedAction: fishAction,
      reasonKey: 'games.goFish.hints.fish',
    };
  }

  const askActions = legalActions.filter(
    (a): a is Extract<GoFishAction, { type: 'ask' }> => a.type === 'ask',
  );
  if (askActions.length === 0) {
    return null;
  }

  const rankCounts = new Map<Rank, number>();
  for (const card of view.data.hand) {
    if (card.kind === 'standard') {
      rankCounts.set(card.rank, (rankCounts.get(card.rank) ?? 0) + 1);
    }
  }

  const knownMap = inferGoFishKnownRanks(view.data.history, view.viewer, view.data.players);

  let best = askActions[0]!;
  let bestScore = -1;
  let knownHit = false;

  for (const action of askActions) {
    const ownCount = rankCounts.get(action.rank) ?? 1;
    const isKnown = knownMap.get(action.target)?.has(action.rank) ?? false;
    const targetCards = view.data.handCounts[action.target] ?? 0;

    // Prioritize known match, then completing a book (ownCount 3), then more own copies
    const score =
      (isKnown ? 100 : 0) + ownCount * 15 + Math.min(targetCards, 7);
    if (score > bestScore) {
      bestScore = score;
      best = action;
      knownHit = isKnown;
    }
  }

  const highlightCardIds = view.data.hand
    .filter((c) => c.kind === 'standard' && c.rank === best.rank)
    .map((c) => c.id);

  return {
    recommendedAction: best,
    reasonKey: knownHit
      ? 'games.goFish.hints.askKnown'
      : level === 'full'
        ? 'games.goFish.hints.askBestFull'
        : 'games.goFish.hints.askBestBasic',
    reasonParams: {
      rank: best.rank,
      target: best.target,
    },
    highlightCardIds,
  };
}
