import { z } from 'zod';
import {
  withFieldMeta,
  withSchemaMeta,
  type Card,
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

export const GO_FISH_DEAL_MODES = ['auto', '5', '7'] as const;

export const goFishConfigSchema = withSchemaMeta(
  z.object({
    dealSizeMode: withFieldMeta(z.enum(GO_FISH_DEAL_MODES).default('auto'), {
      labelKey: 'games.goFish.settings.dealSizeMode.label',
      descriptionKey: 'games.goFish.settings.dealSizeMode.description',
      optionLabelKeys: {
        auto: 'games.goFish.settings.dealSizeMode.options.auto',
        '5': 'games.goFish.settings.dealSizeMode.options.5',
        '7': 'games.goFish.settings.dealSizeMode.options.7',
      },
      order: 1,
    }),
    extraTurnOnCatch: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.goFish.settings.extraTurnOnCatch.label',
      descriptionKey: 'games.goFish.settings.extraTurnOnCatch.description',
      order: 2,
    }),
    extraTurnOnFishMatch: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.goFish.settings.extraTurnOnFishMatch.label',
      descriptionKey: 'games.goFish.settings.extraTurnOnFishMatch.description',
      order: 3,
    }),
    drawOnSuccessfulAsk: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.goFish.settings.drawOnSuccessfulAsk.label',
      descriptionKey: 'games.goFish.settings.drawOnSuccessfulAsk.description',
      order: 4,
    }),
    targetBooks: withFieldMeta(z.number().int().min(0).max(13).default(0), {
      labelKey: 'games.goFish.settings.targetBooks.label',
      descriptionKey: 'games.goFish.settings.targetBooks.description',
      step: 1,
      order: 5,
    }),
  }),
  {
    presets: [
      {
        id: 'classic',
        labelKey: 'games.goFish.presets.classic',
        values: {
          dealSizeMode: 'auto',
          extraTurnOnCatch: true,
          extraTurnOnFishMatch: true,
          drawOnSuccessfulAsk: false,
          targetBooks: 0,
        },
      },
      {
        id: 'quick',
        labelKey: 'games.goFish.presets.quick',
        values: {
          dealSizeMode: '5',
          extraTurnOnCatch: true,
          extraTurnOnFishMatch: true,
          drawOnSuccessfulAsk: false,
          targetBooks: 4,
        },
      },
      {
        id: 'draw_bonus',
        labelKey: 'games.goFish.presets.draw_bonus',
        values: {
          dealSizeMode: 'auto',
          extraTurnOnCatch: true,
          extraTurnOnFishMatch: true,
          drawOnSuccessfulAsk: true,
          targetBooks: 0,
        },
      },
    ],
  },
);

export type GoFishConfig = z.infer<typeof goFishConfigSchema>;
export const DEFAULT_GO_FISH_CONFIG: GoFishConfig = goFishConfigSchema.parse({});

export type GoFishPhase = 'playing' | 'match_over';

export interface GoFishTurnRecord {
  readonly turn: number;
  readonly asker: PlayerId;
  readonly target: PlayerId | null;
  readonly rank: Rank | null;
  readonly gotCount: number;
  readonly fished: boolean;
  readonly fishedMatch: boolean;
  readonly booksFormed: readonly Rank[];
}

export interface GoFishState {
  readonly config: GoFishConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: GoFishPhase;
  readonly pond: readonly Card[];
  readonly hands: Readonly<Record<PlayerId, readonly Card[]>>;
  readonly books: Readonly<Record<PlayerId, readonly Rank[]>>;
  readonly currentPlayerIndex: number;
  readonly turnNumber: number;
  readonly history: readonly GoFishTurnRecord[];
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type GoFishAction =
  | {
      readonly type: 'ask';
      readonly player: PlayerId;
      readonly target: PlayerId;
      readonly rank: Rank;
    }
  | {
      readonly type: 'fish';
      readonly player: PlayerId;
    };

export interface GoFishViewData {
  readonly config: GoFishConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly pondCount: number;
  readonly hand: readonly Card[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly opponentHands: Readonly<Record<PlayerId, readonly HiddenCard[]>>;
  readonly books: Readonly<Record<PlayerId, readonly Rank[]>>;
  readonly currentPlayer: PlayerId;
  readonly history: readonly GoFishTurnRecord[];
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
}

export type GoFishView = PlayerView<GoFishViewData>;

function getDealSize(playerCount: number, config: GoFishConfig): number {
  if (config.dealSizeMode === '5') {
    return 5;
  }
  if (config.dealSizeMode === '7') {
    return 7;
  }
  return playerCount <= 3 ? 7 : 5;
}

function extractBooks(hand: readonly Card[]): {
  remaining: Card[];
  formed: Rank[];
} {
  const byRank = new Map<Rank, Card[]>();
  for (const card of hand) {
    if (card.kind !== 'standard') {
      continue;
    }
    const list = byRank.get(card.rank) ?? [];
    list.push(card);
    byRank.set(card.rank, list);
  }
  const formed: Rank[] = [];
  const remaining: Card[] = [];
  for (const [rank, cards] of byRank.entries()) {
    if (cards.length >= 4) {
      formed.push(rank);
      if (cards.length > 4) {
        remaining.push(...cards.slice(4));
      }
    } else {
      remaining.push(...cards);
    }
  }
  return { remaining, formed };
}

function countTotalBooks(
  players: readonly PlayerId[],
  books: Readonly<Record<PlayerId, readonly Rank[]>>,
): number {
  let total = 0;
  for (const p of players) {
    total += books[p]?.length ?? 0;
  }
  return total;
}

function checkGameOver(
  players: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly Card[]>>,
  books: Readonly<Record<PlayerId, readonly Rank[]>>,
  pond: readonly Card[],
  config: GoFishConfig,
): boolean {
  if (countTotalBooks(players, books) >= 13) {
    return true;
  }
  if (config.targetBooks > 0) {
    for (const p of players) {
      if ((books[p]?.length ?? 0) >= config.targetBooks) {
        return true;
      }
    }
  }
  const anyCardsInHands = players.some((p) => (hands[p]?.length ?? 0) > 0);
  if (!anyCardsInHands && pond.length === 0) {
    return true;
  }
  return false;
}

function findNextActablePlayer(
  startIdx: number,
  players: readonly PlayerId[],
  hands: Record<PlayerId, Card[]>,
  pond: Card[],
): number {
  const count = players.length;
  for (let offset = 0; offset < count; offset += 1) {
    const idx = (startIdx + offset) % count;
    const p = players[idx]!;
    if (hands[p]!.length > 0) {
      return idx;
    }
    if (pond.length > 0) {
      return idx;
    }
  }
  return startIdx;
}

export function initGoFishFromDeck(
  players: PlayerId[],
  config: GoFishConfig,
  presetDeck: readonly Card[],
  seed = 'tutorial-go-fish',
): GoFishState {
  if (players.length < 2 || players.length > 6) {
    throw new RangeError(`go-fish requires 2 to 6 players, received ${players.length}`);
  }
  const parsed = goFishConfigSchema.parse(config);
  const dealSize = getDealSize(players.length, parsed);
  const deck = presetDeck.slice();

  const hands: Record<PlayerId, Card[]> = {};
  const books: Record<PlayerId, Rank[]> = {};
  const scores: Record<PlayerId, number> = {};
  const delta: ScoreDelta = {};

  for (const p of players) {
    hands[p] = [];
    books[p] = [];
    scores[p] = 0;
    delta[p] = 0;
  }

  for (let c = 0; c < dealSize; c += 1) {
    for (const p of players) {
      const card = deck.shift();
      if (card) {
        hands[p]!.push(card);
      }
    }
  }

  for (const p of players) {
    const extracted = extractBooks(hands[p]!);
    hands[p] = extracted.remaining;
    books[p] = extracted.formed;
    scores[p] = extracted.formed.length;
    delta[p] = extracted.formed.length;
  }

  return {
    config: parsed,
    players: players.slice(),
    matchSeed: seed,
    round: 1,
    roundSeed: `${seed}:round-1`,
    phase: 'playing',
    pond: deck,
    hands,
    books,
    currentPlayerIndex: 0,
    turnNumber: 1,
    history: [],
    scores,
    lastRoundDelta: delta,
    eventSeq: 0,
  };
}

export const goFishModule: GameModule<GoFishState, GoFishAction, GoFishConfig, GoFishViewData> = {
  id: 'go-fish',
  defaultConfig: DEFAULT_GO_FISH_CONFIG,
  configSchema: goFishConfigSchema,
  minPlayers: 2,
  maxPlayers: 6,

  deckPlan(_players: number, _config: GoFishConfig): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players: PlayerId[], config: GoFishConfig, rng: Rng): GoFishState {
    if (players.length < 2 || players.length > 6) {
      throw new RangeError(`go-fish requires 2 to 6 players, received ${players.length}`);
    }
    const parsed = goFishConfigSchema.parse(config);
    const roundRng = rng.fork('round-1');
    const deck = roundRng.shuffle(buildDeck({ decks: 1, jokersPerDeck: 0 }));
    return initGoFishFromDeck(players, parsed, deck, rng.seed);
  },

  legalActions(state: GoFishState, player: PlayerId): GoFishAction[] {
    if (state.phase !== 'playing') {
      return [];
    }
    const currentPlayer = state.players[state.currentPlayerIndex];
    if (currentPlayer !== player) {
      return [];
    }

    const hand = state.hands[player] ?? [];
    const targetsWithCards = state.players.filter(
      (p) => p !== player && (state.hands[p]?.length ?? 0) > 0,
    );

    if (hand.length > 0 && targetsWithCards.length > 0) {
      const ranks = Array.from(
        new Set(
          hand
            .filter((c): c is Extract<Card, { kind: 'standard' }> => c.kind === 'standard')
            .map((c) => c.rank),
        ),
      );
      const actions: GoFishAction[] = [];
      for (const target of targetsWithCards) {
        for (const rank of ranks) {
          actions.push({ type: 'ask', player, target, rank });
        }
      }
      return actions;
    }

    if (state.pond.length > 0) {
      return [{ type: 'fish', player }];
    }

    return [];
  },

  apply(
    state: GoFishState,
    action: GoFishAction,
    _rng: Rng,
  ): { state: GoFishState; events: GameEvent[] } {
    const legal = this.legalActions(state, action.player);
    const valid = legal.some((candidate) => {
      if (candidate.type !== action.type || candidate.player !== action.player) {
        return false;
      }
      if (candidate.type === 'ask' && action.type === 'ask') {
        return candidate.target === action.target && candidate.rank === action.rank;
      }
      return true;
    });

    if (!valid) {
      throw new Error(`Illegal action ${action.type} for ${action.player}`);
    }

    let seq = state.eventSeq;
    const events: GameEvent[] = [];
    const pond = state.pond.slice();
    const hands: Record<PlayerId, Card[]> = {};
    const books: Record<PlayerId, Rank[]> = {};
    for (const p of state.players) {
      hands[p] = (state.hands[p] ?? []).slice();
      books[p] = (state.books[p] ?? []).slice();
    }

    let gotCount = 0;
    let fished = false;
    let fishedMatch = false;
    const booksFormed: Rank[] = [];
    let keepTurn = false;

    if (action.type === 'fish') {
      const drawn = pond.shift();
      fished = true;
      if (drawn) {
        hands[action.player]!.push(drawn);
      }
      const extracted = extractBooks(hands[action.player]!);
      hands[action.player] = extracted.remaining;
      if (extracted.formed.length > 0) {
        books[action.player]!.push(...extracted.formed);
        booksFormed.push(...extracted.formed);
      }
      seq += 1;
      events.push({
        type: 'fished',
        seq,
        actor: action.player,
        payload: { turn: state.turnNumber, booksFormed },
      });
    } else {
      const targetHand = hands[action.target]!;
      const matching: Card[] = [];
      const remainingTarget: Card[] = [];
      for (const c of targetHand) {
        if (c.kind === 'standard' && c.rank === action.rank) {
          matching.push(c);
        } else {
          remainingTarget.push(c);
        }
      }

      gotCount = matching.length;
      if (gotCount > 0) {
        hands[action.target] = remainingTarget;
        hands[action.player]!.push(...matching);
        if (state.config.drawOnSuccessfulAsk && pond.length > 0) {
          const bonus = pond.shift();
          if (bonus) {
            hands[action.player]!.push(bonus);
          }
        }
        keepTurn = state.config.extraTurnOnCatch;
      } else {
        fished = true;
        const drawn = pond.shift();
        if (drawn) {
          hands[action.player]!.push(drawn);
          if (drawn.kind === 'standard' && drawn.rank === action.rank) {
            fishedMatch = true;
            keepTurn = state.config.extraTurnOnFishMatch;
          }
        }
      }

      const extracted = extractBooks(hands[action.player]!);
      hands[action.player] = extracted.remaining;
      if (extracted.formed.length > 0) {
        books[action.player]!.push(...extracted.formed);
        booksFormed.push(...extracted.formed);
      }

      seq += 1;
      events.push({
        type: 'asked',
        seq,
        actor: action.player,
        payload: {
          turn: state.turnNumber,
          target: action.target,
          rank: action.rank,
          gotCount,
          fished,
          fishedMatch,
          booksFormed,
        },
      });
    }

    // Refill empty hands if pond still has cards
    if (hands[action.player]!.length === 0 && pond.length > 0) {
      const refill = pond.shift();
      if (refill) {
        hands[action.player]!.push(refill);
      }
    }

    const scores: Record<PlayerId, number> = {};
    const delta: ScoreDelta = {};
    for (const p of state.players) {
      scores[p] = books[p]!.length;
      delta[p] = books[p]!.length - (state.books[p]?.length ?? 0);
    }

    const record: GoFishTurnRecord = {
      turn: state.turnNumber,
      asker: action.player,
      target: action.type === 'ask' ? action.target : null,
      rank: action.type === 'ask' ? action.rank : null,
      gotCount,
      fished,
      fishedMatch,
      booksFormed,
    };

    const nextHistory = [...state.history, record].slice(-40);
    let gameOver = checkGameOver(state.players, hands, books, pond, state.config);

    let nextPlayerIndex = keepTurn
      ? state.currentPlayerIndex
      : (state.currentPlayerIndex + 1) % state.players.length;

    if (!gameOver) {
      nextPlayerIndex = findNextActablePlayer(nextPlayerIndex, state.players, hands, pond);
      const nextPlayer = state.players[nextPlayerIndex]!;
      const nextHand = hands[nextPlayer]!;
      const anyOpponentHasCards = state.players.some(
        (p) => p !== nextPlayer && hands[p]!.length > 0,
      );
      if (nextHand.length === 0 && pond.length === 0) {
        gameOver = true;
      } else if (pond.length === 0 && !anyOpponentHasCards) {
        gameOver = true;
      }
    }

    if (gameOver) {
      seq += 1;
      events.push({
        type: 'match_ended',
        seq,
        payload: { scores },
      });
    }

    return {
      state: {
        ...state,
        phase: gameOver ? 'match_over' : 'playing',
        pond,
        hands,
        books,
        currentPlayerIndex: nextPlayerIndex,
        turnNumber: state.turnNumber + 1,
        history: nextHistory,
        scores,
        lastRoundDelta: delta,
        eventSeq: seq,
      },
      events,
    };
  },

  viewFor(state: GoFishState, player: PlayerId): GoFishView {
    const handCounts: Record<PlayerId, number> = {};
    const opponentHands: Record<PlayerId, readonly HiddenCard[]> = {};

    for (const p of state.players) {
      const pHand = state.hands[p] ?? [];
      handCounts[p] = pHand.length;
      if (p !== player) {
        opponentHands[p] = pHand.map((_, idx) => ({
          id: `hidden-${p}-${idx}`,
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
        pondCount: state.pond.length,
        hand: state.hands[player] ?? [],
        handCounts,
        opponentHands,
        books: state.books,
        currentPlayer: state.players[state.currentPlayerIndex]!,
        history: state.history,
        scores: state.scores,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: GoFishState): boolean {
    return state.phase === 'match_over';
  },

  scoreRound(state: GoFishState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: GoFishState): boolean {
    return state.phase === 'match_over';
  },
};
