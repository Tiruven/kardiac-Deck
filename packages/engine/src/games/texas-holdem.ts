import { z } from 'zod';
import {
  withFieldMeta,
  withSchemaMeta,
  type DeckSpec,
  type GameEvent,
  type HiddenCard,
  type PlayerId,
  type PlayerView,
  type Rng,
  type ScoreDelta,
  type StandardCard,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';
import { evaluatePokerHand, type EvaluatedPokerHand } from './poker-eval.js';

export const holdemConfigSchema = withSchemaMeta(
  z.object({
    startingChips: withFieldMeta(z.number().int().min(100).max(50000).default(1000), {
      labelKey: 'games.texasHoldem.settings.startingChips.label',
      step: 100,
      order: 1,
    }),
    smallBlind: withFieldMeta(z.number().int().min(1).max(1000).default(10), {
      labelKey: 'games.texasHoldem.settings.smallBlind.label',
      step: 5,
      order: 2,
    }),
    bigBlind: withFieldMeta(z.number().int().min(2).max(2000).default(20), {
      labelKey: 'games.texasHoldem.settings.bigBlind.label',
      step: 10,
      order: 3,
    }),
    targetHands: withFieldMeta(z.number().int().min(1).max(100).default(10), {
      labelKey: 'games.texasHoldem.settings.targetHands.label',
      step: 1,
      order: 4,
    }),
  }),
  {
    presets: [
      {
        id: 'cash_standard',
        labelKey: 'games.texasHoldem.presets.cash_standard',
        values: { startingChips: 1000, smallBlind: 10, bigBlind: 20, targetHands: 10 },
      },
      {
        id: 'turbo',
        labelKey: 'games.texasHoldem.presets.turbo',
        values: { startingChips: 500, smallBlind: 25, bigBlind: 50, targetHands: 6 },
      },
      {
        id: 'deep_stack',
        labelKey: 'games.texasHoldem.presets.deep_stack',
        values: { startingChips: 5000, smallBlind: 10, bigBlind: 20, targetHands: 15 },
      },
    ],
  },
);

export type HoldemConfig = z.infer<typeof holdemConfigSchema>;
export const DEFAULT_HOLDEM_CONFIG: HoldemConfig = holdemConfigSchema.parse({});

export type HoldemStreet = 'preflop' | 'flop' | 'turn' | 'river';
export type HoldemPhase = 'betting' | 'hand_over' | 'match_over';

export interface HoldemSeat {
  readonly player: PlayerId;
  readonly chips: number;
  readonly holeCards: readonly StandardCard[];
  readonly currentBet: number;
  readonly totalContribution: number;
  readonly folded: boolean;
  readonly allIn: boolean;
  readonly actedThisStreet: boolean;
  readonly eliminated: boolean;
}

export interface HoldemPotSlice {
  readonly amount: number;
  readonly eligiblePlayers: readonly PlayerId[];
}

export interface HoldemState {
  readonly config: HoldemConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: HoldemPhase;
  readonly street: HoldemStreet;
  readonly dealerIndex: number;
  readonly activeIndex: number;
  readonly deck: readonly StandardCard[];
  readonly burnedCards: readonly StandardCard[];
  readonly communityCards: readonly StandardCard[];
  readonly seats: Readonly<Record<PlayerId, HoldemSeat>>;
  readonly pot: number;
  readonly currentBet: number;
  readonly minRaiseIncrement: number;
  readonly lastWinners: readonly PlayerId[];
  readonly lastWinningLabel: string | null;
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type HoldemAction =
  | { readonly type: 'fold'; readonly player: PlayerId }
  | { readonly type: 'check'; readonly player: PlayerId }
  | { readonly type: 'call'; readonly player: PlayerId }
  | { readonly type: 'raise'; readonly player: PlayerId; readonly amount: number }
  | { readonly type: 'next_hand'; readonly player: PlayerId };

export interface HoldemSeatView {
  readonly player: PlayerId;
  readonly chips: number;
  readonly holeCards: readonly (StandardCard | HiddenCard)[];
  readonly currentBet: number;
  readonly totalContribution: number;
  readonly folded: boolean;
  readonly allIn: boolean;
  readonly eliminated: boolean;
}

export interface HoldemViewData {
  readonly config: HoldemConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly street: HoldemStreet;
  readonly dealerIndex: number;
  readonly activePlayer: PlayerId | null;
  readonly communityCards: readonly StandardCard[];
  readonly seats: Readonly<Record<PlayerId, HoldemSeatView>>;
  readonly pot: number;
  readonly sidePots: readonly HoldemPotSlice[];
  readonly currentBet: number;
  readonly myBestHand: EvaluatedPokerHand | null;
  readonly lastWinners: readonly PlayerId[];
  readonly lastWinningLabel: string | null;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
}

export type HoldemView = PlayerView<HoldemViewData>;

export function computeSidePots(
  players: readonly PlayerId[],
  seats: Readonly<Record<PlayerId, HoldemSeat>>,
): HoldemPotSlice[] {
  const levels = Array.from(
    new Set(
      players
        .map((p) => seats[p]!.totalContribution)
        .filter((amt) => amt > 0),
    ),
  ).sort((a, b) => a - b);

  const slices: HoldemPotSlice[] = [];
  let prev = 0;

  for (const level of levels) {
    const diff = level - prev;
    if (diff <= 0) continue;
    let sliceAmount = 0;
    const eligible: PlayerId[] = [];
    for (const p of players) {
      const s = seats[p]!;
      const contrib = Math.min(diff, Math.max(0, s.totalContribution - prev));
      sliceAmount += contrib;
      if (s.totalContribution >= level && !s.folded) {
        eligible.push(p);
      }
    }
    if (sliceAmount > 0 && eligible.length > 0) {
      const last = slices[slices.length - 1];
      if (
        last &&
        last.eligiblePlayers.length === eligible.length &&
        last.eligiblePlayers.every((id, i) => id === eligible[i])
      ) {
        slices[slices.length - 1] = {
          amount: last.amount + sliceAmount,
          eligiblePlayers: eligible,
        };
      } else {
        slices.push({ amount: sliceAmount, eligiblePlayers: eligible });
      }
    }
    prev = level;
  }

  return slices;
}

function findNextSeat(
  players: readonly PlayerId[],
  seats: Readonly<Record<PlayerId, HoldemSeat>>,
  startIndex: number,
  predicate: (seat: HoldemSeat) => boolean,
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (startIndex + offset) % n;
    if (predicate(seats[players[idx]!]!)) {
      return idx;
    }
  }
  return -1;
}

function initHand(
  players: readonly PlayerId[],
  prevSeats: Readonly<Record<PlayerId, HoldemSeat>>,
  config: HoldemConfig,
  dealerIndex: number,
  round: number,
  matchSeed: string,
  rng: Rng,
  eventSeq: number,
): HoldemState {
  const roundRng = rng.fork(`round-${round}`);
  const deck = roundRng.shuffle(buildDeck({ decks: 1, jokersPerDeck: 0 })) as StandardCard[];
  const seats: Record<PlayerId, HoldemSeat> = {};
  const activePlayers = players.filter((p) => !prevSeats[p]!.eliminated);

  for (const p of players) {
    const prev = prevSeats[p]!;
    const eliminated = prev.chips <= 0;
    seats[p] = {
      player: p,
      chips: prev.chips,
      holeCards: [],
      currentBet: 0,
      totalContribution: 0,
      folded: eliminated,
      allIn: false,
      actedThisStreet: false,
      eliminated,
    };
  }

  for (let pass = 0; pass < 2; pass += 1) {
    for (const p of activePlayers) {
      const card = deck.shift()!;
      seats[p] = {
        ...seats[p]!,
        holeCards: [...seats[p]!.holeCards, card],
      };
    }
  }

  const sbIndex =
    activePlayers.length === 2
      ? dealerIndex
      : findNextSeat(players, seats, dealerIndex, (s) => !s.eliminated);
  const bbIndex = findNextSeat(players, seats, sbIndex, (s) => !s.eliminated);

  const postBlind = (idx: number, amount: number): number => {
    const pid = players[idx]!;
    const s = seats[pid]!;
    const posted = Math.min(s.chips, amount);
    seats[pid] = {
      ...s,
      chips: s.chips - posted,
      currentBet: posted,
      totalContribution: posted,
      allIn: s.chips - posted === 0,
    };
    return posted;
  };

  const sbPosted = postBlind(sbIndex, config.smallBlind);
  const bbPosted = postBlind(bbIndex, config.bigBlind);
  const pot = sbPosted + bbPosted;
  const currentBet = Math.max(sbPosted, bbPosted);

  const firstActor = findNextSeat(
    players,
    seats,
    bbIndex,
    (s) => !s.eliminated && !s.folded && !s.allIn,
  );

  const zeroDelta: ScoreDelta = {};
  for (const p of players) {
    zeroDelta[p] = 0;
  }

  const state: HoldemState = {
    config,
    players: players.slice(),
    matchSeed,
    round,
    roundSeed: roundRng.seed,
    phase: 'betting',
    street: 'preflop',
    dealerIndex,
    activeIndex: firstActor,
    deck,
    burnedCards: [],
    communityCards: [],
    seats,
    pot,
    currentBet,
    minRaiseIncrement: config.bigBlind,
    lastWinners: [],
    lastWinningLabel: null,
    lastRoundDelta: zeroDelta,
    eventSeq,
  };

  if (firstActor < 0) {
    return runOutAndSettle(state).state;
  }
  return state;
}

function runOutAndSettle(state: HoldemState): { state: HoldemState; events: GameEvent[] } {
  const deck = state.deck.slice();
  const burned = state.burnedCards.slice();
  const community = state.communityCards.slice();

  const nonFolded = state.players.filter((p) => !state.seats[p]!.folded);

  if (nonFolded.length > 1) {
    while (community.length < 5) {
      const burn = deck.shift();
      if (burn) burned.push(burn);
      const count = community.length === 0 ? 3 : 1;
      for (let i = 0; i < count; i += 1) {
        const card = deck.shift();
        if (card) community.push(card);
      }
    }
  }

  const nextSeats: Record<PlayerId, HoldemSeat> = { ...state.seats };
  const winnerSet = new Set<PlayerId>();
  let winningLabel: string | null = null;

  if (nonFolded.length === 1) {
    const sole = nonFolded[0]!;
    winnerSet.add(sole);
    nextSeats[sole] = {
      ...nextSeats[sole]!,
      chips: nextSeats[sole]!.chips + state.pot,
    };
  } else {
    const evals = new Map<PlayerId, EvaluatedPokerHand>();
    for (const p of nonFolded) {
      evals.set(p, evaluatePokerHand([...nextSeats[p]!.holeCards, ...community]));
    }
    const slices = computeSidePots(state.players, nextSeats);
    for (const slice of slices) {
      let bestScore = -1;
      let sliceWinners: PlayerId[] = [];
      for (const p of slice.eligiblePlayers) {
        const score = evals.get(p)!.score;
        if (score > bestScore) {
          bestScore = score;
          sliceWinners = [p];
        } else if (score === bestScore) {
          sliceWinners.push(p);
        }
      }
      if (sliceWinners.length > 0) {
        const share = Math.floor(slice.amount / sliceWinners.length);
        let remainder = slice.amount - share * sliceWinners.length;
        for (const w of sliceWinners) {
          winnerSet.add(w);
          const extra = remainder > 0 ? 1 : 0;
          if (remainder > 0) remainder -= 1;
          nextSeats[w] = {
            ...nextSeats[w]!,
            chips: nextSeats[w]!.chips + share + extra,
          };
          if (!winningLabel) {
            winningLabel = evals.get(w)!.label;
          }
        }
      }
    }
  }

  for (const p of state.players) {
    const s = nextSeats[p]!;
    if (s.chips <= 0) {
      nextSeats[p] = { ...s, eliminated: true };
    }
  }

  const aliveCount = state.players.filter((p) => !nextSeats[p]!.eliminated).length;
  const matchOver = state.round >= state.config.targetHands || aliveCount <= 1;
  const phase: HoldemPhase = matchOver ? 'match_over' : 'hand_over';

  const delta: ScoreDelta = {};
  for (const p of state.players) {
    delta[p] = nextSeats[p]!.chips - state.seats[p]!.chips;
  }

  const seq = state.eventSeq + 1;
  const events: GameEvent[] = [
    {
      type: matchOver ? 'match_ended' : 'hand_settled',
      seq,
      payload: {
        round: state.round,
        winners: Array.from(winnerSet),
        pot: state.pot,
        winningLabel,
      },
    },
  ];

  return {
    state: {
      ...state,
      phase,
      street: nonFolded.length > 1 ? 'river' : state.street,
      activeIndex: -1,
      deck,
      burnedCards: burned,
      communityCards: community,
      seats: nextSeats,
      lastWinners: Array.from(winnerSet),
      lastWinningLabel: winningLabel,
      lastRoundDelta: delta,
      eventSeq: seq,
    },
    events,
  };
}

export const texasHoldemModule: GameModule<
  HoldemState,
  HoldemAction,
  HoldemConfig,
  HoldemViewData
> = {
  id: 'texas-holdem',
  defaultConfig: DEFAULT_HOLDEM_CONFIG,
  configSchema: holdemConfigSchema,
  minPlayers: 2,
  maxPlayers: 9,

  deckPlan(_players: number, _config: HoldemConfig): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players: PlayerId[], config: HoldemConfig, rng: Rng): HoldemState {
    if (players.length < 2 || players.length > 9) {
      throw new RangeError(`texas-holdem requires 2 to 9 players, received ${players.length}`);
    }
    const parsed = holdemConfigSchema.parse(config);
    const initialSeats: Record<PlayerId, HoldemSeat> = {};
    for (const p of players) {
      initialSeats[p] = {
        player: p,
        chips: parsed.startingChips,
        holeCards: [],
        currentBet: 0,
        totalContribution: 0,
        folded: false,
        allIn: false,
        actedThisStreet: false,
        eliminated: false,
      };
    }
    return initHand(players, initialSeats, parsed, 0, 1, rng.seed, rng, 0);
  },

  legalActions(state: HoldemState, player: PlayerId): HoldemAction[] {
    if (state.phase === 'hand_over') {
      return state.players[0] === player || state.players.includes(player)
        ? [{ type: 'next_hand', player }]
        : [];
    }
    if (state.phase !== 'betting') {
      return [];
    }
    if (state.players[state.activeIndex] !== player) {
      return [];
    }

    const seat = state.seats[player]!;
    if (seat.folded || seat.allIn || seat.eliminated) {
      return [];
    }

    const actions: HoldemAction[] = [{ type: 'fold', player }];
    const toCall = Math.max(0, state.currentBet - seat.currentBet);

    if (toCall === 0) {
      actions.push({ type: 'check', player });
    } else {
      actions.push({ type: 'call', player });
    }

    const maxTotalBet = seat.currentBet + seat.chips;
    if (seat.chips > toCall) {
      const minRaiseTo = Math.min(
        maxTotalBet,
        state.currentBet + state.minRaiseIncrement,
      );
      const potRaiseTo = Math.min(
        maxTotalBet,
        Math.max(minRaiseTo, state.currentBet + state.pot),
      );
      const amounts = Array.from(new Set([minRaiseTo, potRaiseTo, maxTotalBet])).filter(
        (amt) => amt > state.currentBet && amt <= maxTotalBet,
      );
      for (const amount of amounts) {
        actions.push({ type: 'raise', player, amount });
      }
    }

    return actions;
  },

  apply(
    state: HoldemState,
    action: HoldemAction,
    rng: Rng,
  ): { state: HoldemState; events: GameEvent[] } {
    if (action.type === 'next_hand') {
      if (state.phase !== 'hand_over') {
        throw new Error(`Illegal next_hand during ${state.phase}`);
      }
      const nextDealer = findNextSeat(
        state.players,
        state.seats,
        state.dealerIndex,
        (s) => s.chips > 0,
      );
      const nextState = initHand(
        state.players,
        state.seats,
        state.config,
        nextDealer >= 0 ? nextDealer : 0,
        state.round + 1,
        state.matchSeed,
        rng,
        state.eventSeq + 1,
      );
      return {
        state: nextState,
        events: [
          {
            type: 'hand_started',
            seq: nextState.eventSeq,
            actor: action.player,
            payload: { round: nextState.round, roundSeed: nextState.roundSeed },
          },
        ],
      };
    }

    const legal = this.legalActions(state, action.player);
    const valid = legal.some((c) => {
      if (c.type !== action.type || c.player !== action.player) return false;
      if (c.type === 'raise' && action.type === 'raise') {
        const seat = state.seats[action.player]!;
        return (
          Number.isInteger(action.amount) &&
          action.amount > state.currentBet &&
          action.amount <= seat.currentBet + seat.chips
        );
      }
      return true;
    });

    if (!valid) {
      throw new Error(`Illegal action ${action.type} for ${action.player}`);
    }

    const seat = state.seats[action.player]!;
    const nextSeats: Record<PlayerId, HoldemSeat> = { ...state.seats };
    let pot = state.pot;
    let currentBet = state.currentBet;
    let minRaiseIncrement = state.minRaiseIncrement;

    if (action.type === 'fold') {
      nextSeats[action.player] = {
        ...seat,
        folded: true,
        actedThisStreet: true,
      };
    } else if (action.type === 'check') {
      nextSeats[action.player] = {
        ...seat,
        actedThisStreet: true,
      };
    } else if (action.type === 'call') {
      const toCall = Math.min(seat.chips, Math.max(0, state.currentBet - seat.currentBet));
      const nextChips = seat.chips - toCall;
      pot += toCall;
      nextSeats[action.player] = {
        ...seat,
        chips: nextChips,
        currentBet: seat.currentBet + toCall,
        totalContribution: seat.totalContribution + toCall,
        allIn: nextChips === 0,
        actedThisStreet: true,
      };
    } else if (action.type === 'raise') {
      const added = action.amount - seat.currentBet;
      const nextChips = seat.chips - added;
      const raiseDelta = action.amount - state.currentBet;
      if (raiseDelta >= minRaiseIncrement) {
        minRaiseIncrement = raiseDelta;
      }
      currentBet = action.amount;
      pot += added;
      nextSeats[action.player] = {
        ...seat,
        chips: nextChips,
        currentBet: action.amount,
        totalContribution: seat.totalContribution + added,
        allIn: nextChips === 0,
        actedThisStreet: true,
      };
      for (const p of state.players) {
        if (p !== action.player && !nextSeats[p]!.folded && !nextSeats[p]!.allIn) {
          nextSeats[p] = { ...nextSeats[p]!, actedThisStreet: false };
        }
      }
    }

    const seq = state.eventSeq + 1;
    const events: GameEvent[] = [
      {
        type: `holdem_${action.type}`,
        seq,
        actor: action.player,
        payload: action.type === 'raise' ? { amount: action.amount } : {},
      },
    ];

    const updatedBase: HoldemState = {
      ...state,
      seats: nextSeats,
      pot,
      currentBet,
      minRaiseIncrement,
      eventSeq: seq,
    };

    const nonFolded = state.players.filter((p) => !nextSeats[p]!.folded);
    if (nonFolded.length === 1) {
      const settled = runOutAndSettle(updatedBase);
      return { state: settled.state, events: [...events, ...settled.events] };
    }

    const canActPlayers = nonFolded.filter((p) => !nextSeats[p]!.allIn);
    const allMatchedAndActed = canActPlayers.every(
      (p) => nextSeats[p]!.actedThisStreet && nextSeats[p]!.currentBet === currentBet,
    );

    if (!allMatchedAndActed) {
      const nextIdx = findNextSeat(
        state.players,
        nextSeats,
        state.activeIndex,
        (s) => !s.folded && !s.allIn && !s.eliminated,
      );
      return {
        state: { ...updatedBase, activeIndex: nextIdx },
        events,
      };
    }

    // Advance street or settle at river
    if (state.street === 'river') {
      const settled = runOutAndSettle(updatedBase);
      return { state: settled.state, events: [...events, ...settled.events] };
    }

    const nextStreet: HoldemStreet =
      state.street === 'preflop' ? 'flop' : state.street === 'flop' ? 'turn' : 'river';
    const deck = state.deck.slice();
    const burned = state.burnedCards.slice();
    const burn = deck.shift();
    if (burn) burned.push(burn);
    const dealCount = nextStreet === 'flop' ? 3 : 1;
    const nextCommunity = state.communityCards.slice();
    for (let i = 0; i < dealCount; i += 1) {
      const card = deck.shift();
      if (card) nextCommunity.push(card);
    }

    const resetSeats: Record<PlayerId, HoldemSeat> = {};
    for (const p of state.players) {
      resetSeats[p] = {
        ...nextSeats[p]!,
        currentBet: 0,
        actedThisStreet: false,
      };
    }

    const nextActor = findNextSeat(
      state.players,
      resetSeats,
      state.dealerIndex,
      (s) => !s.folded && !s.allIn && !s.eliminated,
    );

    const streetState: HoldemState = {
      ...updatedBase,
      street: nextStreet,
      deck,
      burnedCards: burned,
      communityCards: nextCommunity,
      seats: resetSeats,
      currentBet: 0,
      minRaiseIncrement: state.config.bigBlind,
      activeIndex: nextActor,
    };

    if (nextActor < 0 || canActPlayers.length <= 1) {
      const settled = runOutAndSettle(streetState);
      return { state: settled.state, events: [...events, ...settled.events] };
    }

    return { state: streetState, events };
  },

  viewFor(state: HoldemState, player: PlayerId): HoldemView {
    const showShowdown =
      (state.phase === 'hand_over' || state.phase === 'match_over') &&
      state.players.filter((p) => !state.seats[p]!.folded).length > 1;

    const seatsView: Record<PlayerId, HoldemSeatView> = {};
    const scores: Record<PlayerId, number> = {};

    for (const p of state.players) {
      const s = state.seats[p]!;
      scores[p] = s.chips;
      const revealCards = p === player || (showShowdown && !s.folded);
      seatsView[p] = {
        player: s.player,
        chips: s.chips,
        holeCards: revealCards
          ? s.holeCards
          : s.holeCards.map((_, idx) => ({
              id: `hidden-holdem-${p}-${idx}`,
              hidden: true as const,
            })),
        currentBet: s.currentBet,
        totalContribution: s.totalContribution,
        folded: s.folded,
        allIn: s.allIn,
        eliminated: s.eliminated,
      };
    }

    const viewerSeat = state.seats[player];
    const myBestHand =
      viewerSeat && viewerSeat.holeCards.length >= 2 && !viewerSeat.folded
        ? evaluatePokerHand([...viewerSeat.holeCards, ...state.communityCards])
        : null;

    return {
      viewer: player,
      phase: state.phase,
      round: state.round,
      data: {
        config: state.config,
        players: state.players,
        roundSeed: state.roundSeed,
        street: state.street,
        dealerIndex: state.dealerIndex,
        activePlayer:
          state.phase === 'betting' && state.activeIndex >= 0
            ? (state.players[state.activeIndex] ?? null)
            : null,
        communityCards: state.communityCards,
        seats: seatsView,
        pot: state.pot,
        sidePots: computeSidePots(state.players, state.seats),
        currentBet: state.currentBet,
        myBestHand,
        lastWinners: state.lastWinners,
        lastWinningLabel: state.lastWinningLabel,
        scores,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: HoldemState): boolean {
    return state.phase === 'hand_over' || state.phase === 'match_over';
  },

  scoreRound(state: HoldemState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: HoldemState): boolean {
    return state.phase === 'match_over';
  },
};
