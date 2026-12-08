import { z } from 'zod';
import {
  withFieldMeta,
  withSchemaMeta,
  type CardId,
  type DeckSpec,
  type GameEvent,
  type HiddenCard,
  type PlayerId,
  type PlayerView,
  type Rank,
  type Rng,
  type ScoreDelta,
  type StandardCard,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export const PREZIDAN_RANKING_MODES = ['ace_high', 'two_high'] as const;
export const PREZIDAN_STARTER_MODES = ['three_of_clubs', 'random'] as const;
export const PREZIDAN_END_MODES = ['target_score', 'fixed_rounds'] as const;

export const prezidanConfigSchema = withSchemaMeta(
  z.object({
    rankingMode: withFieldMeta(z.enum(PREZIDAN_RANKING_MODES).default('ace_high'), {
      labelKey: 'games.prezidan.settings.rankingMode.label',
      optionLabelKeys: {
        ace_high: 'games.prezidan.settings.rankingMode.options.ace_high',
        two_high: 'games.prezidan.settings.rankingMode.options.two_high',
      },
      order: 1,
    }),
    firstRoundStarter: withFieldMeta(z.enum(PREZIDAN_STARTER_MODES).default('three_of_clubs'), {
      labelKey: 'games.prezidan.settings.firstRoundStarter.label',
      optionLabelKeys: {
        three_of_clubs: 'games.prezidan.settings.firstRoundStarter.options.three_of_clubs',
        random: 'games.prezidan.settings.firstRoundStarter.options.random',
      },
      order: 2,
    }),
    // [VERIFY] Extra cards go to lowest ranked players in rounds 2+
    extraCardsToLowestAfterRound1: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.prezidan.settings.extraCardsToLowestAfterRound1.label',
      order: 3,
    }),
    allowReentryAfterPass: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.prezidan.settings.allowReentryAfterPass.label',
      order: 4,
    }),
    endMode: withFieldMeta(z.enum(PREZIDAN_END_MODES).default('target_score'), {
      labelKey: 'games.prezidan.settings.endMode.label',
      optionLabelKeys: {
        target_score: 'games.prezidan.settings.endMode.options.target_score',
        fixed_rounds: 'games.prezidan.settings.endMode.options.fixed_rounds',
      },
      order: 5,
    }),
    targetScore: withFieldMeta(z.number().int().min(5).max(100).default(15), {
      labelKey: 'games.prezidan.settings.targetScore.label',
      step: 5,
      order: 6,
    }),
    fixedRounds: withFieldMeta(z.number().int().min(1).max(20).default(5), {
      labelKey: 'games.prezidan.settings.fixedRounds.label',
      step: 1,
      order: 7,
    }),
    prezidanPoints: withFieldMeta(z.number().int().min(1).max(10).default(3), {
      labelKey: 'games.prezidan.settings.prezidanPoints.label',
      step: 1,
      order: 8,
    }),
    visPrezidanPoints: withFieldMeta(z.number().int().min(0).max(10).default(2), {
      labelKey: 'games.prezidan.settings.visPrezidanPoints.label',
      step: 1,
      order: 9,
    }),
    neutralPoints: withFieldMeta(z.number().int().min(0).max(10).default(1), {
      labelKey: 'games.prezidan.settings.neutralPoints.label',
      step: 1,
      order: 10,
    }),
    revolutionOnQuad: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.prezidan.settings.revolutionOnQuad.label',
      order: 11,
    }),
    jumpInIdentical: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.prezidan.settings.jumpInIdentical.label',
      order: 12,
    }),
    skipOnEqualRank: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.prezidan.settings.skipOnEqualRank.label',
      order: 13,
    }),
  }),
  {
    presets: [
      {
        id: 'mauritian_default',
        labelKey: 'games.prezidan.presets.mauritian_default',
        values: {
          rankingMode: 'ace_high',
          firstRoundStarter: 'three_of_clubs',
          allowReentryAfterPass: true,
          targetScore: 15,
          revolutionOnQuad: false,
          jumpInIdentical: false,
          skipOnEqualRank: false,
        },
      },
      {
        id: 'two_high',
        labelKey: 'games.prezidan.presets.two_high',
        values: {
          rankingMode: 'two_high',
          targetScore: 15,
        },
      },
      {
        id: 'chaos_house_rules',
        labelKey: 'games.prezidan.presets.chaos_house_rules',
        values: {
          revolutionOnQuad: true,
          jumpInIdentical: true,
          skipOnEqualRank: true,
        },
      },
    ],
  },
);

export type PrezidanConfig = z.infer<typeof prezidanConfigSchema>;
export const DEFAULT_PREZIDAN_CONFIG: PrezidanConfig = prezidanConfigSchema.parse({});

export type PrezidanTitle = 'prezidan' | 'vis_prezidan' | 'neutral' | 'vis_trou' | 'trou';
export type PrezidanPhase = 'exchange' | 'playing' | 'round_over' | 'match_over';

export interface PrezidanState {
  readonly config: PrezidanConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: PrezidanPhase;
  readonly hands: Readonly<Record<PlayerId, readonly StandardCard[]>>;
  readonly pile: readonly StandardCard[];
  readonly pileRank: Rank | null;
  readonly pileQuantity: number;
  readonly lastPlayedBy: PlayerId | null;
  readonly currentPlayerIndex: number;
  readonly passedInTrick: readonly PlayerId[];
  readonly finishOrder: readonly PlayerId[];
  readonly titles: Readonly<Record<PlayerId, PrezidanTitle>>;
  readonly exchangePending: Readonly<Record<PlayerId, number>>;
  readonly revolutionActive: boolean;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
  readonly eventSeq: number;
}

export type PrezidanAction =
  | { readonly type: 'exchange_return'; readonly player: PlayerId; readonly cardIds: readonly CardId[] }
  | { readonly type: 'play_set'; readonly player: PlayerId; readonly cardIds: readonly CardId[] }
  | { readonly type: 'pass'; readonly player: PlayerId }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface PrezidanViewData {
  readonly config: PrezidanConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly hand: readonly StandardCard[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly opponentHands: Readonly<Record<PlayerId, readonly HiddenCard[]>>;
  readonly pile: readonly StandardCard[];
  readonly pileRank: Rank | null;
  readonly pileQuantity: number;
  readonly currentPlayer: PlayerId;
  readonly lastPlayedBy: PlayerId | null;
  readonly finishOrder: readonly PlayerId[];
  readonly titles: Readonly<Record<PlayerId, PrezidanTitle>>;
  readonly exchangeRequiredCount: number;
  readonly revolutionActive: boolean;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly lastRoundDelta: ScoreDelta;
}

export type PrezidanView = PlayerView<PrezidanViewData>;

// Ace high (default): 3 < 4 < ... < K < 2 < A
const ACE_HIGH_ORDER: readonly Rank[] = [
  '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', '2', 'A',
];
// 2 high: 3 < 4 < ... < K < A < 2
const TWO_HIGH_ORDER: readonly Rank[] = [
  '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2',
];

export function getPrezidanRankStrength(
  rank: Rank,
  config: PrezidanConfig,
  revolutionActive = false,
): number {
  const order = config.rankingMode === 'two_high' ? TWO_HIGH_ORDER : ACE_HIGH_ORDER;
  const idx = order.indexOf(rank);
  return revolutionActive ? order.length - 1 - idx : idx;
}

export function isPrezidanBombRank(rank: Rank, config: PrezidanConfig): boolean {
  return config.rankingMode === 'two_high' ? rank === '2' : rank === 'A';
}

export function assignPrezidanTitles(
  finishOrder: readonly PlayerId[],
): Record<PlayerId, PrezidanTitle> {
  const n = finishOrder.length;
  const out: Record<PlayerId, PrezidanTitle> = {};
  if (n === 3) {
    out[finishOrder[0]!] = 'prezidan';
    out[finishOrder[1]!] = 'neutral';
    out[finishOrder[2]!] = 'trou';
    return out;
  }
  out[finishOrder[0]!] = 'prezidan';
  out[finishOrder[1]!] = 'vis_prezidan';
  for (let i = 2; i < n - 2; i += 1) {
    out[finishOrder[i]!] = 'neutral';
  }
  out[finishOrder[n - 2]!] = 'vis_trou';
  out[finishOrder[n - 1]!] = 'trou';
  return out;
}

function sortHandForPrezidan(
  hand: readonly StandardCard[],
  config: PrezidanConfig,
): StandardCard[] {
  return hand
    .slice()
    .sort((a, b) => getPrezidanRankStrength(a.rank, config) - getPrezidanRankStrength(b.rank, config));
}

function findNextActivePlayerIndex(
  startIdx: number,
  players: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  passed: readonly PlayerId[],
  skipPassed: boolean,
): number {
  const n = players.length;
  for (let offset = 1; offset <= n; offset += 1) {
    const idx = (startIdx + offset) % n;
    const p = players[idx]!;
    if ((hands[p]?.length ?? 0) === 0) continue;
    if (skipPassed && passed.includes(p)) continue;
    return idx;
  }
  return -1;
}

function initPrezidanRound(
  players: readonly PlayerId[],
  config: PrezidanConfig,
  round: number,
  prevTitles: Readonly<Record<PlayerId, PrezidanTitle>>,
  prevFinishOrder: readonly PlayerId[],
  scores: Readonly<Record<PlayerId, number>>,
  matchSeed: string,
  rng: Rng,
  eventSeq: number,
): PrezidanState {
  const roundRng = rng.fork(`round-${round}`);
  const deck = roundRng.shuffle(buildDeck({ decks: 1, jokersPerDeck: 0 })) as StandardCard[];

  const hands: Record<PlayerId, StandardCard[]> = {};
  for (const p of players) {
    hands[p] = [];
  }

  let dealOrder = players.slice();
  if (round > 1 && config.extraCardsToLowestAfterRound1 && prevFinishOrder.length === players.length) {
    dealOrder = prevFinishOrder.slice().reverse();
  }

  deck.forEach((card, idx) => {
    const recipient = dealOrder[idx % dealOrder.length]!;
    hands[recipient]!.push(card);
  });

  for (const p of players) {
    hands[p] = sortHandForPrezidan(hands[p]!, config);
  }

  const exchangePending: Record<PlayerId, number> = {};
  let phase: PrezidanPhase = 'playing';

  if (round > 1 && prevFinishOrder.length === players.length) {
    const prez = players.find((p) => prevTitles[p] === 'prezidan');
    const trou = players.find((p) => prevTitles[p] === 'trou');
    if (prez && trou) {
      // Trou automatically gives 2 highest cards to Prezidan
      const trouHand = hands[trou]!;
      const given = trouHand.slice(-2);
      hands[trou] = trouHand.slice(0, -2);
      hands[prez] = sortHandForPrezidan([...hands[prez]!, ...given], config);
      exchangePending[prez] = 2;
      phase = 'exchange';
    }
    const visPrez = players.find((p) => prevTitles[p] === 'vis_prezidan');
    const visTrou = players.find((p) => prevTitles[p] === 'vis_trou');
    if (visPrez && visTrou) {
      const vtHand = hands[visTrou]!;
      const given = vtHand.slice(-1);
      hands[visTrou] = vtHand.slice(0, -1);
      hands[visPrez] = sortHandForPrezidan([...hands[visPrez]!, ...given], config);
      exchangePending[visPrez] = 1;
      phase = 'exchange';
    }
  }

  let starterIdx = 0;
  if (round === 1) {
    if (config.firstRoundStarter === 'three_of_clubs') {
      const idx = players.findIndex((p) =>
        hands[p]!.some((c) => c.suit === 'clubs' && c.rank === '3'),
      );
      starterIdx = idx >= 0 ? idx : 0;
    } else {
      starterIdx = roundRng.nextInt(players.length);
    }
  } else {
    const prezIdx = players.findIndex((p) => prevTitles[p] === 'prezidan');
    starterIdx = prezIdx >= 0 ? prezIdx : 0;
  }

  const zeroDelta: ScoreDelta = {};
  for (const p of players) zeroDelta[p] = 0;

  return {
    config,
    players: players.slice(),
    matchSeed,
    round,
    roundSeed: roundRng.seed,
    phase,
    hands,
    pile: [],
    pileRank: null,
    pileQuantity: 0,
    lastPlayedBy: null,
    currentPlayerIndex: starterIdx,
    passedInTrick: [],
    finishOrder: [],
    titles: prevTitles,
    exchangePending,
    revolutionActive: false,
    scores,
    lastRoundDelta: zeroDelta,
    eventSeq,
  };
}

function finalizePrezidanRound(
  state: PrezidanState,
  finishOrder: readonly PlayerId[],
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
): { state: PrezidanState; events: GameEvent[] } {
  const titles = assignPrezidanTitles(finishOrder);
  const delta: ScoreDelta = {};
  const nextScores: Record<PlayerId, number> = {};

  for (const p of state.players) {
    const title = titles[p]!;
    const pts =
      title === 'prezidan'
        ? state.config.prezidanPoints
        : title === 'vis_prezidan'
          ? state.config.visPrezidanPoints
          : title === 'neutral'
            ? state.config.neutralPoints
            : 0;
    delta[p] = pts;
    nextScores[p] = (state.scores[p] ?? 0) + pts;
  }

  const matchOver =
    state.config.endMode === 'fixed_rounds'
      ? state.round >= state.config.fixedRounds
      : state.players.some((p) => nextScores[p]! >= state.config.targetScore);

  const seq = state.eventSeq + 1;
  return {
    state: {
      ...state,
      phase: matchOver ? 'match_over' : 'round_over',
      hands,
      finishOrder,
      titles,
      scores: nextScores,
      lastRoundDelta: delta,
      eventSeq: seq,
    },
    events: [
      {
        type: matchOver ? 'match_ended' : 'round_scored',
        seq,
        payload: { round: state.round, finishOrder, titles, scores: nextScores },
      },
    ],
  };
}

export const prezidanModule: GameModule<
  PrezidanState,
  PrezidanAction,
  PrezidanConfig,
  PrezidanViewData
> = {
  id: 'prezidan',
  defaultConfig: DEFAULT_PREZIDAN_CONFIG,
  configSchema: prezidanConfigSchema,
  minPlayers: 3,
  maxPlayers: 6,

  deckPlan(_players: number, _config: PrezidanConfig): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players: PlayerId[], config: PrezidanConfig, rng: Rng): PrezidanState {
    if (players.length < 3 || players.length > 6) {
      throw new RangeError(`prezidan requires 3 to 6 players, received ${players.length}`);
    }
    const parsed = prezidanConfigSchema.parse(config);
    const scores: Record<PlayerId, number> = {};
    const initialTitles: Record<PlayerId, PrezidanTitle> = {};
    for (const p of players) {
      scores[p] = 0;
      initialTitles[p] = 'neutral';
    }
    return initPrezidanRound(players, parsed, 1, initialTitles, [], scores, rng.seed, rng, 0);
  },

  legalActions(state: PrezidanState, player: PlayerId): PrezidanAction[] {
    if (state.phase === 'round_over') {
      return state.players[0] === player || state.players.includes(player)
        ? [{ type: 'next_round', player }]
        : [];
    }
    if (state.phase === 'match_over') {
      return [];
    }

    if (state.phase === 'exchange') {
      const need = state.exchangePending[player] ?? 0;
      if (need <= 0) return [];
      const hand = state.hands[player] ?? [];
      return [
        {
          type: 'exchange_return',
          player,
          cardIds: hand.slice(0, need).map((c) => c.id),
        },
      ];
    }

    const active = state.players[state.currentPlayerIndex];
    const hand = state.hands[player] ?? [];
    if (hand.length === 0) return [];

    const byRank = new Map<Rank, StandardCard[]>();
    for (const c of hand) {
      const list = byRank.get(c.rank) ?? [];
      list.push(c);
      byRank.set(c.rank, list);
    }

    const actions: PrezidanAction[] = [];

    if (active !== player) {
      // Jump-in rule: identical cards matching pileRank & pileQuantity
      if (
        state.config.jumpInIdentical &&
        state.pileRank !== null &&
        state.pileQuantity > 0
      ) {
        const matching = byRank.get(state.pileRank) ?? [];
        if (matching.length >= state.pileQuantity) {
          actions.push({
            type: 'play_set',
            player,
            cardIds: matching.slice(0, state.pileQuantity).map((c) => c.id),
          });
        }
      }
      return actions;
    }

    if (state.pileRank === null) {
      for (const cards of byRank.values()) {
        for (let qty = 1; qty <= cards.length; qty += 1) {
          actions.push({
            type: 'play_set',
            player,
            cardIds: cards.slice(0, qty).map((c) => c.id),
          });
        }
      }
      return actions;
    }

    const pileStrength = getPrezidanRankStrength(
      state.pileRank,
      state.config,
      state.revolutionActive,
    );
    for (const [rank, cards] of byRank.entries()) {
      if (cards.length < state.pileQuantity) continue;
      const strength = getPrezidanRankStrength(rank, state.config, state.revolutionActive);
      const canBeat =
        strength > pileStrength || (state.config.skipOnEqualRank && strength === pileStrength);
      if (canBeat) {
        actions.push({
          type: 'play_set',
          player,
          cardIds: cards.slice(0, state.pileQuantity).map((c) => c.id),
        });
      }
    }

    actions.push({ type: 'pass', player });
    return actions;
  },

  apply(
    state: PrezidanState,
    action: PrezidanAction,
    rng: Rng,
  ): { state: PrezidanState; events: GameEvent[] } {
    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        throw new Error(`Illegal next_round during ${state.phase}`);
      }
      const next = initPrezidanRound(
        state.players,
        state.config,
        state.round + 1,
        state.titles,
        state.finishOrder,
        state.scores,
        state.matchSeed,
        rng,
        state.eventSeq + 1,
      );
      return {
        state: next,
        events: [
          {
            type: 'round_started',
            seq: next.eventSeq,
            actor: action.player,
            payload: { round: next.round, roundSeed: next.roundSeed },
          },
        ],
      };
    }

    if (action.type === 'exchange_return') {
      const need = state.exchangePending[action.player] ?? 0;
      if (state.phase !== 'exchange' || need <= 0) {
        throw new Error(`Illegal exchange_return by ${action.player}`);
      }
      const uniqueIds = Array.from(new Set(action.cardIds));
      if (uniqueIds.length !== need) {
        throw new Error(`Must return exactly ${need} cards`);
      }
      const hand = state.hands[action.player] ?? [];
      const handMap = new Map(hand.map((c) => [c.id, c]));
      const returned = uniqueIds.map((id) => {
        const c = handMap.get(id);
        if (!c) throw new Error(`Missing card ${id}`);
        return c;
      });
      const partnerRole: PrezidanTitle =
        state.titles[action.player] === 'prezidan' ? 'trou' : 'vis_trou';
      const partner = state.players.find((p) => state.titles[p] === partnerRole)!;

      const nextHands: Record<PlayerId, readonly StandardCard[]> = {
        ...state.hands,
        [action.player]: hand.filter((c) => !uniqueIds.includes(c.id)),
        [partner]: sortHandForPrezidan([...state.hands[partner]!, ...returned], state.config),
      };
      const nextPending = { ...state.exchangePending, [action.player]: 0 };
      const allDone = Object.values(nextPending).every((v) => v <= 0);
      return {
        state: {
          ...state,
          phase: allDone ? 'playing' : 'exchange',
          hands: nextHands,
          exchangePending: nextPending,
        },
        events: [],
      };
    }

    if (state.phase !== 'playing') {
      throw new Error(`Illegal ${action.type} during ${state.phase}`);
    }

    if (action.type === 'pass') {
      if (state.players[state.currentPlayerIndex] !== action.player || state.pileRank === null) {
        throw new Error(`Illegal pass by ${action.player}`);
      }
      const nextPassed = state.passedInTrick.includes(action.player)
        ? state.passedInTrick
        : [...state.passedInTrick, action.player];
      const skipPassed = !state.config.allowReentryAfterPass;

      // Everyone except lastPlayedBy passed?
      const otherActive = state.players.filter(
        (p) =>
          p !== state.lastPlayedBy &&
          (state.hands[p]?.length ?? 0) > 0 &&
          !nextPassed.includes(p),
      );

      if (otherActive.length === 0) {
        const leader = state.lastPlayedBy!;
        let leaderIdx = state.players.indexOf(leader);
        if ((state.hands[leader]?.length ?? 0) === 0) {
          leaderIdx = findNextActivePlayerIndex(leaderIdx, state.players, state.hands, [], false);
        }
        return {
          state: {
            ...state,
            pile: [],
            pileRank: null,
            pileQuantity: 0,
            lastPlayedBy: null,
            passedInTrick: [],
            currentPlayerIndex: leaderIdx >= 0 ? leaderIdx : 0,
          },
          events: [],
        };
      }

      const nextIdx = findNextActivePlayerIndex(
        state.currentPlayerIndex,
        state.players,
        state.hands,
        nextPassed,
        skipPassed,
      );

      if (nextIdx < 0 || state.players[nextIdx] === state.lastPlayedBy) {
        const leaderIdx = state.players.indexOf(state.lastPlayedBy!);
        const fallbackIdx =
          (state.hands[state.lastPlayedBy!]?.length ?? 0) > 0
            ? leaderIdx
            : findNextActivePlayerIndex(leaderIdx, state.players, state.hands, [], false);
        return {
          state: {
            ...state,
            pile: [],
            pileRank: null,
            pileQuantity: 0,
            lastPlayedBy: null,
            passedInTrick: [],
            currentPlayerIndex: fallbackIdx >= 0 ? fallbackIdx : 0,
          },
          events: [],
        };
      }

      return {
        state: {
          ...state,
          passedInTrick: nextPassed,
          currentPlayerIndex: nextIdx,
        },
        events: [],
      };
    }

    // action.type === 'play_set'
    const hand = state.hands[action.player] ?? [];
    const uniqueIds = Array.from(new Set(action.cardIds));
    const handMap = new Map(hand.map((c) => [c.id, c]));
    const cards = uniqueIds.map((id) => {
      const c = handMap.get(id);
      if (!c) throw new Error(`Player does not hold ${id}`);
      return c;
    });
    if (cards.length === 0 || !cards.every((c) => c.rank === cards[0]!.rank)) {
      throw new Error('Played set must have identical ranks');
    }

    const rank = cards[0]!.rank;
    const isActive = state.players[state.currentPlayerIndex] === action.player;
    const isJumpIn =
      !isActive &&
      state.config.jumpInIdentical &&
      state.pileRank === rank &&
      cards.length === state.pileQuantity;

    if (!isActive && !isJumpIn) {
      throw new Error(`Not ${action.player}'s turn`);
    }

    if (isActive && state.pileRank !== null) {
      if (cards.length !== state.pileQuantity) {
        throw new Error('Must match pile quantity');
      }
      const sNew = getPrezidanRankStrength(rank, state.config, state.revolutionActive);
      const sOld = getPrezidanRankStrength(state.pileRank, state.config, state.revolutionActive);
      const valid = sNew > sOld || (state.config.skipOnEqualRank && sNew === sOld);
      if (!valid) {
        throw new Error('Played rank is not high enough');
      }
    }

    const remainingHand = hand.filter((c) => !uniqueIds.includes(c.id));
    const nextHands: Record<PlayerId, readonly StandardCard[]> = {
      ...state.hands,
      [action.player]: remainingHand,
    };

    const nextFinishOrder =
      remainingHand.length === 0 && !state.finishOrder.includes(action.player)
        ? [...state.finishOrder, action.player]
        : state.finishOrder;

    const playersStillIn = state.players.filter((p) => nextHands[p]!.length > 0);
    if (playersStillIn.length <= 1) {
      const finalOrder =
        playersStillIn.length === 1
          ? [...nextFinishOrder, playersStillIn[0]!]
          : nextFinishOrder;
      return finalizePrezidanRound(state, finalOrder, nextHands);
    }

    let revolutionActive = state.revolutionActive;
    if (state.config.revolutionOnQuad && cards.length === 4) {
      revolutionActive = !revolutionActive;
    }

    const isBomb = isPrezidanBombRank(rank, state.config);
    const seq = state.eventSeq + 1;
    const events: GameEvent[] = [
      {
        type: isBomb ? 'prezidan_bomb' : 'prezidan_play',
        seq,
        actor: action.player,
        payload: { rank, count: cards.length, revolutionActive },
      },
    ];

    if (isBomb) {
      let nextIdx = state.players.indexOf(action.player);
      if (remainingHand.length === 0) {
        nextIdx = findNextActivePlayerIndex(nextIdx, state.players, nextHands, [], false);
      }
      return {
        state: {
          ...state,
          hands: nextHands,
          finishOrder: nextFinishOrder,
          pile: [],
          pileRank: null,
          pileQuantity: 0,
          lastPlayedBy: null,
          passedInTrick: [],
          currentPlayerIndex: nextIdx >= 0 ? nextIdx : 0,
          revolutionActive,
          eventSeq: seq,
        },
        events,
      };
    }

    const equalSkip =
      isActive &&
      state.config.skipOnEqualRank &&
      state.pileRank === rank;

    let nextIdx = findNextActivePlayerIndex(
      state.players.indexOf(action.player),
      state.players,
      nextHands,
      [],
      false,
    );
    if (equalSkip && nextIdx >= 0) {
      const afterSkip = findNextActivePlayerIndex(nextIdx, state.players, nextHands, [], false);
      if (afterSkip >= 0) nextIdx = afterSkip;
    }

    return {
      state: {
        ...state,
        hands: nextHands,
        finishOrder: nextFinishOrder,
        pile: [...state.pile, ...cards],
        pileRank: rank,
        pileQuantity: cards.length,
        lastPlayedBy: action.player,
        passedInTrick: [],
        currentPlayerIndex: nextIdx >= 0 ? nextIdx : 0,
        revolutionActive,
        eventSeq: seq,
      },
      events,
    };
  },

  viewFor(state: PrezidanState, player: PlayerId): PrezidanView {
    const handCounts: Record<PlayerId, number> = {};
    const opponentHands: Record<PlayerId, readonly HiddenCard[]> = {};

    for (const p of state.players) {
      const h = state.hands[p] ?? [];
      handCounts[p] = h.length;
      if (p !== player) {
        opponentHands[p] = h.map((_, idx) => ({
          id: `hidden-prez-${p}-${idx}`,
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
        hand: state.hands[player] ?? [],
        handCounts,
        opponentHands,
        pile: state.pile,
        pileRank: state.pileRank,
        pileQuantity: state.pileQuantity,
        currentPlayer: state.players[state.currentPlayerIndex]!,
        lastPlayedBy: state.lastPlayedBy,
        finishOrder: state.finishOrder,
        titles: state.titles,
        exchangeRequiredCount: state.exchangePending[player] ?? 0,
        revolutionActive: state.revolutionActive,
        scores: state.scores,
        lastRoundDelta: state.lastRoundDelta,
      },
    };
  },

  isRoundOver(state: PrezidanState): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state: PrezidanState): ScoreDelta {
    return { ...state.lastRoundDelta };
  },

  isMatchOver(state: PrezidanState): boolean {
    return state.phase === 'match_over';
  },
};
