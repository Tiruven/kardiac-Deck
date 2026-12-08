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

export const BLACKJACK_DECK_OPTIONS = ['1', '2', '4', '6', '8'] as const;
export const BLACKJACK_SOFT17_OPTIONS = ['stand', 'hit'] as const;
export const BLACKJACK_PAYOUT_OPTIONS = ['3:2', '6:5'] as const;

export const blackjackConfigSchema = withSchemaMeta(
  z.object({
    decks: withFieldMeta(z.enum(BLACKJACK_DECK_OPTIONS).default('6'), {
      labelKey: 'games.blackjack.settings.decks.label',
      descriptionKey: 'games.blackjack.settings.decks.description',
      optionLabelKeys: {
        '1': 'games.blackjack.settings.decks.options.1',
        '2': 'games.blackjack.settings.decks.options.2',
        '4': 'games.blackjack.settings.decks.options.4',
        '6': 'games.blackjack.settings.decks.options.6',
        '8': 'games.blackjack.settings.decks.options.8',
      },
      order: 1,
    }),
    dealerSoft17: withFieldMeta(z.enum(BLACKJACK_SOFT17_OPTIONS).default('stand'), {
      labelKey: 'games.blackjack.settings.dealerSoft17.label',
      descriptionKey: 'games.blackjack.settings.dealerSoft17.description',
      optionLabelKeys: {
        stand: 'games.blackjack.settings.dealerSoft17.options.stand',
        hit: 'games.blackjack.settings.dealerSoft17.options.hit',
      },
      order: 2,
    }),
    allowDoubleDown: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.blackjack.settings.allowDoubleDown.label',
      descriptionKey: 'games.blackjack.settings.allowDoubleDown.description',
      order: 3,
    }),
    allowDoubleAfterSplit: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.blackjack.settings.allowDoubleAfterSplit.label',
      descriptionKey: 'games.blackjack.settings.allowDoubleAfterSplit.description',
      order: 4,
    }),
    allowSplit: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.blackjack.settings.allowSplit.label',
      descriptionKey: 'games.blackjack.settings.allowSplit.description',
      order: 5,
    }),
    maxSplits: withFieldMeta(z.number().int().min(0).max(3).default(3), {
      labelKey: 'games.blackjack.settings.maxSplits.label',
      descriptionKey: 'games.blackjack.settings.maxSplits.description',
      step: 1,
      order: 6,
    }),
    allowInsurance: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.blackjack.settings.allowInsurance.label',
      descriptionKey: 'games.blackjack.settings.allowInsurance.description',
      order: 7,
    }),
    allowSurrender: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.blackjack.settings.allowSurrender.label',
      descriptionKey: 'games.blackjack.settings.allowSurrender.description',
      order: 8,
    }),
    blackjackPayout: withFieldMeta(z.enum(BLACKJACK_PAYOUT_OPTIONS).default('3:2'), {
      labelKey: 'games.blackjack.settings.blackjackPayout.label',
      descriptionKey: 'games.blackjack.settings.blackjackPayout.description',
      optionLabelKeys: {
        '3:2': 'games.blackjack.settings.blackjackPayout.options.3_2',
        '6:5': 'games.blackjack.settings.blackjackPayout.options.6_5',
      },
      order: 9,
    }),
    startingChips: withFieldMeta(z.number().int().min(100).max(10000).default(1000), {
      labelKey: 'games.blackjack.settings.startingChips.label',
      descriptionKey: 'games.blackjack.settings.startingChips.description',
      step: 100,
      order: 10,
    }),
    minBet: withFieldMeta(z.number().int().min(5).max(500).default(10), {
      labelKey: 'games.blackjack.settings.minBet.label',
      descriptionKey: 'games.blackjack.settings.minBet.description',
      step: 5,
      order: 11,
    }),
    maxBet: withFieldMeta(z.number().int().min(10).max(5000).default(200), {
      labelKey: 'games.blackjack.settings.maxBet.label',
      descriptionKey: 'games.blackjack.settings.maxBet.description',
      step: 10,
      order: 12,
    }),
    targetRounds: withFieldMeta(z.number().int().min(1).max(50).default(10), {
      labelKey: 'games.blackjack.settings.targetRounds.label',
      descriptionKey: 'games.blackjack.settings.targetRounds.description',
      step: 1,
      order: 13,
    }),
    cutCardRatio: withFieldMeta(z.number().min(0.5).max(0.9).default(0.75), {
      labelKey: 'games.blackjack.settings.cutCardRatio.label',
      descriptionKey: 'games.blackjack.settings.cutCardRatio.description',
      step: 0.05,
      order: 14,
    }),
  }),
  {
    presets: [
      {
        id: 'casino_standard',
        labelKey: 'games.blackjack.presets.casino_standard',
        values: {
          decks: '6',
          dealerSoft17: 'stand',
          allowDoubleDown: true,
          allowDoubleAfterSplit: true,
          allowSplit: true,
          maxSplits: 3,
          allowInsurance: true,
          allowSurrender: false,
          blackjackPayout: '3:2',
        },
      },
      {
        id: 'vegas_h17',
        labelKey: 'games.blackjack.presets.vegas_h17',
        values: {
          decks: '6',
          dealerSoft17: 'hit',
          allowDoubleDown: true,
          allowDoubleAfterSplit: true,
          allowSplit: true,
          maxSplits: 3,
          allowInsurance: true,
          allowSurrender: true,
          blackjackPayout: '3:2',
        },
      },
      {
        id: 'single_deck',
        labelKey: 'games.blackjack.presets.single_deck',
        values: {
          decks: '1',
          dealerSoft17: 'stand',
          allowDoubleDown: true,
          allowDoubleAfterSplit: false,
          allowSplit: true,
          maxSplits: 1,
          allowInsurance: true,
          allowSurrender: false,
          blackjackPayout: '3:2',
        },
      },
    ],
  },
);

export type BlackjackConfig = z.infer<typeof blackjackConfigSchema>;
export const DEFAULT_BLACKJACK_CONFIG: BlackjackConfig = blackjackConfigSchema.parse({});

export type BlackjackPhase =
  | 'betting'
  | 'insurance'
  | 'player_turns'
  | 'round_over'
  | 'match_over';

export type BlackjackHandStatus =
  | 'playing'
  | 'stood'
  | 'busted'
  | 'blackjack'
  | 'surrendered';

export type BlackjackHandOutcome = 'win' | 'loss' | 'push' | 'blackjack' | 'surrender' | null;

export interface BlackjackHand {
  readonly cards: readonly Card[];
  readonly bet: number;
  readonly status: BlackjackHandStatus;
  readonly isFromSplit: boolean;
  readonly isDoubled: boolean;
  readonly outcome: BlackjackHandOutcome;
  readonly payout: number;
}

export interface BlackjackSeat {
  readonly player: PlayerId;
  readonly chips: number;
  readonly hands: readonly BlackjackHand[];
  readonly insuranceBet: number;
  readonly insuranceDecided: boolean;
  readonly betPlaced: boolean;
}

export interface BlackjackState {
  readonly config: BlackjackConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: BlackjackPhase;
  readonly shoe: readonly Card[];
  readonly discardPile: readonly Card[];
  readonly cutCardRemaining: number;
  readonly needsReshuffle: boolean;
  readonly dealerHand: readonly Card[];
  readonly dealerRevealed: boolean;
  readonly seats: Readonly<Record<PlayerId, BlackjackSeat>>;
  readonly activeSeatIndex: number;
  readonly activeHandIndex: number;
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type BlackjackAction =
  | { readonly type: 'place_bet'; readonly player: PlayerId; readonly amount: number }
  | { readonly type: 'take_insurance'; readonly player: PlayerId }
  | { readonly type: 'decline_insurance'; readonly player: PlayerId }
  | { readonly type: 'hit'; readonly player: PlayerId }
  | { readonly type: 'stand'; readonly player: PlayerId }
  | { readonly type: 'double'; readonly player: PlayerId }
  | { readonly type: 'split'; readonly player: PlayerId }
  | { readonly type: 'surrender'; readonly player: PlayerId }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface BlackjackViewData {
  readonly config: BlackjackConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly shoeCount: number;
  readonly needsReshuffle: boolean;
  readonly discardPile: readonly Card[];
  readonly dealerHand: readonly VisibleOrHiddenCard[];
  readonly dealerRevealed: boolean;
  readonly seats: Readonly<Record<PlayerId, BlackjackSeat>>;
  readonly activePlayer: PlayerId | null;
  readonly activeHandIndex: number;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
}

export type BlackjackView = PlayerView<BlackjackViewData>;

export interface BlackjackHandEval {
  readonly total: number;
  readonly isSoft: boolean;
  readonly isBlackjack: boolean;
  readonly isBust: boolean;
  readonly isPair: boolean;
  readonly pairRankValue: number | null;
}

export function getBlackjackCardValue(card: Card): number {
  if (card.kind === 'joker') {
    return 10;
  }
  switch (card.rank) {
    case 'A':
      return 11;
    case 'K':
    case 'Q':
    case 'J':
    case '10':
      return 10;
    default:
      return Number(card.rank);
  }
}

export function evaluateBlackjackHand(
  cards: readonly Card[],
  isFromSplit = false,
): BlackjackHandEval {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.kind === 'standard' && card.rank === 'A') {
      aces += 1;
      total += 11;
    } else {
      total += getBlackjackCardValue(card);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const isSoft = aces > 0 && total <= 21;
  const isBlackjack = !isFromSplit && cards.length === 2 && total === 21;
  const isBust = total > 21;
  const isPair =
    cards.length === 2 &&
    getBlackjackCardValue(cards[0]!) === getBlackjackCardValue(cards[1]!);
  const pairRankValue = isPair ? getBlackjackCardValue(cards[0]!) : null;
  return {
    total,
    isSoft,
    isBlackjack,
    isBust,
    isPair,
    pairRankValue,
  };
}

function buildShuffledShoe(config: BlackjackConfig, rng: Rng): {
  shoe: Card[];
  cutCardRemaining: number;
} {
  const numDecks = Number(config.decks);
  const raw = buildDeck({ decks: numDecks, jokersPerDeck: 0 });
  const shoe = rng.shuffle(raw);
  const cutCardRemaining = Math.max(12, Math.floor(shoe.length * (1 - config.cutCardRatio)));
  return { shoe, cutCardRemaining };
}

function drawFromShoe(
  shoe: Card[],
  discardPile: Card[],
  config: BlackjackConfig,
  rng: Rng,
): { card: Card; shoe: Card[]; discardPile: Card[]; reshuffled: boolean } {
  let pool = shoe;
  let discards = discardPile;
  let reshuffled = false;
  if (pool.length === 0) {
    if (discards.length > 0) {
      pool = rng.shuffle(discards);
      discards = [];
    } else {
      pool = buildShuffledShoe(config, rng).shoe;
    }
    reshuffled = true;
  }
  const card = pool.shift()!;
  return { card, shoe: pool, discardPile: discards, reshuffled };
}

function createEmptySeats(
  players: readonly PlayerId[],
  startingChips: number,
): Record<PlayerId, BlackjackSeat> {
  const seats: Record<PlayerId, BlackjackSeat> = {};
  for (const player of players) {
    seats[player] = {
      player,
      chips: startingChips,
      hands: [],
      insuranceBet: 0,
      insuranceDecided: false,
      betPlaced: false,
    };
  }
  return seats;
}

function resolveDealerAndSettle(
  state: BlackjackState,
  rng: Rng,
): { state: BlackjackState; events: GameEvent[] } {
  let seq = state.eventSeq;
  const events: GameEvent[] = [];
  const shoe = state.shoe.slice();
  let discardPile = state.discardPile.slice();
  const dealerHand = state.dealerHand.slice();
  let needsReshuffle = state.needsReshuffle;

  const anyStandingHand = state.players.some((p) =>
    state.seats[p]!.hands.some((h) => h.status === 'stood'),
  );

  if (anyStandingHand) {
    while (true) {
      const evalDealer = evaluateBlackjackHand(dealerHand);
      if (evalDealer.total > 17) {
        break;
      }
      if (
        evalDealer.total === 17 &&
        (!evalDealer.isSoft || state.config.dealerSoft17 === 'stand')
      ) {
        break;
      }
      const drawn = drawFromShoe(shoe, discardPile, state.config, rng);
      dealerHand.push(drawn.card);
      discardPile = drawn.discardPile;
      if (drawn.reshuffled) {
        needsReshuffle = true;
      }
    }
  }

  const dealerEval = evaluateBlackjackHand(dealerHand);
  const nextSeats: Record<PlayerId, BlackjackSeat> = {};
  const delta: ScoreDelta = {};

  for (const player of state.players) {
    const seat = state.seats[player]!;
    let chips = seat.chips;
    let totalReturned = 0;
    let totalWagered = seat.insuranceBet;

    if (seat.insuranceBet > 0 && dealerEval.isBlackjack) {
      const insuranceReturn = seat.insuranceBet * 3;
      chips += insuranceReturn;
      totalReturned += insuranceReturn;
    }

    const settledHands: BlackjackHand[] = seat.hands.map((hand) => {
      totalWagered += hand.bet;
      const handEval = evaluateBlackjackHand(hand.cards, hand.isFromSplit);

      let outcome: BlackjackHandOutcome = 'loss';
      let payout = 0;

      if (hand.status === 'surrendered') {
        outcome = 'surrender';
        payout = Math.floor(hand.bet / 2);
      } else if (hand.status === 'busted') {
        outcome = 'loss';
        payout = 0;
      } else if (hand.status === 'blackjack' && !dealerEval.isBlackjack) {
        outcome = 'blackjack';
        payout =
          state.config.blackjackPayout === '3:2'
            ? hand.bet + Math.floor(hand.bet * 1.5)
            : hand.bet + Math.floor(hand.bet * 1.2);
      } else if (dealerEval.isBlackjack && hand.status !== 'blackjack') {
        outcome = 'loss';
        payout = 0;
      } else if (hand.status === 'blackjack' && dealerEval.isBlackjack) {
        outcome = 'push';
        payout = hand.bet;
      } else if (dealerEval.isBust) {
        outcome = 'win';
        payout = hand.bet * 2;
      } else if (handEval.total > dealerEval.total) {
        outcome = 'win';
        payout = hand.bet * 2;
      } else if (handEval.total < dealerEval.total) {
        outcome = 'loss';
        payout = 0;
      } else {
        outcome = 'push';
        payout = hand.bet;
      }

      chips += payout;
      totalReturned += payout;
      return {
        ...hand,
        outcome,
        payout,
      };
    });

    delta[player] = totalReturned - totalWagered;
    nextSeats[player] = {
      ...seat,
      chips,
      hands: settledHands,
    };
  }

  if (shoe.length <= state.cutCardRemaining) {
    needsReshuffle = true;
  }

  const allBroke = state.players.every((p) => nextSeats[p]!.chips < state.config.minBet);
  const matchOver = state.round >= state.config.targetRounds || allBroke;
  const phase: BlackjackPhase = matchOver ? 'match_over' : 'round_over';

  seq += 1;
  events.push({
    type: 'round_scored',
    seq,
    payload: {
      round: state.round,
      dealerTotal: dealerEval.total,
      dealerBlackjack: dealerEval.isBlackjack,
      delta,
    },
  });

  if (matchOver) {
    seq += 1;
    events.push({
      type: 'match_ended',
      seq,
      payload: {
        round: state.round,
        chips: Object.fromEntries(state.players.map((p) => [p, nextSeats[p]!.chips])),
      },
    });
  }

  return {
    state: {
      ...state,
      phase,
      shoe,
      discardPile,
      needsReshuffle,
      dealerHand,
      dealerRevealed: true,
      seats: nextSeats,
      activeSeatIndex: -1,
      activeHandIndex: -1,
      lastRoundDelta: delta,
      eventSeq: seq,
    },
    events,
  };
}

function advanceTurnOrSettle(
  state: BlackjackState,
  rng: Rng,
): { state: BlackjackState; events: GameEvent[] } {
  let seatIdx = state.activeSeatIndex;
  let handIdx = state.activeHandIndex;

  while (seatIdx < state.players.length) {
    const player = state.players[seatIdx]!;
    const seat = state.seats[player]!;
    while (handIdx < seat.hands.length) {
      const hand = seat.hands[handIdx]!;
      if (hand.status === 'playing') {
        return {
          state: {
            ...state,
            phase: 'player_turns',
            activeSeatIndex: seatIdx,
            activeHandIndex: handIdx,
          },
          events: [],
        };
      }
      handIdx += 1;
    }
    seatIdx += 1;
    handIdx = 0;
  }

  return resolveDealerAndSettle(state, rng);
}

function dealInitialCards(
  state: BlackjackState,
  rng: Rng,
): { state: BlackjackState; events: GameEvent[] } {
  const shoe = state.shoe.slice();
  let discardPile = state.discardPile.slice();
  let needsReshuffle = state.needsReshuffle;
  const nextSeats: Record<PlayerId, BlackjackSeat> = {};
  const playerCards: Record<PlayerId, Card[]> = {};

  for (const p of state.players) {
    playerCards[p] = [];
  }
  const dealerHand: Card[] = [];

  for (let pass = 0; pass < 2; pass += 1) {
    for (const p of state.players) {
      const seat = state.seats[p]!;
      if (seat.hands.length === 0) {
        continue;
      }
      const drawn = drawFromShoe(shoe, discardPile, state.config, rng);
      playerCards[p]!.push(drawn.card);
      discardPile = drawn.discardPile;
      if (drawn.reshuffled) {
        needsReshuffle = true;
      }
    }
    const dealerDrawn = drawFromShoe(shoe, discardPile, state.config, rng);
    dealerHand.push(dealerDrawn.card);
    discardPile = dealerDrawn.discardPile;
    if (dealerDrawn.reshuffled) {
      needsReshuffle = true;
    }
  }

  for (const p of state.players) {
    const seat = state.seats[p]!;
    if (seat.hands.length === 0) {
      nextSeats[p] = seat;
      continue;
    }
    const cards = playerCards[p]!;
    const evalHand = evaluateBlackjackHand(cards, false);
    const baseHand = seat.hands[0]!;
    nextSeats[p] = {
      ...seat,
      hands: [
        {
          ...baseHand,
          cards,
          status: evalHand.isBlackjack ? 'blackjack' : 'playing',
        },
      ],
    };
  }

  const dealerUp = dealerHand[0];
  const dealerUpIsAce = dealerUp?.kind === 'standard' && dealerUp.rank === 'A';
  const anyInsuranceEligible =
    state.config.allowInsurance &&
    dealerUpIsAce &&
    state.players.some((p) => {
      const seat = nextSeats[p]!;
      return seat.hands.length > 0 && seat.chips >= Math.floor(seat.hands[0]!.bet / 2);
    });

  const dealtState: BlackjackState = {
    ...state,
    shoe,
    discardPile,
    needsReshuffle,
    dealerHand,
    dealerRevealed: false,
    seats: nextSeats,
    activeSeatIndex: 0,
    activeHandIndex: 0,
  };

  if (anyInsuranceEligible) {
    return {
      state: {
        ...dealtState,
        phase: 'insurance',
      },
      events: [],
    };
  }

  const dealerEval = evaluateBlackjackHand(dealerHand);
  if (dealerEval.isBlackjack) {
    return resolveDealerAndSettle(dealtState, rng);
  }

  return advanceTurnOrSettle(dealtState, rng);
}

export function initBlackjackFromDeck(
  players: PlayerId[],
  config: BlackjackConfig,
  presetShoe: readonly Card[],
  seed = 'tutorial-blackjack',
): BlackjackState {
  if (players.length < 1 || players.length > 7) {
    throw new RangeError(`blackjack requires 1 to 7 players, received ${players.length}`);
  }
  const parsed = blackjackConfigSchema.parse(config);
  const seats = createEmptySeats(players, parsed.startingChips);
  const delta: ScoreDelta = {};
  for (const p of players) {
    delta[p] = 0;
  }
  return {
    config: parsed,
    players: players.slice(),
    matchSeed: seed,
    round: 1,
    roundSeed: `${seed}:round-1`,
    phase: 'betting',
    shoe: presetShoe.slice(),
    discardPile: [],
    cutCardRemaining: Math.max(8, Math.floor(presetShoe.length * (1 - parsed.cutCardRatio))),
    needsReshuffle: false,
    dealerHand: [],
    dealerRevealed: false,
    seats,
    activeSeatIndex: -1,
    activeHandIndex: -1,
    lastRoundDelta: delta,
    eventSeq: 0,
  };
}

export const blackjackModule: GameModule<
  BlackjackState,
  BlackjackAction,
  BlackjackConfig,
  BlackjackViewData
> = {
  id: 'blackjack',
  defaultConfig: DEFAULT_BLACKJACK_CONFIG,
  configSchema: blackjackConfigSchema,
  minPlayers: 1,
  maxPlayers: 7,

  deckPlan(_players: number, config: BlackjackConfig): DeckSpec {
    const parsed = blackjackConfigSchema.parse(config);
    return {
      decks: Number(parsed.decks),
      jokersPerDeck: 0,
    };
  },

  init(players: PlayerId[], config: BlackjackConfig, rng: Rng): BlackjackState {
    if (players.length < 1 || players.length > 7) {
      throw new RangeError(`blackjack requires 1 to 7 players, received ${players.length}`);
    }
    const parsed = blackjackConfigSchema.parse(config);
    const roundRng = rng.fork('round-1');
    const { shoe, cutCardRemaining } = buildShuffledShoe(parsed, roundRng);
    const seats = createEmptySeats(players, parsed.startingChips);
    const delta: ScoreDelta = {};
    for (const p of players) {
      delta[p] = 0;
    }

    return {
      config: parsed,
      players: players.slice(),
      matchSeed: rng.seed,
      round: 1,
      roundSeed: roundRng.seed,
      phase: 'betting',
      shoe,
      discardPile: [],
      cutCardRemaining,
      needsReshuffle: false,
      dealerHand: [],
      dealerRevealed: false,
      seats,
      activeSeatIndex: -1,
      activeHandIndex: -1,
      lastRoundDelta: delta,
      eventSeq: 0,
    };
  },

  legalActions(state: BlackjackState, player: PlayerId): BlackjackAction[] {
    const seat = state.seats[player];
    if (!seat) {
      return [];
    }

    if (state.phase === 'betting') {
      if (seat.betPlaced || seat.chips < state.config.minBet) {
        return [];
      }
      const cap = Math.min(state.config.maxBet, seat.chips);
      const candidates = [
        state.config.minBet,
        state.config.minBet * 2,
        state.config.minBet * 5,
        cap,
      ];
      const unique = Array.from(
        new Set(candidates.filter((amt) => amt >= state.config.minBet && amt <= cap)),
      ).sort((a, b) => a - b);
      return unique.map((amount) => ({ type: 'place_bet' as const, player, amount }));
    }

    if (state.phase === 'insurance') {
      if (seat.insuranceDecided || seat.hands.length === 0) {
        return [];
      }
      const actions: BlackjackAction[] = [{ type: 'decline_insurance', player }];
      const insCost = Math.floor(seat.hands[0]!.bet / 2);
      if (insCost > 0 && seat.chips >= insCost) {
        actions.unshift({ type: 'take_insurance', player });
      }
      return actions;
    }

    if (state.phase === 'player_turns') {
      const activePlayer = state.players[state.activeSeatIndex];
      if (activePlayer !== player) {
        return [];
      }
      const hand = seat.hands[state.activeHandIndex];
      if (!hand || hand.status !== 'playing') {
        return [];
      }
      const actions: BlackjackAction[] = [
        { type: 'hit', player },
        { type: 'stand', player },
      ];
      const evalHand = evaluateBlackjackHand(hand.cards, hand.isFromSplit);

      if (
        hand.cards.length === 2 &&
        state.config.allowDoubleDown &&
        (!hand.isFromSplit || state.config.allowDoubleAfterSplit) &&
        seat.chips >= hand.bet
      ) {
        actions.push({ type: 'double', player });
      }

      if (
        hand.cards.length === 2 &&
        evalHand.isPair &&
        state.config.allowSplit &&
        seat.hands.length <= state.config.maxSplits &&
        seat.chips >= hand.bet
      ) {
        actions.push({ type: 'split', player });
      }

      if (
        hand.cards.length === 2 &&
        state.config.allowSurrender &&
        !hand.isFromSplit &&
        seat.hands.length === 1
      ) {
        actions.push({ type: 'surrender', player });
      }

      return actions;
    }

    if (state.phase === 'round_over') {
      return [{ type: 'next_round', player }];
    }

    return [];
  },

  apply(
    state: BlackjackState,
    action: BlackjackAction,
    rng: Rng,
  ): { state: BlackjackState; events: GameEvent[] } {
    const seat = state.seats[action.player];
    if (!seat) {
      throw new Error(`Unknown player ${action.player}`);
    }

    let seq = state.eventSeq;
    const events: GameEvent[] = [];

    if (action.type === 'place_bet') {
      if (state.phase !== 'betting' || seat.betPlaced) {
        throw new Error(`Illegal action ${action.type} for ${action.player}`);
      }
      const maxAllowed = Math.min(state.config.maxBet, seat.chips);
      if (
        !Number.isInteger(action.amount) ||
        action.amount < state.config.minBet ||
        action.amount > maxAllowed
      ) {
        throw new Error(`Invalid bet amount ${action.amount} for ${action.player}`);
      }

      const nextSeats: Record<PlayerId, BlackjackSeat> = {
        ...state.seats,
        [action.player]: {
          ...seat,
          chips: seat.chips - action.amount,
          betPlaced: true,
          hands: [
            {
              cards: [],
              bet: action.amount,
              status: 'playing',
              isFromSplit: false,
              isDoubled: false,
              outcome: null,
              payout: 0,
            },
          ],
        },
      };

      seq += 1;
      events.push({
        type: 'bet_placed',
        seq,
        actor: action.player,
        payload: { round: state.round, amount: action.amount },
      });

      const updated: BlackjackState = {
        ...state,
        seats: nextSeats,
        eventSeq: seq,
      };

      const allBet = state.players.every(
        (p) => updated.seats[p]!.betPlaced || updated.seats[p]!.chips < state.config.minBet,
      );
      if (!allBet) {
        return { state: updated, events };
      }

      const dealt = dealInitialCards(updated, rng);
      return { state: dealt.state, events: [...events, ...dealt.events] };
    }

    if (action.type === 'take_insurance' || action.type === 'decline_insurance') {
      if (state.phase !== 'insurance' || seat.insuranceDecided || seat.hands.length === 0) {
        throw new Error(`Illegal action ${action.type} for ${action.player}`);
      }
      const insCost = action.type === 'take_insurance' ? Math.floor(seat.hands[0]!.bet / 2) : 0;
      if (insCost > seat.chips) {
        throw new Error(`Insufficient chips for insurance for ${action.player}`);
      }

      const nextSeats: Record<PlayerId, BlackjackSeat> = {
        ...state.seats,
        [action.player]: {
          ...seat,
          chips: seat.chips - insCost,
          insuranceBet: insCost,
          insuranceDecided: true,
        },
      };

      seq += 1;
      events.push({
        type: action.type,
        seq,
        actor: action.player,
        payload: { insuranceBet: insCost },
      });

      const updated: BlackjackState = {
        ...state,
        seats: nextSeats,
        eventSeq: seq,
      };

      const allDecided = state.players.every(
        (p) => updated.seats[p]!.insuranceDecided || updated.seats[p]!.hands.length === 0,
      );
      if (!allDecided) {
        return { state: updated, events };
      }

      const dealerEval = evaluateBlackjackHand(updated.dealerHand);
      if (dealerEval.isBlackjack) {
        const settled = resolveDealerAndSettle(updated, rng);
        return { state: settled.state, events: [...events, ...settled.events] };
      }

      const nextTurn = advanceTurnOrSettle(
        { ...updated, activeSeatIndex: 0, activeHandIndex: 0 },
        rng,
      );
      return { state: nextTurn.state, events: [...events, ...nextTurn.events] };
    }

    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        throw new Error(`Illegal action next_round during ${state.phase}`);
      }
      const nextRoundNumber = state.round + 1;
      const roundRng = rng.fork(`round-${nextRoundNumber}`);

      const oldCards: Card[] = [...state.discardPile, ...state.dealerHand];
      for (const p of state.players) {
        for (const h of state.seats[p]!.hands) {
          oldCards.push(...h.cards);
        }
      }

      let shoe = state.shoe.slice();
      let discardPile = oldCards;
      let cutCardRemaining = state.cutCardRemaining;
      let needsReshuffle = state.needsReshuffle;

      if (needsReshuffle || shoe.length <= cutCardRemaining) {
        const rebuilt = buildShuffledShoe(state.config, roundRng);
        shoe = rebuilt.shoe;
        cutCardRemaining = rebuilt.cutCardRemaining;
        discardPile = [];
        needsReshuffle = false;
      }

      const nextSeats: Record<PlayerId, BlackjackSeat> = {};
      const delta: ScoreDelta = {};
      for (const p of state.players) {
        const prev = state.seats[p]!;
        nextSeats[p] = {
          player: p,
          chips: prev.chips,
          hands: [],
          insuranceBet: 0,
          insuranceDecided: false,
          betPlaced: false,
        };
        delta[p] = 0;
      }

      seq += 1;
      events.push({
        type: 'round_started',
        seq,
        actor: action.player,
        payload: { round: nextRoundNumber, roundSeed: roundRng.seed },
      });

      return {
        state: {
          ...state,
          round: nextRoundNumber,
          roundSeed: roundRng.seed,
          phase: 'betting',
          shoe,
          discardPile,
          cutCardRemaining,
          needsReshuffle,
          dealerHand: [],
          dealerRevealed: false,
          seats: nextSeats,
          activeSeatIndex: -1,
          activeHandIndex: -1,
          lastRoundDelta: delta,
          eventSeq: seq,
        },
        events,
      };
    }

    // Player turn actions
    const legal = this.legalActions(state, action.player);
    if (!legal.some((a) => a.type === action.type)) {
      throw new Error(`Illegal action ${action.type} for ${action.player}`);
    }

    const handIdx = state.activeHandIndex;
    const hand = seat.hands[handIdx]!;
    const shoe = state.shoe.slice();
    let discardPile = state.discardPile.slice();
    let needsReshuffle = state.needsReshuffle;

    if (action.type === 'stand') {
      const nextHands = seat.hands.slice();
      nextHands[handIdx] = { ...hand, status: 'stood' };
      const nextSeats = {
        ...state.seats,
        [action.player]: { ...seat, hands: nextHands },
      };
      seq += 1;
      events.push({
        type: 'player_stand',
        seq,
        actor: action.player,
        payload: { handIndex: handIdx },
      });
      const res = advanceTurnOrSettle({ ...state, seats: nextSeats, eventSeq: seq }, rng);
      return { state: res.state, events: [...events, ...res.events] };
    }

    if (action.type === 'surrender') {
      const nextHands = seat.hands.slice();
      nextHands[handIdx] = { ...hand, status: 'surrendered' };
      const nextSeats = {
        ...state.seats,
        [action.player]: { ...seat, hands: nextHands },
      };
      seq += 1;
      events.push({
        type: 'player_surrender',
        seq,
        actor: action.player,
        payload: { handIndex: handIdx },
      });
      const res = advanceTurnOrSettle({ ...state, seats: nextSeats, eventSeq: seq }, rng);
      return { state: res.state, events: [...events, ...res.events] };
    }

    if (action.type === 'hit' || action.type === 'double') {
      const drawn = drawFromShoe(shoe, discardPile, state.config, rng);
      discardPile = drawn.discardPile;
      if (drawn.reshuffled) {
        needsReshuffle = true;
      }
      const nextCards = [...hand.cards, drawn.card];
      const evalHand = evaluateBlackjackHand(nextCards, hand.isFromSplit);
      const isDouble = action.type === 'double';
      const nextStatus: BlackjackHandStatus = evalHand.isBust
        ? 'busted'
        : isDouble || evalHand.total === 21
          ? 'stood'
          : 'playing';

      const nextHands = seat.hands.slice();
      nextHands[handIdx] = {
        ...hand,
        cards: nextCards,
        bet: isDouble ? hand.bet * 2 : hand.bet,
        isDoubled: isDouble,
        status: nextStatus,
      };
      const nextSeats = {
        ...state.seats,
        [action.player]: {
          ...seat,
          chips: isDouble ? seat.chips - hand.bet : seat.chips,
          hands: nextHands,
        },
      };

      seq += 1;
      events.push({
        type: isDouble ? 'player_double' : 'player_hit',
        seq,
        actor: action.player,
        payload: { handIndex: handIdx, total: evalHand.total },
      });

      const res = advanceTurnOrSettle(
        {
          ...state,
          shoe,
          discardPile,
          needsReshuffle,
          seats: nextSeats,
          eventSeq: seq,
        },
        rng,
      );
      return { state: res.state, events: [...events, ...res.events] };
    }

    // action.type === 'split'
    const c0 = hand.cards[0]!;
    const c1 = hand.cards[1]!;
    const d0 = drawFromShoe(shoe, discardPile, state.config, rng);
    discardPile = d0.discardPile;
    const d1 = drawFromShoe(shoe, discardPile, state.config, rng);
    discardPile = d1.discardPile;
    if (d0.reshuffled || d1.reshuffled) {
      needsReshuffle = true;
    }

    const splitAces =
      c0.kind === 'standard' && c0.rank === 'A' && c1.kind === 'standard' && c1.rank === 'A';
    const handA: BlackjackHand = {
      cards: [c0, d0.card],
      bet: hand.bet,
      status: splitAces ? 'stood' : 'playing',
      isFromSplit: true,
      isDoubled: false,
      outcome: null,
      payout: 0,
    };
    const handB: BlackjackHand = {
      cards: [c1, d1.card],
      bet: hand.bet,
      status: splitAces ? 'stood' : 'playing',
      isFromSplit: true,
      isDoubled: false,
      outcome: null,
      payout: 0,
    };

    const nextHands = seat.hands.slice();
    nextHands.splice(handIdx, 1, handA, handB);

    const nextSeats = {
      ...state.seats,
      [action.player]: {
        ...seat,
        chips: seat.chips - hand.bet,
        hands: nextHands,
      },
    };

    seq += 1;
    events.push({
      type: 'player_split',
      seq,
      actor: action.player,
      payload: { handIndex: handIdx },
    });

    const res = advanceTurnOrSettle(
      {
        ...state,
        shoe,
        discardPile,
        needsReshuffle,
        seats: nextSeats,
        eventSeq: seq,
      },
      rng,
    );
    return { state: res.state, events: [...events, ...res.events] };
  },

  viewFor(state: BlackjackState, player: PlayerId): BlackjackView {
    const visibleDealerHand: VisibleOrHiddenCard[] = state.dealerHand.map((card, idx) => {
      if (idx === 1 && !state.dealerRevealed) {
        const hidden: HiddenCard = { id: 'dealer-hole', hidden: true };
        return hidden;
      }
      return card;
    });

    const scores: Record<PlayerId, number> = {};
    for (const p of state.players) {
      scores[p] = state.seats[p]!.chips;
    }

    const activePlayer =
      state.phase === 'player_turns' && state.activeSeatIndex >= 0
        ? (state.players[state.activeSeatIndex] ?? null)
        : null;

    return {
      viewer: player,
      phase: state.phase,
      round: state.round,
      data: {
        config: state.config,
        players: state.players,
        roundSeed: state.roundSeed,
        shoeCount: state.shoe.length,
        needsReshuffle: state.needsReshuffle,
        discardPile: state.discardPile,
        dealerHand: visibleDealerHand,
        dealerRevealed: state.dealerRevealed,
        seats: state.seats,
        activePlayer,
        activeHandIndex: state.activeHandIndex,
        scores,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: BlackjackState): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state: BlackjackState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: BlackjackState): boolean {
    return state.phase === 'match_over';
  },
};
