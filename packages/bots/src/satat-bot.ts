import {
  getSatatCardStrength,
  getSatatPartner,
  getSatatTeam,
  isTwoOfHearts,
  type SatatAction,
  type SatatViewData,
} from '@card-game/engine';
import {
  SUITS,
  type PlayerView,
  type Rng,
  type SatatSignalId,
  type StandardCard,
} from '@card-game/shared';
import type { Bot, BotDifficulty } from './types.js';

export type SatatView = PlayerView<SatatViewData>;

function getHandCards(view: SatatView): Map<string, StandardCard> {
  const map = new Map<string, StandardCard>();
  for (const c of view.data.hand) {
    if ('suit' in c) map.set(c.id, c);
  }
  return map;
}

function chooseHeuristicPlay(view: SatatView, playActions: Extract<SatatAction, { type: 'play_card' }>[]): SatatAction {
  const { data, viewer } = view;
  const handMap = getHandCards(view);
  const myTeam = getSatatTeam(data.players, viewer);
  const partner = getSatatPartner(data.players, viewer);
  const partnerSignal = [...data.recentSignals].reverse().find((s) => s.player === partner);
  const trump = data.trumpSuit;

  const cards = playActions
    .map((a) => ({ action: a, card: handMap.get(a.cardId)! }))
    .filter((x) => Boolean(x.card));
  if (cards.length === 0) return playActions[0]!;

  // Leading
  if (data.currentTrick.length === 0) {
    // If partner signaled Vire, switch to trump if available
    if (partnerSignal?.signal === 'vire' && trump) {
      const lowTrump = cards
        .filter((x) => x.card.suit === trump && !isTwoOfHearts(x.card))
        .sort((a, b) => getSatatCardStrength(a.card) - getSatatCardStrength(b.card))[0];
      if (lowTrump) return lowTrump.action;
    }
    // Lead highest non-trump winner, else lowest non-2H card
    const nonTrump = cards
      .filter((x) => x.card.suit !== trump && !isTwoOfHearts(x.card))
      .sort((a, b) => getSatatCardStrength(b.card) - getSatatCardStrength(a.card));
    if (nonTrump[0] && getSatatCardStrength(nonTrump[0].card) >= 13) {
      return nonTrump[0].action;
    }
    const sorted = [...cards].sort((a, b) => {
      const sa = (isTwoOfHearts(a.card) ? 500 : a.card.suit === trump ? 200 : 0) + getSatatCardStrength(a.card);
      const sb = (isTwoOfHearts(b.card) ? 500 : b.card.suit === trump ? 200 : 0) + getSatatCardStrength(b.card);
      return sa - sb;
    });
    return sorted[0]!.action;
  }

  // Following
  const ledSuit = data.currentTrick[0]!.card.suit;
  let currentBest = data.currentTrick[0]!;
  for (const entry of data.currentTrick.slice(1)) {
    if (isTwoOfHearts(currentBest.card)) break;
    if (isTwoOfHearts(entry.card)) {
      currentBest = entry;
      continue;
    }
    const curTrump = trump && currentBest.card.suit === trump;
    const entTrump = trump && entry.card.suit === trump;
    if (entTrump && !curTrump) currentBest = entry;
    else if (entTrump === curTrump && entry.card.suit === currentBest.card.suit) {
      if (getSatatCardStrength(entry.card) > getSatatCardStrength(currentBest.card)) {
        currentBest = entry;
      }
    }
  }

  const partnerWinning = getSatatTeam(data.players, currentBest.player) === myTeam;
  if (partnerWinning && partnerSignal?.signal !== 'pile') {
    // Dump cheapest non-trump / non-2H card
    const sorted = [...cards].sort((a, b) => {
      const sa = (isTwoOfHearts(a.card) ? 500 : a.card.suit === trump ? 200 : 0) + getSatatCardStrength(a.card);
      const sb = (isTwoOfHearts(b.card) ? 500 : b.card.suit === trump ? 200 : 0) + getSatatCardStrength(b.card);
      return sa - sb;
    });
    return sorted[0]!.action;
  }

  // Try to win cheaply
  const winningOptions = cards.filter(({ card }) => {
    if (isTwoOfHearts(currentBest.card)) return false;
    if (isTwoOfHearts(card)) return true;
    const bestTrump = trump && currentBest.card.suit === trump;
    const cardTrump = trump && card.suit === trump;
    if (cardTrump && !bestTrump) return true;
    if (cardTrump && bestTrump) return getSatatCardStrength(card) > getSatatCardStrength(currentBest.card);
    if (!bestTrump && card.suit === ledSuit) {
      return getSatatCardStrength(card) > getSatatCardStrength(currentBest.card);
    }
    return false;
  });

  if (winningOptions.length > 0) {
    winningOptions.sort((a, b) => {
      const sa = (isTwoOfHearts(a.card) ? 500 : a.card.suit === trump ? 200 : 0) + getSatatCardStrength(a.card);
      const sb = (isTwoOfHearts(b.card) ? 500 : b.card.suit === trump ? 200 : 0) + getSatatCardStrength(b.card);
      return sa - sb;
    });
    return winningOptions[0]!.action;
  }

  // Cannot win: throw cheapest card
  const sorted = [...cards].sort((a, b) => {
    const sa = (isTwoOfHearts(a.card) ? 500 : a.card.suit === trump ? 200 : 0) + getSatatCardStrength(a.card);
    const sb = (isTwoOfHearts(b.card) ? 500 : b.card.suit === trump ? 200 : 0) + getSatatCardStrength(b.card);
    return sa - sb;
  });
  return sorted[0]!.action;
}

function chooseHardIsmctsPlay(
  view: SatatView,
  playActions: Extract<SatatAction, { type: 'play_card' }>[],
  rng: Rng,
): SatatAction {
  if (playActions.length <= 1) return playActions[0]!;
  const { data, viewer } = view;
  const handMap = getHandCards(view);
  const seenIds = new Set<string>();
  for (const c of handMap.values()) seenIds.add(c.id);
  for (const t of data.trickHistory) for (const e of t.cards) seenIds.add(e.card.id);
  for (const e of data.currentTrick) seenIds.add(e.card.id);

  // Build unseen pool of standard cards for determinization
  const unseenPool: StandardCard[] = [];
  for (const suit of SUITS) {
    for (const rank of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const) {
      const id = `d0-${suit}-${rank}`;
      if (!seenIds.has(id)) unseenPool.push({ id, kind: 'standard', deckIndex: 0, suit, rank });
    }
  }

  const myTeam = getSatatTeam(data.players, viewer);
  const myIndex = data.players.indexOf(viewer);
  const trump = data.trumpSuit;
  const samples = 12;
  const scores = new Map<string, number>();

  for (const act of playActions) scores.set(act.cardId, 0);

  for (let s = 0; s < samples; s += 1) {
    const shuffled = rng.shuffle(unseenPool);
    let cursor = 0;
    const sampledHands: Record<string, StandardCard[]> = {};
    for (const p of data.players) {
      if (p === viewer) continue;
      const cnt = data.handCounts[p] ?? 0;
      sampledHands[p] = shuffled.slice(cursor, cursor + cnt);
      cursor += cnt;
    }

    for (const act of playActions) {
      const myCard = handMap.get(act.cardId);
      if (!myCard) continue;
      const trick = [...data.currentTrick, { player: viewer, card: myCard }];
      let idx = (myIndex + 1) % 4;
      while (trick.length < 4) {
        const opp = data.players[idx]!;
        const oppHand = sampledHands[opp] ?? [];
        const leadSuit = trick[0]!.card.suit;
        const follow = oppHand.filter((c) => c.suit === leadSuit);
        const pickPool = follow.length > 0 ? follow : oppHand;
        const picked = pickPool[0] ?? myCard;
        trick.push({ player: opp, card: picked });
        idx = (idx + 1) % 4;
      }

      // Evaluate sampled trick winner
      let best = trick[0]!;
      for (const e of trick.slice(1)) {
        if (isTwoOfHearts(best.card)) break;
        if (isTwoOfHearts(e.card)) {
          best = e;
          continue;
        }
        const bT = trump && best.card.suit === trump;
        const eT = trump && e.card.suit === trump;
        if (eT && !bT) best = e;
        else if (eT === bT && e.card.suit === best.card.suit) {
          if (getSatatCardStrength(e.card) > getSatatCardStrength(best.card)) best = e;
        }
      }
      const winBonus = getSatatTeam(data.players, best.player) === myTeam ? 10 : -2;
      const conservationBonus = isTwoOfHearts(myCard) ? -4 : myCard.suit === trump ? -1.5 : 0;
      scores.set(act.cardId, (scores.get(act.cardId) ?? 0) + winBonus + conservationBonus);
    }
  }

  let bestAct = playActions[0]!;
  let bestVal = -Infinity;
  for (const act of playActions) {
    const val = scores.get(act.cardId) ?? 0;
    if (val > bestVal) {
      bestVal = val;
      bestAct = act;
    }
  }
  return bestAct;
}

export function maybeBotSatatSignal(view: SatatView, rng: Rng): SatatSignalId | null {
  if (view.phase !== 'play' || view.data.currentTrick.length > 0) return null;
  if (rng.next() > 0.25) return null;
  const hand = [...getHandCards(view).values()];
  if (hand.some((c) => c.rank === 'A')) return 'pile';
  if (view.data.trumpSuit && hand.filter((c) => c.suit === view.data.trumpSuit).length >= 3) {
    return 'vire';
  }
  return null;
}

export function createSatatBot(difficulty: BotDifficulty): Bot<SatatView, SatatAction> {
  return {
    difficulty,
    chooseAction(view, legalActions, rng) {
      if (legalActions.length === 0) throw new Error('No legal actions for Satat bot');
      if (difficulty === 'easy') {
        return legalActions[rng.nextInt(legalActions.length)]!;
      }

      if (view.phase === 'call_trump') {
        const callActions = legalActions.filter(
          (a): a is Extract<SatatAction, { type: 'call_trump' }> => a.type === 'call_trump',
        );
        const counts: Record<string, number> = { spades: 0, hearts: 0, clubs: 0, diamonds: 0 };
        for (const c of getHandCards(view).values()) {
          counts[c.suit] = (counts[c.suit] ?? 0) + getSatatCardStrength(c);
        }
        return (
          callActions.sort((a, b) => (counts[b.suit] ?? 0) - (counts[a.suit] ?? 0))[0] ??
          legalActions[0]!
        );
      }

      if (view.phase === 'kapot_decision') {
        if (difficulty === 'hard') {
          const hand = [...getHandCards(view).values()];
          const strongCount = hand.filter(
            (c) => isTwoOfHearts(c) || c.suit === view.data.trumpSuit || c.rank === 'A',
          ).length;
          if (strongCount >= 3) {
            const push = legalActions.find((a) => a.type === 'kapot_push');
            if (push) return push;
          }
        }
        return legalActions.find((a) => a.type === 'kapot_stop') ?? legalActions[0]!;
      }

      const playActions = legalActions.filter(
        (a): a is Extract<SatatAction, { type: 'play_card' }> => a.type === 'play_card',
      );
      if (playActions.length > 0) {
        if (difficulty === 'hard') {
          return chooseHardIsmctsPlay(view, playActions, rng);
        }
        return chooseHeuristicPlay(view, playActions);
      }

      return legalActions[0]!;
    },
  };
}
