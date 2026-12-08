import { z } from 'zod';
import {
  withFieldMeta,
  withSchemaMeta,
  type Card,
  type CardId,
  type DeckSpec,
  type GameEvent,
  type HiddenCard,
  type PlayerId,
  type PlayerView,
  type Rng,
  type ScoreDelta,
  type Suit,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export const HIGH_CARD_TIE_BREAKERS = ['suit_order', 'split', 'no_points'] as const;
export type HighCardTieBreaker = (typeof HIGH_CARD_TIE_BREAKERS)[number];

export const highCardConfigSchema = withSchemaMeta(
  z.object({
    decks: withFieldMeta(z.number().int().min(1).max(8).default(1), {
      labelKey: 'games.highCard.settings.decks.label',
      descriptionKey: 'games.highCard.settings.decks.description',
      step: 1,
      order: 1,
    }),
    includeJokers: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.highCard.settings.includeJokers.label',
      descriptionKey: 'games.highCard.settings.includeJokers.description',
      order: 2,
    }),
    aceHigh: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.highCard.settings.aceHigh.label',
      descriptionKey: 'games.highCard.settings.aceHigh.description',
      order: 3,
    }),
    handSize: withFieldMeta(z.number().int().min(1).max(5).default(3), {
      labelKey: 'games.highCard.settings.handSize.label',
      descriptionKey: 'games.highCard.settings.handSize.description',
      step: 1,
      order: 4,
    }),
    targetScore: withFieldMeta(z.number().int().min(1).max(15).default(3), {
      labelKey: 'games.highCard.settings.targetScore.label',
      descriptionKey: 'games.highCard.settings.targetScore.description',
      step: 1,
      order: 5,
    }),
    tieBreaker: withFieldMeta(z.enum(HIGH_CARD_TIE_BREAKERS).default('suit_order'), {
      labelKey: 'games.highCard.settings.tieBreaker.label',
      descriptionKey: 'games.highCard.settings.tieBreaker.description',
      optionLabelKeys: {
        suit_order: 'games.highCard.settings.tieBreaker.options.suit_order',
        split: 'games.highCard.settings.tieBreaker.options.split',
        no_points: 'games.highCard.settings.tieBreaker.options.no_points',
      },
      order: 6,
    }),
  }),
  {
    presets: [
      {
        id: 'standard',
        labelKey: 'games.highCard.presets.standard',
        values: {
          decks: 1,
          includeJokers: false,
          aceHigh: true,
          handSize: 3,
          targetScore: 3,
          tieBreaker: 'suit_order',
        },
      },
      {
        id: 'quick',
        labelKey: 'games.highCard.presets.quick',
        values: {
          decks: 1,
          includeJokers: true,
          aceHigh: true,
          handSize: 2,
          targetScore: 2,
          tieBreaker: 'suit_order',
        },
      },
      {
        id: 'marathon',
        labelKey: 'games.highCard.presets.marathon',
        values: {
          decks: 2,
          includeJokers: true,
          aceHigh: true,
          handSize: 5,
          targetScore: 7,
          tieBreaker: 'split',
        },
      },
    ],
  },
);

export type HighCardConfig = z.infer<typeof highCardConfigSchema>;

export const DEFAULT_HIGH_CARD_CONFIG: HighCardConfig = highCardConfigSchema.parse({});

export type HighCardPhase = 'playing' | 'round_over' | 'match_over';

export interface HighCardState {
  readonly config: HighCardConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: HighCardPhase;
  readonly drawPile: readonly Card[];
  readonly discardPile: readonly Card[];
  readonly hands: Readonly<Record<PlayerId, readonly Card[]>>;
  readonly playedThisRound: Readonly<Record<PlayerId, Card | null>>;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundWinners: readonly PlayerId[];
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type HighCardAction =
  | {
      readonly type: 'play_card';
      readonly player: PlayerId;
      readonly cardId: CardId;
    }
  | {
      readonly type: 'next_round';
      readonly player: PlayerId;
    };

export type HighCardPlayedView = Card | HiddenCard | null;

export interface HighCardViewData {
  readonly config: HighCardConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly drawPileCount: number;
  readonly discardPile: readonly Card[];
  readonly hand: readonly Card[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly opponentHands: Readonly<Record<PlayerId, readonly HiddenCard[]>>;
  readonly playedThisRound: Readonly<Record<PlayerId, HighCardPlayedView>>;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundWinners: readonly PlayerId[];
  readonly lastRoundDelta: ScoreDelta;
}

export type HighCardView = PlayerView<HighCardViewData>;

const SUIT_STRENGTH: Record<Suit, number> = {
  spades: 4,
  hearts: 3,
  diamonds: 2,
  clubs: 1,
};

export function getHighCardValue(card: Card, aceHigh: boolean): number {
  if (card.kind === 'joker') {
    return 15;
  }
  switch (card.rank) {
    case 'A':
      return aceHigh ? 14 : 1;
    case 'K':
      return 13;
    case 'Q':
      return 12;
    case 'J':
      return 11;
    default:
      return Number(card.rank);
  }
}

function compareHighCards(a: Card, b: Card, config: HighCardConfig): number {
  const valDiff = getHighCardValue(a, config.aceHigh) - getHighCardValue(b, config.aceHigh);
  if (valDiff !== 0) {
    return valDiff;
  }
  if (config.tieBreaker !== 'suit_order') {
    return 0;
  }
  if (a.kind === 'joker' && b.kind === 'joker') {
    if (a.color === b.color) {
      return 0;
    }
    return a.color === 'red' ? 1 : -1;
  }
  if (a.kind === 'joker') {
    return 1;
  }
  if (b.kind === 'joker') {
    return -1;
  }
  return SUIT_STRENGTH[a.suit] - SUIT_STRENGTH[b.suit];
}

function dealHandsForRound(
  players: readonly PlayerId[],
  drawPile: readonly Card[],
  discardPile: readonly Card[],
  existingHands: Readonly<Record<PlayerId, readonly Card[]>>,
  config: HighCardConfig,
  rng: Rng,
): {
  drawPile: Card[];
  discardPile: Card[];
  hands: Record<PlayerId, Card[]>;
} {
  let pool = drawPile.slice();
  let discards = discardPile.slice();
  const nextHands: Record<PlayerId, Card[]> = {};

  for (const p of players) {
    nextHands[p] = (existingHands[p] ?? []).slice();
  }

  for (const p of players) {
    const hand = nextHands[p]!;
    while (hand.length < config.handSize) {
      if (pool.length === 0) {
        if (discards.length > 0) {
          pool = rng.shuffle(discards);
          discards = [];
        } else {
          const fresh = buildDeck({
            decks: config.decks,
            jokersPerDeck: config.includeJokers ? 2 : 0,
          });
          pool = rng.shuffle(fresh);
        }
      }
      const nextCard = pool.shift();
      if (!nextCard) {
        break;
      }
      hand.push(nextCard);
    }
  }

  return {
    drawPile: pool,
    discardPile: discards,
    hands: nextHands,
  };
}

function resolveRoundOutcome(
  players: readonly PlayerId[],
  playedThisRound: Readonly<Record<PlayerId, Card | null>>,
  config: HighCardConfig,
): { winners: PlayerId[]; delta: ScoreDelta } {
  const delta: ScoreDelta = {};
  for (const p of players) {
    delta[p] = 0;
  }

  const entries = players
    .map((p) => ({ player: p, card: playedThisRound[p] ?? null }))
    .filter((entry): entry is { player: PlayerId; card: Card } => entry.card !== null);

  if (entries.length === 0) {
    return { winners: [], delta };
  }

  let bestCard = entries[0]!.card;
  let winners: PlayerId[] = [entries[0]!.player];

  for (let i = 1; i < entries.length; i += 1) {
    const current = entries[i]!;
    const cmp = compareHighCards(current.card, bestCard, config);
    if (cmp > 0) {
      bestCard = current.card;
      winners = [current.player];
    } else if (cmp === 0) {
      winners.push(current.player);
    }
  }

  if (winners.length === 1) {
    delta[winners[0]!] = 1;
    return { winners, delta };
  }

  if (config.tieBreaker === 'split') {
    for (const w of winners) {
      delta[w] = 1;
    }
    return { winners, delta };
  }

  if (config.tieBreaker === 'no_points') {
    return { winners: [], delta };
  }

  // suit_order tied identically (e.g., multi-deck identical card): award 1 to tied winners
  for (const w of winners) {
    delta[w] = 1;
  }
  return { winners, delta };
}

export const highCardModule: GameModule<
  HighCardState,
  HighCardAction,
  HighCardConfig,
  HighCardViewData
> = {
  id: 'high-card',
  defaultConfig: DEFAULT_HIGH_CARD_CONFIG,
  configSchema: highCardConfigSchema,
  minPlayers: 2,
  maxPlayers: 6,

  deckPlan(_players: number, config: HighCardConfig): DeckSpec {
    const parsed = highCardConfigSchema.parse(config);
    return {
      decks: parsed.decks,
      jokersPerDeck: parsed.includeJokers ? 2 : 0,
    };
  },

  init(players: PlayerId[], config: HighCardConfig, rng: Rng): HighCardState {
    if (players.length < 2 || players.length > 6) {
      throw new RangeError(`high-card requires 2 to 6 players, received ${players.length}`);
    }
    const parsed = highCardConfigSchema.parse(config);
    const roundRng = rng.fork('round-1');
    const deck = roundRng.shuffle(buildDeck(this.deckPlan(players.length, parsed)));
    const emptyHands: Record<PlayerId, readonly Card[]> = {};
    const playedThisRound: Record<PlayerId, Card | null> = {};
    const scores: Record<PlayerId, number> = {};
    const lastRoundDelta: ScoreDelta = {};

    for (const p of players) {
      emptyHands[p] = [];
      playedThisRound[p] = null;
      scores[p] = 0;
      lastRoundDelta[p] = 0;
    }

    const dealt = dealHandsForRound(players, deck, [], emptyHands, parsed, roundRng);

    return {
      config: parsed,
      players: players.slice(),
      matchSeed: rng.seed,
      round: 1,
      roundSeed: roundRng.seed,
      phase: 'playing',
      drawPile: dealt.drawPile,
      discardPile: dealt.discardPile,
      hands: dealt.hands,
      playedThisRound,
      scores,
      lastRoundWinners: [],
      lastRoundDelta,
      eventSeq: 0,
    };
  },

  legalActions(state: HighCardState, player: PlayerId): HighCardAction[] {
    if (!state.players.includes(player)) {
      return [];
    }
    if (state.phase === 'playing') {
      if (state.playedThisRound[player] !== null) {
        return [];
      }
      const hand = state.hands[player] ?? [];
      return hand.map((card) => ({
        type: 'play_card' as const,
        player,
        cardId: card.id,
      }));
    }
    if (state.phase === 'round_over') {
      return [{ type: 'next_round', player }];
    }
    return [];
  },

  apply(
    state: HighCardState,
    action: HighCardAction,
    rng: Rng,
  ): { state: HighCardState; events: GameEvent[] } {
    const legal = this.legalActions(state, action.player);
    const isLegal = legal.some((candidate) => {
      if (candidate.type !== action.type || candidate.player !== action.player) {
        return false;
      }
      if (candidate.type === 'play_card' && action.type === 'play_card') {
        return candidate.cardId === action.cardId;
      }
      return true;
    });

    if (!isLegal) {
      throw new Error(`Illegal action ${action.type} for player ${action.player}`);
    }

    let seq = state.eventSeq;
    const events: GameEvent[] = [];

    if (action.type === 'play_card') {
      const currentHand = state.hands[action.player] ?? [];
      const playedCard = currentHand.find((c) => c.id === action.cardId)!;
      const nextHands: Record<PlayerId, readonly Card[]> = {
        ...state.hands,
        [action.player]: currentHand.filter((c) => c.id !== action.cardId),
      };
      const nextPlayed: Record<PlayerId, Card | null> = {
        ...state.playedThisRound,
        [action.player]: playedCard,
      };

      seq += 1;
      events.push({
        type: 'card_played',
        seq,
        actor: action.player,
        payload: { round: state.round, player: action.player },
      });

      const allPlayed = state.players.every((p) => nextPlayed[p] !== null);
      if (!allPlayed) {
        return {
          state: {
            ...state,
            hands: nextHands,
            playedThisRound: nextPlayed,
            eventSeq: seq,
          },
          events,
        };
      }

      const { winners, delta } = resolveRoundOutcome(state.players, nextPlayed, state.config);
      const nextScores: Record<PlayerId, number> = {};
      for (const p of state.players) {
        nextScores[p] = (state.scores[p] ?? 0) + (delta[p] ?? 0);
      }

      const roundCards = state.players
        .map((p) => nextPlayed[p])
        .filter((c): c is Card => c !== null);
      const nextDiscard = [...state.discardPile, ...roundCards];

      const tempState: HighCardState = {
        ...state,
        hands: nextHands,
        playedThisRound: nextPlayed,
        scores: nextScores,
        discardPile: nextDiscard,
        lastRoundWinners: winners,
        lastRoundDelta: delta,
        phase: 'round_over',
        eventSeq: seq,
      };

      const matchDone = this.isMatchOver(tempState, state.config);
      const finalPhase: HighCardPhase = matchDone ? 'match_over' : 'round_over';

      seq += 1;
      events.push({
        type: 'round_scored',
        seq,
        payload: {
          round: state.round,
          winners,
          delta,
          scores: nextScores,
        },
      });

      if (matchDone) {
        seq += 1;
        events.push({
          type: 'match_ended',
          seq,
          payload: {
            round: state.round,
            scores: nextScores,
            winners,
          },
        });
      }

      return {
        state: {
          ...tempState,
          phase: finalPhase,
          eventSeq: seq,
        },
        events,
      };
    }

    // action.type === 'next_round'
    const nextRoundNumber = state.round + 1;
    const roundRng = rng.fork(`round-${nextRoundNumber}`);
    const dealt = dealHandsForRound(
      state.players,
      state.drawPile,
      state.discardPile,
      state.hands,
      state.config,
      roundRng,
    );

    const resetPlayed: Record<PlayerId, Card | null> = {};
    const resetDelta: ScoreDelta = {};
    for (const p of state.players) {
      resetPlayed[p] = null;
      resetDelta[p] = 0;
    }

    seq += 1;
    events.push({
      type: 'round_started',
      seq,
      actor: action.player,
      payload: {
        round: nextRoundNumber,
        roundSeed: roundRng.seed,
      },
    });

    return {
      state: {
        ...state,
        round: nextRoundNumber,
        roundSeed: roundRng.seed,
        phase: 'playing',
        drawPile: dealt.drawPile,
        discardPile: dealt.discardPile,
        hands: dealt.hands,
        playedThisRound: resetPlayed,
        lastRoundWinners: [],
        lastRoundDelta: resetDelta,
        eventSeq: seq,
      },
      events,
    };
  },

  viewFor(state: HighCardState, player: PlayerId): HighCardView {
    const handCounts: Record<PlayerId, number> = {};
    const opponentHands: Record<PlayerId, readonly HiddenCard[]> = {};
    const playedView: Record<PlayerId, HighCardPlayedView> = {};

    for (const p of state.players) {
      const pHand = state.hands[p] ?? [];
      handCounts[p] = pHand.length;
      if (p !== player) {
        opponentHands[p] = pHand.map((_, idx) => ({
          id: `hidden-${p}-${idx}`,
          hidden: true as const,
        }));
      }

      const played = state.playedThisRound[p] ?? null;
      if (played === null) {
        playedView[p] = null;
      } else if (state.phase === 'playing' && p !== player) {
        playedView[p] = {
          id: `hidden-played-${p}-r${state.round}`,
          hidden: true as const,
        };
      } else {
        playedView[p] = played;
      }
    }

    return {
      viewer: player,
      phase: state.phase,
      round: state.round,
      data: {
        config: state.config,
        players: state.players,
        roundSeed: state.roundSeed,
        drawPileCount: state.drawPile.length,
        discardPile: state.discardPile,
        hand: state.hands[player] ?? [],
        handCounts,
        opponentHands,
        playedThisRound: playedView,
        scores: state.scores,
        lastRoundWinners: state.lastRoundWinners,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: HighCardState): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state: HighCardState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: HighCardState, config: HighCardConfig): boolean {
    const parsed = highCardConfigSchema.parse(config);
    return state.players.some((p) => (state.scores[p] ?? 0) >= parsed.targetScore);
  },
};
