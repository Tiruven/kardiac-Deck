import { z } from 'zod';
import {
  type DeckSpec,
  type GameEvent,
  type PlayerId,
  type PlayerView,
  type Rng,
  type ScoreDelta,
  type StandardCard,
  type Suit,
  type VisibleOrHiddenCard,
  withFieldMeta,
  withSchemaMeta,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';
import { findPossiblePairs, type PairRule } from '../shared/matching-melding.js';

export const fammePConfigSchema = withSchemaMeta(
  z.object({
    oddQueenSuit: withFieldMeta(
      z.enum(['spades', 'clubs', 'hearts', 'diamonds']).default('spades'),
      {
        labelKey: 'games.fammeP.settings.oddQueenSuit.label',
        descriptionKey: 'games.fammeP.settings.oddQueenSuit.description',
        optionLabelKeys: {
          spades: 'cards.suits.spades',
          clubs: 'cards.suits.clubs',
          hearts: 'cards.suits.hearts',
          diamonds: 'cards.suits.diamonds',
        },
        order: 1,
      },
    ),
    pairRule: withFieldMeta(z.enum(['rank_only', 'rank_and_color']).default('rank_only'), {
      labelKey: 'games.fammeP.settings.pairRule.label',
      optionLabelKeys: {
        rank_only: 'games.fammeP.settings.pairRule.options.rank_only',
        rank_and_color: 'games.fammeP.settings.pairRule.options.rank_and_color',
      },
      order: 2,
    }),
    matchMode: withFieldMeta(
      z.enum(['fixed_rounds', 'elimination_losses']).default('fixed_rounds'),
      {
        labelKey: 'games.fammeP.settings.matchMode.label',
        optionLabelKeys: {
          fixed_rounds: 'games.fammeP.settings.matchMode.options.fixed_rounds',
          elimination_losses: 'games.fammeP.settings.matchMode.options.elimination_losses',
        },
        order: 3,
      },
    ),
    fixedRounds: withFieldMeta(z.number().int().min(1).max(15).default(3), {
      labelKey: 'games.fammeP.settings.fixedRounds.label',
      step: 1,
      order: 4,
    }),
    lossLimit: withFieldMeta(z.number().int().min(1).max(10).default(3), {
      labelKey: 'games.fammeP.settings.lossLimit.label',
      step: 1,
      order: 5,
    }),
  }),
  {
    presets: [
      {
        id: 'proposed_default',
        labelKey: 'games.fammeP.presets.proposedDefault',
        values: { oddQueenSuit: 'spades', pairRule: 'rank_only', matchMode: 'fixed_rounds' },
      },
      {
        id: 'color_pairs',
        labelKey: 'games.fammeP.presets.colorPairs',
        values: { pairRule: 'rank_and_color' },
      },
    ],
  },
);

export type FammePConfig = z.infer<typeof fammePConfigSchema>;

export type FammePPhase = 'discard_pairs' | 'draw_neighbor' | 'round_over' | 'match_over';

export interface FammePState {
  readonly config: FammePConfig;
  readonly players: readonly PlayerId[];
  readonly phase: FammePPhase;
  readonly round: number;
  readonly turnPlayerIndex: number;
  readonly currentPlayerIndex: number;
  readonly hands: Readonly<Record<PlayerId, readonly StandardCard[]>>;
  readonly discardPile: readonly StandardCard[];
  readonly losses: Readonly<Record<PlayerId, number>>;
  readonly roundLoser: PlayerId | null;
  readonly lastDrawnCardId: string | null;
}

export type FammePAction =
  | {
      readonly type: 'discard_pair';
      readonly player: PlayerId;
      readonly cardIds: readonly [string, string];
    }
  | { readonly type: 'discard_all_pairs'; readonly player: PlayerId }
  | {
      readonly type: 'draw_from_neighbor';
      readonly player: PlayerId;
      readonly cardIndex: number;
    }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface FammePViewData {
  readonly players: readonly PlayerId[];
  readonly currentPlayer: PlayerId;
  readonly neighborPlayer: PlayerId | null;
  readonly neighborCardCount: number;
  readonly hand: readonly VisibleOrHiddenCard[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly discardCount: number;
  readonly losses: Readonly<Record<PlayerId, number>>;
  readonly roundLoser: PlayerId | null;
  readonly oddQueenSuit: Suit;
  readonly lastDrawnCardId: string | null;
}

function partnerQueenSuit(oddSuit: Suit): Suit {
  switch (oddSuit) {
    case 'spades':
      return 'clubs';
    case 'clubs':
      return 'spades';
    case 'hearts':
      return 'diamonds';
    case 'diamonds':
      return 'hearts';
  }
}

function nextActiveIndex(
  players: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  fromIndex: number,
): number {
  for (let offset = 1; offset <= players.length; offset += 1) {
    const idx = (fromIndex + offset) % players.length;
    if ((hands[players[idx]!] ?? []).length > 0) {
      return idx;
    }
  }
  return fromIndex;
}

function activePlayersWithCards(
  players: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
): PlayerId[] {
  return players.filter((p) => (hands[p] ?? []).length > 0);
}

function findNextPlayerWithPairs(
  players: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  pairRule: PairRule,
  startIdx: number,
): number {
  for (let offset = 0; offset < players.length; offset += 1) {
    const idx = (startIdx + offset) % players.length;
    const p = players[idx]!;
    if (findPossiblePairs(hands[p] ?? [], pairRule).length > 0) {
      return idx;
    }
  }
  return -1;
}

function resolvePostPairState(
  state: FammePState,
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  discardPile: readonly StandardCard[],
  nextTurnIdxAfterPair: number,
  events: GameEvent[],
): FammePState {
  const remaining = activePlayersWithCards(state.players, hands);
  if (remaining.length <= 1) {
    const loser = remaining[0] ?? state.players[state.currentPlayerIndex]!;
    const losses = {
      ...state.losses,
      [loser]: (state.losses[loser] ?? 0) + 1,
    };
    events.push({
      type: 'famme_p_lost',
      actor: loser,
      payload: { round: state.round, loser, losses: losses[loser] },
    });
    const matchEnded =
      state.config.matchMode === 'fixed_rounds'
        ? state.round >= state.config.fixedRounds
        : Object.values(losses).some((l) => l >= state.config.lossLimit);

    return {
      ...state,
      phase: matchEnded ? 'match_over' : 'round_over',
      hands,
      discardPile,
      losses,
      roundLoser: loser,
    };
  }

  const pairIdx = findNextPlayerWithPairs(
    state.players,
    hands,
    state.config.pairRule,
    state.currentPlayerIndex,
  );
  if (pairIdx >= 0) {
    return {
      ...state,
      phase: 'discard_pairs',
      hands,
      discardPile,
      currentPlayerIndex: pairIdx,
    };
  }

  // Everyone finished discarding pairs; ensure turn player has cards
  let turnIdx = nextTurnIdxAfterPair;
  if ((hands[state.players[turnIdx]!] ?? []).length === 0) {
    turnIdx = nextActiveIndex(state.players, hands, turnIdx);
  }
  return {
    ...state,
    phase: 'draw_neighbor',
    hands,
    discardPile,
    turnPlayerIndex: turnIdx,
    currentPlayerIndex: turnIdx,
  };
}

function startRound(
  players: readonly PlayerId[],
  config: FammePConfig,
  rng: Rng,
  round: number,
  losses: Readonly<Record<PlayerId, number>>,
): FammePState {
  const removedSuit = partnerQueenSuit(config.oddQueenSuit);
  const fullDeck = (buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[]).filter(
    (c) => !(c.rank === 'Q' && c.suit === removedSuit),
  );
  const shuffled = rng.shuffle(fullDeck);

  const hands: Record<PlayerId, StandardCard[]> = {};
  for (const p of players) hands[p] = [];
  shuffled.forEach((card, i) => {
    const p = players[(round - 1 + i) % players.length]!;
    hands[p]!.push(card);
  });

  const starterIdx = (round - 1) % players.length;
  const pairIdx = findNextPlayerWithPairs(players, hands, config.pairRule, starterIdx);

  return {
    config,
    players,
    phase: pairIdx >= 0 ? 'discard_pairs' : 'draw_neighbor',
    round,
    turnPlayerIndex: starterIdx,
    currentPlayerIndex: pairIdx >= 0 ? pairIdx : starterIdx,
    hands,
    discardPile: [],
    losses,
    roundLoser: null,
    lastDrawnCardId: null,
  };
}

export const fammePModule: GameModule<
  FammePState,
  FammePAction,
  FammePConfig,
  FammePViewData
> = {
  id: 'famme-p',
  defaultConfig: fammePConfigSchema.parse({}),
  configSchema: fammePConfigSchema,
  minPlayers: 2,
  maxPlayers: 8,

  deckPlan(): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players, rawConfig, rng): FammePState {
    if (players.length < 2 || players.length > 8) {
      throw new Error(`Famme P supports 2 to 8 players, got ${players.length}`);
    }
    const config = fammePConfigSchema.parse(rawConfig);
    const losses: Record<PlayerId, number> = {};
    for (const p of players) losses[p] = 0;
    return startRound(players, config, rng, 1, losses);
  },

  legalActions(state, player): FammePAction[] {
    if (state.phase === 'match_over') return [];
    if (state.phase === 'round_over') {
      return player === state.players[0] ? [{ type: 'next_round', player }] : [];
    }
    const current = state.players[state.currentPlayerIndex];
    if (player !== current) return [];

    if (state.phase === 'discard_pairs') {
      const pairs = findPossiblePairs(state.hands[player] ?? [], state.config.pairRule);
      if (pairs.length === 0) return [];
      const actions: FammePAction[] = [{ type: 'discard_all_pairs', player }];
      for (const [a, b] of pairs) {
        actions.push({ type: 'discard_pair', player, cardIds: [a.id, b.id] });
      }
      return actions;
    }

    const neighborIdx = nextActiveIndex(state.players, state.hands, state.currentPlayerIndex);
    const neighborHand = state.hands[state.players[neighborIdx]!] ?? [];
    return neighborHand.map((_, cardIndex) => ({
      type: 'draw_from_neighbor',
      player,
      cardIndex,
    }));
  },

  apply(state, action, rng): { state: FammePState; events: GameEvent[] } {
    const events: GameEvent[] = [];

    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') throw new Error('Round is not over');
      return {
        state: startRound(state.players, state.config, rng, state.round + 1, state.losses),
        events,
      };
    }

    const current = state.players[state.currentPlayerIndex];
    if (action.player !== current) {
      throw new Error('Not your turn in Famme P');
    }

    if (action.type === 'discard_all_pairs') {
      if (state.phase !== 'discard_pairs') throw new Error('Not in discard_pairs phase');
      let hand = [...(state.hands[action.player] ?? [])];
      const removed: StandardCard[] = [];
      let pairs = findPossiblePairs(hand, state.config.pairRule);
      while (pairs.length > 0) {
        const [a, b] = pairs[0]!;
        hand = hand.filter((c) => c.id !== a.id && c.id !== b.id);
        removed.push(a as StandardCard, b as StandardCard);
        pairs = findPossiblePairs(hand, state.config.pairRule);
      }
      if (removed.length === 0) throw new Error('No pairs to discard');
      const hands = { ...state.hands, [action.player]: hand };
      const discardPile = [...state.discardPile, ...removed];
      const nextTurnAfter =
        state.discardPile.length > 0 || state.lastDrawnCardId !== null
          ? nextActiveIndex(state.players, hands, state.turnPlayerIndex)
          : state.turnPlayerIndex;
      return {
        state: resolvePostPairState(state, hands, discardPile, nextTurnAfter, events),
        events,
      };
    }

    if (action.type === 'discard_pair') {
      if (state.phase !== 'discard_pairs') throw new Error('Not in discard_pairs phase');
      const hand = state.hands[action.player] ?? [];
      const [idA, idB] = action.cardIds;
      const cardA = hand.find((c) => c.id === idA);
      const cardB = hand.find((c) => c.id === idB);
      if (!cardA || !cardB || idA === idB) throw new Error('Cards not in hand');
      const validPairs = findPossiblePairs([cardA, cardB], state.config.pairRule);
      if (validPairs.length === 0) throw new Error('Selected cards do not form a valid pair');

      const nextHand = hand.filter((c) => c.id !== idA && c.id !== idB);
      const hands = { ...state.hands, [action.player]: nextHand };
      const discardPile = [...state.discardPile, cardA, cardB];
      const nextTurnAfter =
        state.lastDrawnCardId !== null
          ? nextActiveIndex(state.players, hands, state.turnPlayerIndex)
          : state.turnPlayerIndex;
      return {
        state: resolvePostPairState(state, hands, discardPile, nextTurnAfter, events),
        events,
      };
    }

    // draw_from_neighbor
    if (state.phase !== 'draw_neighbor') throw new Error('Not in draw_neighbor phase');
    const neighborIdx = nextActiveIndex(state.players, state.hands, state.currentPlayerIndex);
    const neighbor = state.players[neighborIdx]!;
    const neighborHand = [...(state.hands[neighbor] ?? [])];
    if (action.cardIndex < 0 || action.cardIndex >= neighborHand.length) {
      throw new Error('Invalid card index from neighbor');
    }

    const drawn = neighborHand.splice(action.cardIndex, 1)[0]!;
    const myNextHand = [...(state.hands[action.player] ?? []), drawn];
    const hands = {
      ...state.hands,
      [neighbor]: neighborHand,
      [action.player]: myNextHand,
    };

    const remaining = activePlayersWithCards(state.players, hands);
    if (remaining.length <= 1) {
      const loser = remaining[0] ?? action.player;
      const losses = {
        ...state.losses,
        [loser]: (state.losses[loser] ?? 0) + 1,
      };
      events.push({
        type: 'famme_p_lost',
        actor: loser,
        payload: { round: state.round, loser, losses: losses[loser] },
      });
      const matchEnded =
        state.config.matchMode === 'fixed_rounds'
          ? state.round >= state.config.fixedRounds
          : Object.values(losses).some((l) => l >= state.config.lossLimit);
      return {
        state: {
          ...state,
          phase: matchEnded ? 'match_over' : 'round_over',
          hands,
          losses,
          roundLoser: loser,
          lastDrawnCardId: drawn.id,
        },
        events,
      };
    }

    const hasNewPair = findPossiblePairs(myNextHand, state.config.pairRule).length > 0;
    if (hasNewPair) {
      return {
        state: {
          ...state,
          phase: 'discard_pairs',
          hands,
          lastDrawnCardId: drawn.id,
        },
        events,
      };
    }

    const nextTurnIdx = nextActiveIndex(state.players, hands, state.currentPlayerIndex);
    return {
      state: {
        ...state,
        phase: 'draw_neighbor',
        hands,
        turnPlayerIndex: nextTurnIdx,
        currentPlayerIndex: nextTurnIdx,
        lastDrawnCardId: drawn.id,
      },
      events,
    };
  },

  viewFor(state, viewer): PlayerView<FammePViewData> {
    const handCounts: Record<PlayerId, number> = {};
    for (const p of state.players) {
      handCounts[p] = (state.hands[p] ?? []).length;
    }
    const currentIdx = state.currentPlayerIndex;
    const neighborIdx = nextActiveIndex(state.players, state.hands, currentIdx);
    const neighborPlayer =
      neighborIdx !== currentIdx ? state.players[neighborIdx]! : null;
    const hand: readonly VisibleOrHiddenCard[] =
      state.players.includes(viewer)
        ? (state.hands[viewer] ?? [])
        : (state.hands[state.players[0]!] ?? []).map((c) => ({ id: c.id, hidden: true }));

    return {
      viewer,
      phase: state.phase,
      round: state.round,
      data: {
        players: state.players,
        currentPlayer: state.players[currentIdx]!,
        neighborPlayer,
        neighborCardCount: neighborPlayer ? (state.hands[neighborPlayer] ?? []).length : 0,
        hand,
        handCounts,
        discardCount: state.discardPile.length,
        losses: state.losses,
        roundLoser: state.roundLoser,
        oddQueenSuit: state.config.oddQueenSuit,
        lastDrawnCardId: state.lastDrawnCardId,
      },
    };
  },

  isRoundOver(state): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state): ScoreDelta {
    return state.losses;
  },

  isMatchOver(state): boolean {
    return state.phase === 'match_over';
  },
};
