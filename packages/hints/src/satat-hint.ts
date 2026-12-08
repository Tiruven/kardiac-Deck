import {
  getSatatCardStrength,
  getSatatPartner,
  getSatatTeam,
  isTwoOfHearts,
  type SatatAction,
  type SatatViewData,
} from '@card-game/engine';
import type { PlayerView, StandardCard } from '@card-game/shared';
import type { Hint, HintLevel } from './types.js';

export type SatatView = PlayerView<SatatViewData>;

export function getSatatHint(
  view: SatatView,
  legalActions: readonly SatatAction[],
  level: HintLevel,
): Hint<SatatAction> | null {
  if (level === 'off' || legalActions.length === 0) return null;

  const { data, viewer } = view;
  const playActions = legalActions.filter(
    (a): a is Extract<SatatAction, { type: 'play_card' }> => a.type === 'play_card',
  );
  const highlightCardIds = playActions.map((a) => a.cardId);

  if (view.phase === 'call_trump') {
    const suitCounts: Record<string, number> = { spades: 0, hearts: 0, clubs: 0, diamonds: 0 };
    for (const c of data.hand) {
      if ('suit' in c) suitCounts[c.suit] = (suitCounts[c.suit] ?? 0) + 1;
    }
    const callActions = legalActions.filter(
      (a): a is Extract<SatatAction, { type: 'call_trump' }> => a.type === 'call_trump',
    );
    const best =
      callActions.sort((a, b) => (suitCounts[b.suit] ?? 0) - (suitCounts[a.suit] ?? 0))[0] ??
      legalActions[0]!;
    return {
      recommendedAction: best,
      reasonKey: 'games.satat.hints.callTrump',
      reasonParams: { suit: best.type === 'call_trump' ? best.suit : 'spades' },
      highlightCardIds: [],
    };
  }

  if (view.phase === 'kapot_decision') {
    return {
      recommendedAction: legalActions[0]!,
      reasonKey: 'games.satat.hints.kapotDecision',
      reasonParams: {},
      highlightCardIds: [],
    };
  }

  if (playActions.length === 0) {
    return {
      recommendedAction: legalActions[0]!,
      reasonKey: 'games.satat.hints.defaultMove',
      reasonParams: {},
      highlightCardIds: [],
    };
  }

  const myTeam = getSatatTeam(data.players, viewer);
  const tricksNeeded = Math.max(0, 7 - data.teamTricks[myTeam]);

  let trumpsPlayed = 0;
  for (const t of data.trickHistory) {
    for (const entry of t.cards) {
      if (entry.card.suit === data.trumpSuit || isTwoOfHearts(entry.card)) trumpsPlayed += 1;
    }
  }
  for (const entry of data.currentTrick) {
    if (entry.card.suit === data.trumpSuit || isTwoOfHearts(entry.card)) trumpsPlayed += 1;
  }
  const trumpRemaining = Math.max(0, 14 - trumpsPlayed);

  const handMap = new Map<string, StandardCard>();
  for (const c of data.hand) {
    if ('suit' in c) handMap.set(c.id, c);
  }

  // Suggest lowest-winning card if possible, else lowest non-2H card
  let suggested = playActions[0]!;
  let bestScore = Infinity;
  for (const act of playActions) {
    const card = handMap.get(act.cardId);
    if (!card) continue;
    const isTrump = card.suit === data.trumpSuit;
    const score =
      (isTwoOfHearts(card) ? 500 : isTrump ? 200 : 0) + getSatatCardStrength(card);
    if (score < bestScore) {
      bestScore = score;
      suggested = act;
    }
  }

  const partner = getSatatPartner(data.players, viewer);
  const partnerSignal = [...data.recentSignals].reverse().find((s) => s.player === partner);

  if (partnerSignal && level === 'full') {
    return {
      recommendedAction: suggested,
      reasonKey: 'games.satat.hints.playWithSignal',
      reasonParams: {
        signal: partnerSignal.signal,
        trumpRemaining,
        tricksNeeded,
      },
      highlightCardIds,
    };
  }

  return {
    recommendedAction: suggested,
    reasonKey: level === 'full' ? 'games.satat.hints.playFull' : 'games.satat.hints.playBasic',
    reasonParams: { trumpRemaining, tricksNeeded },
    highlightCardIds,
  };
}
