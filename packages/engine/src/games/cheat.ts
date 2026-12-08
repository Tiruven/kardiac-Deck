import { z } from 'zod';
import {
  RANKS,
  withFieldMeta,
  withSchemaMeta,
  type Card,
  type CardId,
  type DeckSpec,
  type GameEvent,
  type HiddenCard,
  type PlayerId,
  type PlayerView,
  type Rank,
  type Rng,
  type ScoreDelta,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export const CHEAT_DECK_MODES = ['auto', '1', '2'] as const;
export const CHEAT_PENALTY_MODES = ['whole_pile', 'fixed_cards'] as const;

export const cheatConfigSchema = withSchemaMeta(
  z.object({
    deckCountMode: withFieldMeta(z.enum(CHEAT_DECK_MODES).default('auto'), {
      labelKey: 'games.cheat.settings.deckCountMode.label',
      descriptionKey: 'games.cheat.settings.deckCountMode.description',
      optionLabelKeys: {
        auto: 'games.cheat.settings.deckCountMode.options.auto',
        '1': 'games.cheat.settings.deckCountMode.options.1',
        '2': 'games.cheat.settings.deckCountMode.options.2',
      },
      order: 1,
    }),
    includeJokers: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.cheat.settings.includeJokers.label',
      descriptionKey: 'games.cheat.settings.includeJokers.description',
      order: 2,
    }),
    callOnlyPreviousPlayer: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.cheat.settings.callOnlyPreviousPlayer.label',
      descriptionKey: 'games.cheat.settings.callOnlyPreviousPlayer.description',
      order: 3,
    }),
    penaltyMode: withFieldMeta(z.enum(CHEAT_PENALTY_MODES).default('whole_pile'), {
      labelKey: 'games.cheat.settings.penaltyMode.label',
      descriptionKey: 'games.cheat.settings.penaltyMode.description',
      optionLabelKeys: {
        whole_pile: 'games.cheat.settings.penaltyMode.options.whole_pile',
        fixed_cards: 'games.cheat.settings.penaltyMode.options.fixed_cards',
      },
      order: 4,
    }),
    fixedPenaltySize: withFieldMeta(z.number().int().min(1).max(10).default(3), {
      labelKey: 'games.cheat.settings.fixedPenaltySize.label',
      descriptionKey: 'games.cheat.settings.fixedPenaltySize.description',
      step: 1,
      order: 5,
    }),
  }),
  {
    presets: [
      {
        id: 'classic',
        labelKey: 'games.cheat.presets.classic',
        values: {
          deckCountMode: 'auto',
          includeJokers: false,
          callOnlyPreviousPlayer: false,
          penaltyMode: 'whole_pile',
        },
      },
      {
        id: 'jokers_wild',
        labelKey: 'games.cheat.presets.jokers_wild',
        values: {
          deckCountMode: 'auto',
          includeJokers: true,
          callOnlyPreviousPlayer: false,
          penaltyMode: 'whole_pile',
        },
      },
      {
        id: 'strict_prev_only',
        labelKey: 'games.cheat.presets.strict_prev_only',
        values: {
          callOnlyPreviousPlayer: true,
          penaltyMode: 'fixed_cards',
          fixedPenaltySize: 4,
        },
      },
    ],
  },
);

export type CheatConfig = z.infer<typeof cheatConfigSchema>;
export const DEFAULT_CHEAT_CONFIG: CheatConfig = cheatConfigSchema.parse({});

export type CheatPhase = 'play' | 'challenge' | 'match_over';

export interface CheatClaimRecord {
  readonly claimer: PlayerId;
  readonly claimedRank: Rank;
  readonly count: number;
  readonly wasTruthful: boolean;
}

export interface CheatChallengeOutcome {
  readonly caller: PlayerId;
  readonly target: PlayerId;
  readonly caughtBluff: boolean;
  readonly penalizedPlayer: PlayerId;
  readonly cardsTaken: number;
}

export interface CheatState {
  readonly config: CheatConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: CheatPhase;
  readonly hands: Readonly<Record<PlayerId, readonly Card[]>>;
  readonly pile: readonly Card[];
  readonly requiredRankIndex: number;
  readonly currentPlayerIndex: number;
  readonly pendingClaim: {
    readonly claimer: PlayerId;
    readonly claimedRank: Rank;
    readonly cards: readonly Card[];
    readonly challengerQueue: readonly PlayerId[];
  } | null;
  readonly lastClaim: CheatClaimRecord | null;
  readonly lastChallengeResult: CheatChallengeOutcome | null;
  readonly winner: PlayerId | null;
  readonly turnsPlayed: number;
  readonly eventSeq: number;
}

export type CheatAction =
  | { readonly type: 'play_claim'; readonly player: PlayerId; readonly cardIds: readonly CardId[] }
  | { readonly type: 'call_cheat'; readonly player: PlayerId }
  | { readonly type: 'pass_challenge'; readonly player: PlayerId };

export interface CheatViewData {
  readonly config: CheatConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly pileCount: number;
  readonly requiredRank: Rank;
  readonly hand: readonly Card[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly opponentHands: Readonly<Record<PlayerId, readonly HiddenCard[]>>;
  readonly currentPlayer: PlayerId;
  readonly challengerPlayer: PlayerId | null;
  readonly lastClaim: CheatClaimRecord | null;
  readonly lastChallengeResult: CheatChallengeOutcome | null;
  readonly winner: PlayerId | null;
  readonly scores: Readonly<Record<PlayerId, number>>;
}

export type CheatView = PlayerView<CheatViewData>;

function resolveDeckCount(playerCount: number, config: CheatConfig): number {
  if (config.deckCountMode === '1') return 1;
  if (config.deckCountMode === '2') return 2;
  return playerCount <= 5 ? 1 : 2;
}

function advanceTurnAfterClaim(
  state: CheatState,
  hands: Readonly<Record<PlayerId, readonly Card[]>>,
): CheatState {
  const claimer = state.pendingClaim?.claimer ?? state.players[state.currentPlayerIndex]!;
  if (hands[claimer]!.length === 0) {
    return {
      ...state,
      phase: 'match_over',
      hands,
      pendingClaim: null,
      winner: claimer,
    };
  }
  const nextRankIdx = (state.requiredRankIndex + 1) % RANKS.length;
  const nextPlayerIdx = (state.currentPlayerIndex + 1) % state.players.length;
  return {
    ...state,
    phase: 'play',
    hands,
    pendingClaim: null,
    requiredRankIndex: nextRankIdx,
    currentPlayerIndex: nextPlayerIdx,
    turnsPlayed: state.turnsPlayed + 1,
  };
}

export const cheatModule: GameModule<CheatState, CheatAction, CheatConfig, CheatViewData> = {
  id: 'cheat',
  defaultConfig: DEFAULT_CHEAT_CONFIG,
  configSchema: cheatConfigSchema,
  minPlayers: 3,
  maxPlayers: 10,

  deckPlan(players: number, config: CheatConfig): DeckSpec {
    const parsed = cheatConfigSchema.parse(config);
    return {
      decks: resolveDeckCount(players, parsed),
      jokersPerDeck: parsed.includeJokers ? 2 : 0,
    };
  },

  init(players: PlayerId[], config: CheatConfig, rng: Rng): CheatState {
    if (players.length < 3 || players.length > 10) {
      throw new RangeError(`cheat requires 3 to 10 players, received ${players.length}`);
    }
    const parsed = cheatConfigSchema.parse(config);
    const roundRng = rng.fork('round-1');
    const deck = roundRng.shuffle(buildDeck(this.deckPlan(players.length, parsed)));

    const hands: Record<PlayerId, Card[]> = {};
    for (const p of players) {
      hands[p] = [];
    }
    deck.forEach((card, idx) => {
      const target = players[idx % players.length]!;
      hands[target]!.push(card);
    });

    return {
      config: parsed,
      players: players.slice(),
      matchSeed: rng.seed,
      round: 1,
      roundSeed: roundRng.seed,
      phase: 'play',
      hands,
      pile: [],
      requiredRankIndex: 0, // Ace
      currentPlayerIndex: 0,
      pendingClaim: null,
      lastClaim: null,
      lastChallengeResult: null,
      winner: null,
      turnsPlayed: 0,
      eventSeq: 0,
    };
  },

  legalActions(state: CheatState, player: PlayerId): CheatAction[] {
    if (state.phase === 'match_over') {
      return [];
    }

    if (state.phase === 'challenge') {
      const nextChallenger = state.pendingClaim?.challengerQueue[0];
      if (nextChallenger !== player) {
        return [];
      }
      return [
        { type: 'pass_challenge', player },
        { type: 'call_cheat', player },
      ];
    }

    const currentPlayer = state.players[state.currentPlayerIndex];
    if (currentPlayer !== player) {
      return [];
    }

    const hand = state.hands[player] ?? [];
    if (hand.length === 0) {
      return [];
    }

    const requiredRank = RANKS[state.requiredRankIndex]!;
    const matching = hand.filter(
      (c) => c.kind === 'joker' || c.rank === requiredRank,
    );
    const nonMatching = hand.filter(
      (c) => c.kind === 'standard' && c.rank !== requiredRank,
    );

    const actions: CheatAction[] = [];
    // Truthful plays (1 to min(4, matching.length))
    for (let count = 1; count <= Math.min(4, matching.length); count += 1) {
      actions.push({
        type: 'play_claim',
        player,
        cardIds: matching.slice(0, count).map((c) => c.id),
      });
    }
    // Bluff plays (1 or 2 non-matching cards)
    if (nonMatching.length >= 1) {
      actions.push({
        type: 'play_claim',
        player,
        cardIds: [nonMatching[0]!.id],
      });
    }
    if (nonMatching.length >= 2) {
      actions.push({
        type: 'play_claim',
        player,
        cardIds: [nonMatching[0]!.id, nonMatching[1]!.id],
      });
    }

    return actions;
  },

  apply(
    state: CheatState,
    action: CheatAction,
    _rng: Rng,
  ): { state: CheatState; events: GameEvent[] } {
    if (state.phase === 'match_over') {
      throw new Error('Match is already over');
    }

    let seq = state.eventSeq;
    const events: GameEvent[] = [];

    if (action.type === 'play_claim') {
      if (state.phase !== 'play' || state.players[state.currentPlayerIndex] !== action.player) {
        throw new Error(`Illegal play_claim by ${action.player}`);
      }
      const hand = state.hands[action.player] ?? [];
      const uniqueIds = Array.from(new Set(action.cardIds));
      if (uniqueIds.length < 1 || uniqueIds.length > 4) {
        throw new Error('Cheat claim must contain 1 to 4 distinct cards');
      }
      const handMap = new Map(hand.map((c) => [c.id, c]));
      const playedCards: Card[] = [];
      for (const id of uniqueIds) {
        const card = handMap.get(id);
        if (!card) {
          throw new Error(`Player ${action.player} does not hold card ${id}`);
        }
        playedCards.push(card);
      }

      const requiredRank = RANKS[state.requiredRankIndex]!;
      const wasTruthful = playedCards.every(
        (c) => c.kind === 'joker' || c.rank === requiredRank,
      );

      const nextHands: Record<PlayerId, readonly Card[]> = {
        ...state.hands,
        [action.player]: hand.filter((c) => !uniqueIds.includes(c.id)),
      };
      const nextPile = [...state.pile, ...playedCards];

      const challengerQueue: PlayerId[] = [];
      if (state.config.callOnlyPreviousPlayer) {
        const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
        challengerQueue.push(state.players[nextIdx]!);
      } else {
        for (let offset = 1; offset < state.players.length; offset += 1) {
          const idx = (state.currentPlayerIndex + offset) % state.players.length;
          challengerQueue.push(state.players[idx]!);
        }
      }

      seq += 1;
      events.push({
        type: 'cheat_claim',
        seq,
        actor: action.player,
        payload: { claimedRank: requiredRank, count: playedCards.length },
      });

      return {
        state: {
          ...state,
          phase: 'challenge',
          hands: nextHands,
          pile: nextPile,
          pendingClaim: {
            claimer: action.player,
            claimedRank: requiredRank,
            cards: playedCards,
            challengerQueue,
          },
          lastClaim: {
            claimer: action.player,
            claimedRank: requiredRank,
            count: playedCards.length,
            wasTruthful,
          },
          eventSeq: seq,
        },
        events,
      };
    }

    // Challenge phase
    if (
      state.phase !== 'challenge' ||
      !state.pendingClaim ||
      state.pendingClaim.challengerQueue[0] !== action.player
    ) {
      throw new Error(`Illegal ${action.type} by ${action.player}`);
    }

    if (action.type === 'pass_challenge') {
      const remainingQueue = state.pendingClaim.challengerQueue.slice(1);
      if (remainingQueue.length > 0) {
        return {
          state: {
            ...state,
            pendingClaim: {
              ...state.pendingClaim,
              challengerQueue: remainingQueue,
            },
          },
          events: [],
        };
      }

      const handsCopy: Record<PlayerId, Card[]> = {};
      for (const p of state.players) {
        handsCopy[p] = (state.hands[p] ?? []).slice();
      }
      const nextState = advanceTurnAfterClaim(state, handsCopy);
      if (nextState.phase === 'match_over') {
        seq += 1;
        events.push({
          type: 'match_ended',
          seq,
          actor: nextState.winner ?? undefined,
          payload: { winner: nextState.winner },
        });
      }
      return {
        state: { ...nextState, eventSeq: seq },
        events,
      };
    }

    // action.type === 'call_cheat'
    const claim = state.pendingClaim;
    const wasTruthful = claim.cards.every(
      (c) => c.kind === 'joker' || c.rank === claim.claimedRank,
    );
    const penalizedPlayer = wasTruthful ? action.player : claim.claimer;
    const handsCopy: Record<PlayerId, Card[]> = {};
    for (const p of state.players) {
      handsCopy[p] = (state.hands[p] ?? []).slice();
    }

    let nextPile = state.pile.slice();
    let takenCount = nextPile.length;
    if (state.config.penaltyMode === 'whole_pile') {
      handsCopy[penalizedPlayer]!.push(...nextPile);
      nextPile = [];
    } else {
      takenCount = Math.min(state.config.fixedPenaltySize, nextPile.length);
      const taken = nextPile.splice(nextPile.length - takenCount, takenCount);
      handsCopy[penalizedPlayer]!.push(...taken);
    }

    const challengeOutcome: CheatChallengeOutcome = {
      caller: action.player,
      target: claim.claimer,
      caughtBluff: !wasTruthful,
      penalizedPlayer,
      cardsTaken: takenCount,
    };

    seq += 1;
    events.push({
      type: 'cheat_called',
      seq,
      actor: action.player,
      payload: {
        caller: action.player,
        target: claim.claimer,
        caughtBluff: !wasTruthful,
        penalizedPlayer,
        cardsTaken: takenCount,
      },
    });

    const baseAfter = advanceTurnAfterClaim(
      {
        ...state,
        pile: nextPile,
        lastChallengeResult: challengeOutcome,
      },
      handsCopy,
    );

    if (baseAfter.phase === 'match_over') {
      seq += 1;
      events.push({
        type: 'match_ended',
        seq,
        actor: baseAfter.winner ?? undefined,
        payload: { winner: baseAfter.winner },
      });
    }

    return {
      state: { ...baseAfter, eventSeq: seq },
      events,
    };
  },

  viewFor(state: CheatState, player: PlayerId): CheatView {
    const handCounts: Record<PlayerId, number> = {};
    const opponentHands: Record<PlayerId, readonly HiddenCard[]> = {};
    const scores: Record<PlayerId, number> = {};

    for (const p of state.players) {
      const pHand = state.hands[p] ?? [];
      handCounts[p] = pHand.length;
      scores[p] = state.winner === p ? 1 : 0;
      if (p !== player) {
        opponentHands[p] = pHand.map((_, idx) => ({
          id: `hidden-cheat-${p}-${idx}`,
          hidden: true as const,
        }));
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
        pileCount: state.pile.length,
        requiredRank: RANKS[state.requiredRankIndex]!,
        hand: state.hands[player] ?? [],
        handCounts,
        opponentHands,
        currentPlayer: state.players[state.currentPlayerIndex]!,
        challengerPlayer:
          state.phase === 'challenge'
            ? (state.pendingClaim?.challengerQueue[0] ?? null)
            : null,
        lastClaim: state.lastClaim,
        lastChallengeResult: state.lastChallengeResult,
        winner: state.winner,
        scores,
      },
    };
  },

  isRoundOver(state: CheatState): boolean {
    return state.phase === 'match_over';
  },

  scoreRound(state: CheatState): ScoreDelta {
    const delta: ScoreDelta = {};
    for (const p of state.players) {
      delta[p] = state.winner === p ? 1 : 0;
    }
    return delta;
  },

  isMatchOver(state: CheatState): boolean {
    return state.phase === 'match_over';
  },
};
