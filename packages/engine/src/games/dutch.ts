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
  type Rng,
  type ScoreDelta,
  type VisibleOrHiddenCard,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export const DUTCH_DECK_MODES = ['auto', '1', '2'] as const;
export const DUTCH_JQ_VALUES = ['10', '11_12'] as const;

export const dutchConfigSchema = withSchemaMeta(
  z.object({
    deckCountMode: withFieldMeta(z.enum(DUTCH_DECK_MODES).default('auto'), {
      labelKey: 'games.dutch.settings.deckCountMode.label',
      optionLabelKeys: {
        auto: 'games.dutch.settings.deckCountMode.options.auto',
        '1': 'games.dutch.settings.deckCountMode.options.1',
        '2': 'games.dutch.settings.deckCountMode.options.2',
      },
      order: 1,
    }),
    includeJokers: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.dutch.settings.includeJokers.label',
      order: 2,
    }),
    redKingZero: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.dutch.settings.redKingZero.label',
      descriptionKey: 'games.dutch.settings.redKingZero.description',
      order: 3,
    }),
    blackKingValue: withFieldMeta(z.number().int().min(10).max(13).default(10), {
      labelKey: 'games.dutch.settings.blackKingValue.label',
      step: 1,
      order: 4,
    }),
    jackQueenValue: withFieldMeta(z.enum(DUTCH_JQ_VALUES).default('10'), {
      labelKey: 'games.dutch.settings.jackQueenValue.label',
      optionLabelKeys: {
        '10': 'games.dutch.settings.jackQueenValue.options.10',
        '11_12': 'games.dutch.settings.jackQueenValue.options.11_12',
      },
      order: 5,
    }),
    queenPowerEnabled: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.dutch.settings.queenPowerEnabled.label',
      order: 6,
    }),
    jackPowerEnabled: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.dutch.settings.jackPowerEnabled.label',
      order: 7,
    }),
    acePowerEnabled: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.dutch.settings.acePowerEnabled.label',
      order: 8,
    }),
    snapWindowMs: withFieldMeta(z.number().int().min(500).max(10000).default(3000), {
      labelKey: 'games.dutch.settings.snapWindowMs.label',
      step: 500,
      order: 9,
    }),
    // [VERIFY] Snapping applies to every discard
    snapOnEveryDiscard: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.dutch.settings.snapOnEveryDiscard.label',
      order: 10,
    }),
    // [VERIFY] Snapping away all cards ends round with 0 points
    snapEmptyHandEndsRound: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.dutch.settings.snapEmptyHandEndsRound.label',
      order: 11,
    }),
    targetScore: withFieldMeta(z.number().int().min(30).max(200).default(100), {
      labelKey: 'games.dutch.settings.targetScore.label',
      step: 10,
      order: 12,
    }),
    exact100ResetTo50: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.dutch.settings.exact100ResetTo50.label',
      order: 13,
    }),
  }),
  {
    presets: [
      {
        id: 'mauritian',
        labelKey: 'games.dutch.presets.mauritian',
        values: {
          redKingZero: false,
          blackKingValue: 10,
          jackQueenValue: '10',
          queenPowerEnabled: true,
          jackPowerEnabled: true,
          acePowerEnabled: false,
        },
      },
      {
        id: 'classic',
        labelKey: 'games.dutch.presets.classic',
        values: {
          redKingZero: true,
          blackKingValue: 13,
          jackQueenValue: '10',
          queenPowerEnabled: true,
          jackPowerEnabled: true,
          acePowerEnabled: true,
        },
      },
    ],
  },
);

export type DutchConfig = z.infer<typeof dutchConfigSchema>;
export const DEFAULT_DUTCH_CONFIG: DutchConfig = dutchConfigSchema.parse({});

export type DutchPhase =
  | 'initial_peek'
  | 'turn_start'
  | 'drawn_stock'
  | 'drawn_discard'
  | 'power_decision'
  | 'snap_window'
  | 'round_over'
  | 'match_over';

export interface DutchState {
  readonly config: DutchConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: DutchPhase;
  readonly drawPile: readonly Card[];
  readonly discardPile: readonly Card[];
  readonly hands: Readonly<Record<PlayerId, readonly Card[]>>;
  readonly knownCards: Readonly<Record<PlayerId, Readonly<Record<number, Card>>>>;
  readonly initialPeekDone: Readonly<Record<PlayerId, boolean>>;
  readonly currentPlayerIndex: number;
  readonly drawnCard: Card | null;
  readonly pendingPower: 'queen' | 'jack' | 'ace' | null;
  readonly dutchCaller: PlayerId | null;
  readonly finalTurnsRemaining: number;
  readonly snapAttemptedInWindow: boolean;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type DutchAction =
  | { readonly type: 'peek_initial'; readonly player: PlayerId; readonly indices: readonly [number, number] }
  | { readonly type: 'call_dutch'; readonly player: PlayerId }
  | { readonly type: 'draw_stock'; readonly player: PlayerId }
  | { readonly type: 'draw_discard'; readonly player: PlayerId }
  | { readonly type: 'swap_own'; readonly player: PlayerId; readonly cardIndex: number }
  | { readonly type: 'discard_drawn'; readonly player: PlayerId }
  | { readonly type: 'skip_power'; readonly player: PlayerId }
  | { readonly type: 'use_queen_peek'; readonly player: PlayerId; readonly cardIndex: number }
  | {
      readonly type: 'use_jack_swap';
      readonly player: PlayerId;
      readonly fromPlayer: PlayerId;
      readonly fromIndex: number;
      readonly toPlayer: PlayerId;
      readonly toIndex: number;
    }
  | { readonly type: 'use_ace_penalty'; readonly player: PlayerId; readonly targetPlayer: PlayerId }
  | { readonly type: 'snap'; readonly player: PlayerId; readonly cardIndex: number }
  | { readonly type: 'close_snap_window'; readonly player: PlayerId }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface DutchViewData {
  readonly config: DutchConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly drawPileCount: number;
  readonly topDiscard: Card | null;
  readonly discardPileCount: number;
  readonly hand: readonly VisibleOrHiddenCard[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly opponentHands: Readonly<Record<PlayerId, readonly HiddenCard[]>>;
  readonly knownIndices: readonly number[];
  readonly currentPlayer: PlayerId;
  readonly drawnCard: Card | null;
  readonly pendingPower: 'queen' | 'jack' | 'ace' | null;
  readonly dutchCaller: PlayerId | null;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
}

export type DutchView = PlayerView<DutchViewData>;

export function getDutchCardPoints(card: Card, config: DutchConfig): number {
  if (card.kind === 'joker') {
    return 0;
  }
  switch (card.rank) {
    case 'A':
      return 1;
    case 'J':
      return config.jackQueenValue === '11_12' ? 11 : 10;
    case 'Q':
      return config.jackQueenValue === '11_12' ? 12 : 10;
    case 'K': {
      const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
      return isRed && config.redKingZero ? 0 : config.blackKingValue;
    }
    default:
      return Number(card.rank);
  }
}

function resolveDeckCount(playerCount: number, config: DutchConfig): number {
  if (config.deckCountMode === '1') return 1;
  if (config.deckCountMode === '2') return 2;
  return playerCount <= 5 ? 1 : 2;
}

function cardRanksMatch(a: Card, b: Card): boolean {
  if (a.kind === 'joker' && b.kind === 'joker') return true;
  if (a.kind === 'standard' && b.kind === 'standard') return a.rank === b.rank;
  return false;
}

function drawOneFromStock(
  drawPile: Card[],
  discardPile: Card[],
  rng: Rng,
): { card: Card | null; drawPile: Card[]; discardPile: Card[] } {
  if (drawPile.length === 0 && discardPile.length > 1) {
    const top = discardPile[discardPile.length - 1]!;
    const recycled = rng.shuffle(discardPile.slice(0, -1));
    return {
      card: recycled.shift() ?? null,
      drawPile: recycled,
      discardPile: [top],
    };
  }
  const card = drawPile.shift() ?? null;
  return { card, drawPile, discardPile };
}

function scoreAndEndRound(
  state: DutchState,
  snapWinner?: PlayerId,
): { state: DutchState; events: GameEvent[] } {
  const totals: Record<PlayerId, number> = {};
  for (const p of state.players) {
    const hand = state.hands[p] ?? [];
    totals[p] = hand.reduce((sum, c) => sum + getDutchCardPoints(c, state.config), 0);
  }

  const minTotal = Math.min(...state.players.map((p) => totals[p]!));
  const delta: ScoreDelta = {};
  const nextScores: Record<PlayerId, number> = {};

  for (const p of state.players) {
    let roundPts = totals[p]!;
    if (snapWinner === p) {
      roundPts = 0;
    } else if (state.dutchCaller === p) {
      roundPts = totals[p]! <= minTotal ? 0 : totals[p]! + 10;
    }
    delta[p] = roundPts;
    let total = (state.scores[p] ?? 0) + roundPts;
    if (state.config.exact100ResetTo50 && total === 100) {
      total = 50;
    }
    nextScores[p] = total;
  }

  const matchOver = state.players.some((p) => nextScores[p]! >= state.config.targetScore);
  const seq = state.eventSeq + 1;
  const events: GameEvent[] = [
    {
      type: matchOver ? 'match_ended' : 'round_scored',
      seq,
      payload: { round: state.round, delta, scores: nextScores, dutchCaller: state.dutchCaller },
    },
  ];

  return {
    state: {
      ...state,
      phase: matchOver ? 'match_over' : 'round_over',
      scores: nextScores,
      lastRoundDelta: delta,
      drawnCard: null,
      pendingPower: null,
      eventSeq: seq,
    },
    events,
  };
}

function initDutchRound(
  players: readonly PlayerId[],
  config: DutchConfig,
  round: number,
  scores: Readonly<Record<PlayerId, number>>,
  matchSeed: string,
  rng: Rng,
  eventSeq: number,
): DutchState {
  const roundRng = rng.fork(`round-${round}`);
  const deck = roundRng.shuffle(
    buildDeck({
      decks: resolveDeckCount(players.length, config),
      jokersPerDeck: config.includeJokers ? 2 : 0,
    }),
  );

  const hands: Record<PlayerId, Card[]> = {};
  const knownCards: Record<PlayerId, Record<number, Card>> = {};
  const initialPeekDone: Record<PlayerId, boolean> = {};
  const zeroDelta: ScoreDelta = {};

  for (const p of players) {
    hands[p] = [];
    knownCards[p] = {};
    initialPeekDone[p] = false;
    zeroDelta[p] = 0;
  }

  for (let i = 0; i < 4; i += 1) {
    for (const p of players) {
      const c = deck.shift()!;
      hands[p]!.push(c);
    }
  }

  const firstDiscard = deck.shift()!;

  return {
    config,
    players: players.slice(),
    matchSeed,
    round,
    roundSeed: roundRng.seed,
    phase: 'initial_peek',
    drawPile: deck,
    discardPile: [firstDiscard],
    hands,
    knownCards,
    initialPeekDone,
    currentPlayerIndex: (round - 1) % players.length,
    drawnCard: null,
    pendingPower: null,
    dutchCaller: null,
    finalTurnsRemaining: 0,
    snapAttemptedInWindow: false,
    scores,
    lastRoundDelta: zeroDelta,
    eventSeq,
  };
}

function finishTurnAfterSnap(state: DutchState): { state: DutchState; events: GameEvent[] } {
  if (state.dutchCaller !== null) {
    const remaining = state.finalTurnsRemaining - 1;
    if (remaining <= 0) {
      return scoreAndEndRound(state);
    }
    let nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
    if (state.players[nextIdx] === state.dutchCaller) {
      nextIdx = (nextIdx + 1) % state.players.length;
    }
    return {
      state: {
        ...state,
        phase: 'turn_start',
        currentPlayerIndex: nextIdx,
        finalTurnsRemaining: remaining,
        snapAttemptedInWindow: false,
      },
      events: [],
    };
  }

  return {
    state: {
      ...state,
      phase: 'turn_start',
      currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
      snapAttemptedInWindow: false,
    },
    events: [],
  };
}

function enterSnapOrFinishTurn(state: DutchState): { state: DutchState; events: GameEvent[] } {
  if (state.config.snapOnEveryDiscard) {
    return {
      state: {
        ...state,
        phase: 'snap_window',
        snapAttemptedInWindow: false,
      },
      events: [],
    };
  }
  return finishTurnAfterSnap(state);
}

export const dutchModule: GameModule<DutchState, DutchAction, DutchConfig, DutchViewData> = {
  id: 'dutch',
  defaultConfig: DEFAULT_DUTCH_CONFIG,
  configSchema: dutchConfigSchema,
  minPlayers: 2,
  maxPlayers: 8,

  deckPlan(players: number, config: DutchConfig): DeckSpec {
    const parsed = dutchConfigSchema.parse(config);
    return {
      decks: resolveDeckCount(players, parsed),
      jokersPerDeck: parsed.includeJokers ? 2 : 0,
    };
  },

  init(players: PlayerId[], config: DutchConfig, rng: Rng): DutchState {
    if (players.length < 2 || players.length > 8) {
      throw new RangeError(`dutch requires 2 to 8 players, received ${players.length}`);
    }
    const parsed = dutchConfigSchema.parse(config);
    const scores: Record<PlayerId, number> = {};
    for (const p of players) {
      scores[p] = 0;
    }
    return initDutchRound(players, parsed, 1, scores, rng.seed, rng, 0);
  },

  legalActions(state: DutchState, player: PlayerId): DutchAction[] {
    if (state.phase === 'round_over') {
      return state.players[0] === player || state.players.includes(player)
        ? [{ type: 'next_round', player }]
        : [];
    }
    if (state.phase === 'match_over') {
      return [];
    }

    if (state.phase === 'initial_peek') {
      if (state.initialPeekDone[player]) return [];
      return [{ type: 'peek_initial', player, indices: [0, 1] }];
    }

    if (state.phase === 'snap_window') {
      const actions: DutchAction[] = [];
      const top = state.discardPile[state.discardPile.length - 1];
      const hand = state.hands[player] ?? [];
      if (top && !state.snapAttemptedInWindow && player !== state.dutchCaller) {
        hand.forEach((card, idx) => {
          // Only expose matching snaps in legalActions for hints/bots, while apply validates any index!
          if (cardRanksMatch(card, top)) {
            actions.push({ type: 'snap', player, cardIndex: idx });
          }
        });
      }
      if (state.players[state.currentPlayerIndex] === player) {
        actions.push({ type: 'close_snap_window', player });
      }
      return actions;
    }

    const active = state.players[state.currentPlayerIndex];
    if (active !== player) return [];

    if (state.phase === 'turn_start') {
      const actions: DutchAction[] = [{ type: 'draw_stock', player }];
      if (state.discardPile.length > 0) {
        actions.push({ type: 'draw_discard', player });
      }
      if (state.dutchCaller === null) {
        actions.push({ type: 'call_dutch', player });
      }
      return actions;
    }

    if (state.phase === 'drawn_stock' || state.phase === 'drawn_discard') {
      const hand = state.hands[player] ?? [];
      const actions: DutchAction[] = hand.map((_, cardIndex) => ({
        type: 'swap_own' as const,
        player,
        cardIndex,
      }));
      if (state.phase === 'drawn_stock') {
        actions.push({ type: 'discard_drawn', player });
      }
      return actions;
    }

    if (state.phase === 'power_decision') {
      const actions: DutchAction[] = [{ type: 'skip_power', player }];
      if (state.pendingPower === 'queen') {
        const hand = state.hands[player] ?? [];
        hand.forEach((_, idx) => {
          actions.push({ type: 'use_queen_peek', player, cardIndex: idx });
        });
      } else if (state.pendingPower === 'jack') {
        const others = state.players.filter((p) => p !== player && (state.hands[p]?.length ?? 0) > 0);
        if (others.length > 0 && (state.hands[player]?.length ?? 0) > 0) {
          actions.push({
            type: 'use_jack_swap',
            player,
            fromPlayer: player,
            fromIndex: 0,
            toPlayer: others[0]!,
            toIndex: 0,
          });
        }
      } else if (state.pendingPower === 'ace') {
        for (const target of state.players) {
          if (target !== player) {
            actions.push({ type: 'use_ace_penalty', player, targetPlayer: target });
          }
        }
      }
      return actions;
    }

    return [];
  },

  apply(
    state: DutchState,
    action: DutchAction,
    rng: Rng,
  ): { state: DutchState; events: GameEvent[] } {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        throw new Error(`Illegal next_round during ${state.phase}`);
      }
      const nextState = initDutchRound(
        state.players,
        state.config,
        state.round + 1,
        state.scores,
        state.matchSeed,
        rng,
        state.eventSeq + 1,
      );
      return {
        state: nextState,
        events: [
          {
            type: 'round_started',
            seq: nextState.eventSeq,
            actor: action.player,
            payload: { round: nextState.round, roundSeed: nextState.roundSeed },
          },
        ],
      };
    }

    if (action.type === 'peek_initial') {
      if (state.phase !== 'initial_peek' || state.initialPeekDone[action.player]) {
        throw new Error(`Illegal peek_initial by ${action.player}`);
      }
      const [i0, i1] = action.indices;
      const hand = state.hands[action.player] ?? [];
      if (i0 === i1 || i0 < 0 || i1 < 0 || i0 >= hand.length || i1 >= hand.length) {
        throw new Error('Invalid initial peek indices');
      }
      const nextKnown: Record<PlayerId, Record<number, Card>> = {
        ...state.knownCards,
        [action.player]: {
          ...(state.knownCards[action.player] ?? {}),
          [i0]: hand[i0]!,
          [i1]: hand[i1]!,
        },
      };
      const nextPeekDone = { ...state.initialPeekDone, [action.player]: true };
      const allDone = state.players.every((p) => nextPeekDone[p]);
      return {
        state: {
          ...state,
          phase: allDone ? 'turn_start' : 'initial_peek',
          knownCards: nextKnown,
          initialPeekDone: nextPeekDone,
        },
        events: [],
      };
    }

    if (action.type === 'snap') {
      if (
        state.phase !== 'snap_window' ||
        state.snapAttemptedInWindow ||
        action.player === state.dutchCaller
      ) {
        throw new Error(`Illegal snap by ${action.player}`);
      }
      const hand = (state.hands[action.player] ?? []).slice();
      const top = state.discardPile[state.discardPile.length - 1];
      if (!top || action.cardIndex < 0 || action.cardIndex >= hand.length) {
        throw new Error('Invalid snap cardIndex');
      }
      const snappedCard = hand[action.cardIndex]!;
      const seq = state.eventSeq + 1;

      if (cardRanksMatch(snappedCard, top)) {
        hand.splice(action.cardIndex, 1);
        const nextHands = { ...state.hands, [action.player]: hand };
        const nextDiscard = [...state.discardPile, snappedCard];
        // Rebuild knownCards for player shifting indices after removal
        const oldKnown = state.knownCards[action.player] ?? {};
        const shiftedKnown: Record<number, Card> = {};
        for (const [kStr, v] of Object.entries(oldKnown)) {
          const k = Number(kStr);
          if (k < action.cardIndex) shiftedKnown[k] = v;
          else if (k > action.cardIndex) shiftedKnown[k - 1] = v;
        }
        const nextKnown = { ...state.knownCards, [action.player]: shiftedKnown };

        const events: GameEvent[] = [
          {
            type: 'snap_success',
            seq,
            actor: action.player,
            payload: { cardId: snappedCard.id },
          },
        ];

        if (hand.length === 0 && state.config.snapEmptyHandEndsRound) {
          const ended = scoreAndEndRound(
            {
              ...state,
              hands: nextHands,
              discardPile: nextDiscard,
              knownCards: nextKnown,
              snapAttemptedInWindow: true,
              eventSeq: seq,
            },
            action.player,
          );
          return { state: ended.state, events: [...events, ...ended.events] };
        }

        const finished = finishTurnAfterSnap({
          ...state,
          hands: nextHands,
          discardPile: nextDiscard,
          knownCards: nextKnown,
          snapAttemptedInWindow: true,
          eventSeq: seq,
        });
        return { state: finished.state, events: [...events, ...finished.events] };
      }

      // Wrong snap: card stays + 1 penalty card from drawPile
      const drawPool = state.drawPile.slice();
      const discardPool = state.discardPile.slice();
      const penaltyDraw = drawOneFromStock(drawPool, discardPool, rng);
      if (penaltyDraw.card) {
        hand.push(penaltyDraw.card);
      }
      const nextHands = { ...state.hands, [action.player]: hand };
      const events: GameEvent[] = [
        {
          type: 'snap_penalty',
          seq,
          actor: action.player,
          payload: {},
        },
      ];
      const finished = finishTurnAfterSnap({
        ...state,
        drawPile: penaltyDraw.drawPile,
        discardPile: penaltyDraw.discardPile,
        hands: nextHands,
        snapAttemptedInWindow: true,
        eventSeq: seq,
      });
      return { state: finished.state, events: [...events, ...finished.events] };
    }

    if (action.type === 'close_snap_window') {
      if (state.phase !== 'snap_window') {
        throw new Error('Not in snap_window');
      }
      return finishTurnAfterSnap(state);
    }

    // Active turn actions
    const active = state.players[state.currentPlayerIndex];
    if (active !== action.player) {
      throw new Error(`Not ${action.player}'s turn`);
    }

    if (action.type === 'call_dutch') {
      if (state.phase !== 'turn_start' || state.dutchCaller !== null) {
        throw new Error('Cannot call Dutch now');
      }
      const seq = state.eventSeq + 1;
      const nextIdx = (state.currentPlayerIndex + 1) % state.players.length;
      return {
        state: {
          ...state,
          dutchCaller: action.player,
          finalTurnsRemaining: state.players.length - 1,
          currentPlayerIndex: nextIdx,
          phase: 'turn_start',
          eventSeq: seq,
        },
        events: [{ type: 'dutch_called', seq, actor: action.player, payload: {} }],
      };
    }

    if (action.type === 'draw_stock') {
      if (state.phase !== 'turn_start') throw new Error('Illegal draw_stock');
      const drawPool = state.drawPile.slice();
      const discardPool = state.discardPile.slice();
      const res = drawOneFromStock(drawPool, discardPool, rng);
      if (!res.card) {
        return scoreAndEndRound(state);
      }
      return {
        state: {
          ...state,
          phase: 'drawn_stock',
          drawPile: res.drawPile,
          discardPile: res.discardPile,
          drawnCard: res.card,
        },
        events: [],
      };
    }

    if (action.type === 'draw_discard') {
      if (state.phase !== 'turn_start' || state.discardPile.length === 0) {
        throw new Error('Illegal draw_discard');
      }
      const discardPool = state.discardPile.slice();
      const top = discardPool.pop()!;
      return {
        state: {
          ...state,
          phase: 'drawn_discard',
          discardPile: discardPool,
          drawnCard: top,
        },
        events: [],
      };
    }

    if (action.type === 'swap_own') {
      if (
        (state.phase !== 'drawn_stock' && state.phase !== 'drawn_discard') ||
        !state.drawnCard
      ) {
        throw new Error('Illegal swap_own');
      }
      const hand = (state.hands[action.player] ?? []).slice();
      if (action.cardIndex < 0 || action.cardIndex >= hand.length) {
        throw new Error('Invalid cardIndex for swap_own');
      }
      const replaced = hand[action.cardIndex]!;
      hand[action.cardIndex] = state.drawnCard;
      const nextKnown = {
        ...state.knownCards,
        [action.player]: {
          ...(state.knownCards[action.player] ?? {}),
          [action.cardIndex]: state.drawnCard,
        },
      };
      return enterSnapOrFinishTurn({
        ...state,
        hands: { ...state.hands, [action.player]: hand },
        knownCards: nextKnown,
        discardPile: [...state.discardPile, replaced],
        drawnCard: null,
      });
    }

    if (action.type === 'discard_drawn') {
      if (state.phase !== 'drawn_stock' || !state.drawnCard) {
        throw new Error('Illegal discard_drawn');
      }
      const card = state.drawnCard;
      const nextDiscard = [...state.discardPile, card];
      let power: 'queen' | 'jack' | 'ace' | null = null;
      if (card.kind === 'standard') {
        if (card.rank === 'Q' && state.config.queenPowerEnabled) power = 'queen';
        else if (card.rank === 'J' && state.config.jackPowerEnabled) power = 'jack';
        else if (card.rank === 'A' && state.config.acePowerEnabled) power = 'ace';
      }

      if (power) {
        return {
          state: {
            ...state,
            phase: 'power_decision',
            discardPile: nextDiscard,
            drawnCard: null,
            pendingPower: power,
          },
          events: [],
        };
      }

      return enterSnapOrFinishTurn({
        ...state,
        discardPile: nextDiscard,
        drawnCard: null,
      });
    }

    if (state.phase !== 'power_decision') {
      throw new Error(`Illegal ${action.type} during ${state.phase}`);
    }

    if (action.type === 'skip_power') {
      return enterSnapOrFinishTurn({ ...state, pendingPower: null });
    }

    if (action.type === 'use_queen_peek') {
      if (state.pendingPower !== 'queen') throw new Error('Not queen power');
      const hand = state.hands[action.player] ?? [];
      if (action.cardIndex < 0 || action.cardIndex >= hand.length) {
        throw new Error('Invalid peek index');
      }
      const nextKnown = {
        ...state.knownCards,
        [action.player]: {
          ...(state.knownCards[action.player] ?? {}),
          [action.cardIndex]: hand[action.cardIndex]!,
        },
      };
      return enterSnapOrFinishTurn({
        ...state,
        knownCards: nextKnown,
        pendingPower: null,
      });
    }

    if (action.type === 'use_jack_swap') {
      if (state.pendingPower !== 'jack') throw new Error('Not jack power');
      const handA = (state.hands[action.fromPlayer] ?? []).slice();
      const handB = (state.hands[action.toPlayer] ?? []).slice();
      if (
        action.fromIndex < 0 ||
        action.fromIndex >= handA.length ||
        action.toIndex < 0 ||
        action.toIndex >= handB.length
      ) {
        throw new Error('Invalid jack swap indices');
      }
      const cardA = handA[action.fromIndex]!;
      const cardB = handB[action.toIndex]!;
      handA[action.fromIndex] = cardB;
      handB[action.toIndex] = cardA;

      const knownA = { ...(state.knownCards[action.fromPlayer] ?? {}) };
      const knownB = { ...(state.knownCards[action.toPlayer] ?? {}) };
      delete knownA[action.fromIndex];
      delete knownB[action.toIndex];

      return enterSnapOrFinishTurn({
        ...state,
        hands: {
          ...state.hands,
          [action.fromPlayer]: handA,
          [action.toPlayer]: handB,
        },
        knownCards: {
          ...state.knownCards,
          [action.fromPlayer]: knownA,
          [action.toPlayer]: knownB,
        },
        pendingPower: null,
      });
    }

    // use_ace_penalty
    if (state.pendingPower !== 'ace' || action.targetPlayer === action.player) {
      throw new Error('Invalid ace penalty');
    }
    const drawPool = state.drawPile.slice();
    const discardPool = state.discardPile.slice();
    const res = drawOneFromStock(drawPool, discardPool, rng);
    const targetHand = (state.hands[action.targetPlayer] ?? []).slice();
    if (res.card) {
      targetHand.push(res.card);
    }
    return enterSnapOrFinishTurn({
      ...state,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      hands: { ...state.hands, [action.targetPlayer]: targetHand },
      pendingPower: null,
    });
  },

  viewFor(state: DutchState, player: PlayerId): DutchView {
    const revealAll = state.phase === 'round_over' || state.phase === 'match_over';
    const myHand = state.hands[player] ?? [];
    const myKnown = state.knownCards[player] ?? {};

    const visibleHand: VisibleOrHiddenCard[] = myHand.map((card, idx) => {
      if (revealAll || myKnown[idx]) {
        return card;
      }
      return { id: `hidden-self-${idx}`, hidden: true as const };
    });

    const handCounts: Record<PlayerId, number> = {};
    const opponentHands: Record<PlayerId, readonly HiddenCard[]> = {};
    for (const p of state.players) {
      const h = state.hands[p] ?? [];
      handCounts[p] = h.length;
      if (p !== player) {
        opponentHands[p] = h.map((_, idx) => ({
          id: `hidden-dutch-${p}-${idx}`,
          hidden: true as const,
        }));
      }
    }

    const activePlayer = state.players[state.currentPlayerIndex]!;

    return {
      viewer: player,
      phase: state.phase,
      round: state.round,
      data: {
        config: state.config,
        players: state.players,
        roundSeed: state.roundSeed,
        drawPileCount: state.drawPile.length,
        topDiscard:
          state.discardPile.length > 0
            ? state.discardPile[state.discardPile.length - 1]!
            : null,
        discardPileCount: state.discardPile.length,
        hand: visibleHand,
        handCounts,
        opponentHands,
        knownIndices: Object.keys(myKnown).map(Number),
        currentPlayer: activePlayer,
        drawnCard: activePlayer === player ? state.drawnCard : null,
        pendingPower: activePlayer === player ? state.pendingPower : null,
        dutchCaller: state.dutchCaller,
        scores: state.scores,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: DutchState): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state: DutchState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: DutchState): boolean {
    return state.phase === 'match_over';
  },
};
