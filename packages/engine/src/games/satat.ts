import { z } from 'zod';
import {
  SATAT_SIGNALS,
  type Card,
  type DeckSpec,
  type GameEvent,
  type PlayerId,
  type PlayerView,
  type SatatSignalId,
  type ScoreDelta,
  type StandardCard,
  type Suit,
  type VisibleOrHiddenCard,
  withFieldMeta,
  withSchemaMeta,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export type SatatTeam = 'A' | 'B';

export const satatConfigSchema = withSchemaMeta(
  z.object({
    targetScore: withFieldMeta(z.number().int().min(1).max(50).default(7), {
      labelKey: 'games.satat.settings.targetScore.label',
      descriptionKey: 'games.satat.settings.targetScore.description',
      step: 1,
      order: 1,
    }),
    normalWinPoints: withFieldMeta(z.number().int().min(1).max(5).default(1), {
      labelKey: 'games.satat.settings.normalWinPoints.label',
      step: 1,
      order: 2,
    }),
    kapot7Points: withFieldMeta(z.number().int().min(1).max(10).default(2), {
      labelKey: 'games.satat.settings.kapot7Points.label',
      step: 1,
      order: 3,
    }),
    kapot13Points: withFieldMeta(z.number().int().min(1).max(15).default(3), {
      labelKey: 'games.satat.settings.kapot13Points.label',
      step: 1,
      order: 4,
    }),
    maxReshufflesPerRound: withFieldMeta(z.number().int().min(0).max(5).default(2), {
      labelKey: 'games.satat.settings.maxReshufflesPerRound.label',
      descriptionKey: 'games.satat.settings.maxReshufflesPerRound.description',
      step: 1,
      order: 5,
    }),
    twoHeartsAlwaysWinsAndCountsAsHearts: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.twoHeartsAlwaysWinsAndCountsAsHearts.label',
      descriptionKey: 'games.satat.settings.twoHeartsAlwaysWinsAndCountsAsHearts.description',
      order: 6,
    }),
    twoHeartsLedAllowsAnyCard: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.twoHeartsLedAllowsAnyCard.label',
      descriptionKey: 'games.satat.settings.twoHeartsLedAllowsAnyCard.description',
      order: 7,
    }),
    keepSevenZeroOnFailedPush: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.keepSevenZeroOnFailedPush.label',
      descriptionKey: 'games.satat.settings.keepSevenZeroOnFailedPush.description',
      order: 8,
    }),
    kapotExchangeEnabled: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.kapotExchangeEnabled.label',
      order: 9,
    }),
    kapotNoTrumpGivesNothing: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.kapotNoTrumpGivesNothing.label',
      descriptionKey: 'games.satat.settings.kapotNoTrumpGivesNothing.description',
      order: 10,
    }),
    signalVisibility: withFieldMeta(
      z.enum(['everyone', 'partner_only']).default('everyone'),
      {
        labelKey: 'games.satat.settings.signalVisibility.label',
        optionLabelKeys: {
          everyone: 'games.satat.settings.signalVisibility.options.everyone',
          partner_only: 'games.satat.settings.signalVisibility.options.partner_only',
        },
        order: 11,
      },
    ),
    signalCooldownSec: withFieldMeta(z.number().int().min(1).max(30).default(5), {
      labelKey: 'games.satat.settings.signalCooldownSec.label',
      step: 1,
      order: 12,
    }),
    enableBotPartnerSignals: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.satat.settings.enableBotPartnerSignals.label',
      order: 13,
    }),
  }),
  {
    presets: [
      {
        id: 'standard_7',
        labelKey: 'games.satat.presets.standard7',
        values: { targetScore: 7 },
      },
      {
        id: 'quick_3',
        labelKey: 'games.satat.presets.quick3',
        values: { targetScore: 3 },
      },
      {
        id: 'medium_5',
        labelKey: 'games.satat.presets.medium5',
        values: { targetScore: 5 },
      },
      {
        id: 'long_10',
        labelKey: 'games.satat.presets.long10',
        values: { targetScore: 10 },
      },
    ],
  },
);

export type SatatConfig = z.infer<typeof satatConfigSchema>;

export interface SatatTrickCard {
  readonly player: PlayerId;
  readonly card: StandardCard;
}

export interface SatatTrickRecord {
  readonly trickNumber: number;
  readonly leader: PlayerId;
  readonly winner: PlayerId;
  readonly winningTeam: SatatTeam;
  readonly cards: readonly SatatTrickCard[];
}

export interface SatatSignalEntry {
  readonly seq: number;
  readonly player: PlayerId;
  readonly team: SatatTeam;
  readonly signal: SatatSignalId;
}

export interface SatatExchangePair {
  readonly loser: PlayerId;
  readonly winner: PlayerId;
  readonly requiredCount: number;
  readonly givenTrumps: readonly StandardCard[];
  readonly returnedCards: readonly StandardCard[];
  readonly status: 'loser_give' | 'winner_return' | 'done';
}

export type SatatPhase =
  | 'call_trump'
  | 'play'
  | 'kapot_decision'
  | 'kapot_exchange'
  | 'round_over'
  | 'match_over';

export interface SatatState {
  readonly config: SatatConfig;
  readonly players: readonly PlayerId[];
  readonly phase: SatatPhase;
  readonly round: number;
  readonly dealerIndex: number;
  readonly trumpMakerIndex: number;
  readonly trumpSuit: Suit | null;
  readonly reshufflesUsed: number;
  readonly remainingDeck: readonly StandardCard[];
  readonly hands: Readonly<Record<PlayerId, readonly StandardCard[]>>;
  readonly currentPlayerIndex: number;
  readonly currentTrick: readonly SatatTrickCard[];
  readonly trickHistory: readonly SatatTrickRecord[];
  readonly teamTricks: { readonly A: number; readonly B: number };
  readonly teamScores: { readonly A: number; readonly B: number };
  readonly roundWinnerTeam: SatatTeam | null;
  readonly roundResultKind: 'normal' | 'kapot_7' | 'kapot_13' | null;
  readonly pushingKapot13: boolean;
  readonly pendingKapotExchange: 'kapot_7' | 'kapot_13' | null;
  readonly exchangePairs: readonly SatatExchangePair[];
  readonly recentSignals: readonly SatatSignalEntry[];
  readonly signalSeq: number;
}

export type SatatAction =
  | { readonly type: 'request_reshuffle'; readonly player: PlayerId }
  | { readonly type: 'call_trump'; readonly player: PlayerId; readonly suit: Suit }
  | { readonly type: 'play_card'; readonly player: PlayerId; readonly cardId: string }
  | { readonly type: 'kapot_stop'; readonly player: PlayerId }
  | { readonly type: 'kapot_push'; readonly player: PlayerId }
  | {
      readonly type: 'exchange_give_trump';
      readonly player: PlayerId;
      readonly cardIds: readonly string[];
    }
  | {
      readonly type: 'exchange_return_card';
      readonly player: PlayerId;
      readonly cardIds: readonly string[];
    }
  | { readonly type: 'send_signal'; readonly player: PlayerId; readonly signal: SatatSignalId }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface SatatViewData {
  readonly players: readonly PlayerId[];
  readonly teams: Readonly<Record<PlayerId, SatatTeam>>;
  readonly hand: readonly VisibleOrHiddenCard[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly trumpSuit: Suit | null;
  readonly dealer: PlayerId;
  readonly trumpMaker: PlayerId;
  readonly reshufflesUsed: number;
  readonly maxReshufflesPerRound: number;
  readonly currentPlayer: PlayerId;
  readonly currentTrick: readonly SatatTrickCard[];
  readonly trickHistory: readonly SatatTrickRecord[];
  readonly teamTricks: { readonly A: number; readonly B: number };
  readonly teamScores: { readonly A: number; readonly B: number };
  readonly roundWinnerTeam: SatatTeam | null;
  readonly roundResultKind: 'normal' | 'kapot_7' | 'kapot_13' | null;
  readonly pushingKapot13: boolean;
  readonly exchangePairs: readonly SatatExchangePair[];
  readonly recentSignals: readonly SatatSignalEntry[];
}

const SUITS: readonly Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export function isTwoOfHearts(card: Card): boolean {
  return card.kind === 'standard' && card.suit === 'hearts' && card.rank === '2';
}

export function getSatatCardStrength(card: StandardCard): number {
  if (card.suit === 'hearts' && card.rank === '2') return 100;
  switch (card.rank) {
    case 'A':
      return 14;
    case 'K':
      return 13;
    case 'Q':
      return 12;
    case 'J':
      return 11;
    case '2':
      return 2;
    default:
      return Number(card.rank);
  }
}

export function getSatatTeam(players: readonly PlayerId[], player: PlayerId): SatatTeam {
  const idx = players.indexOf(player);
  return idx % 2 === 0 ? 'A' : 'B';
}

export function getSatatPartner(players: readonly PlayerId[], player: PlayerId): PlayerId {
  const idx = players.indexOf(player);
  return players[(idx + 2) % 4]!;
}

function hasFaceCard(hand: readonly StandardCard[]): boolean {
  return hand.some((c) => c.rank === 'J' || c.rank === 'Q' || c.rank === 'K');
}

function sortSatatHand(cards: readonly StandardCard[]): StandardCard[] {
  const suitOrder: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
  return [...cards].sort((a, b) => {
    if (a.suit !== b.suit) return suitOrder[a.suit] - suitOrder[b.suit];
    return getSatatCardStrength(b) - getSatatCardStrength(a);
  });
}

function dealFiveEachFromDeck(
  players: readonly PlayerId[],
  deck: readonly StandardCard[],
  dealerIndex: number,
): { hands: Record<PlayerId, StandardCard[]>; remainingDeck: StandardCard[] } {
  const hands: Record<PlayerId, StandardCard[]> = {};
  for (const p of players) hands[p] = [];
  let cursor = 0;
  for (let roundDeal = 0; roundDeal < 5; roundDeal += 1) {
    for (let offset = 1; offset <= 4; offset += 1) {
      const p = players[(dealerIndex + offset) % 4]!;
      hands[p]!.push(deck[cursor]!);
      cursor += 1;
    }
  }
  for (const p of players) {
    hands[p] = sortSatatHand(hands[p]!);
  }
  return { hands, remainingDeck: deck.slice(cursor) };
}

function dealRemainingEightEach(
  players: readonly PlayerId[],
  existingHands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  remainingDeck: readonly StandardCard[],
  dealerIndex: number,
): Record<PlayerId, StandardCard[]> {
  const hands: Record<PlayerId, StandardCard[]> = {};
  for (const p of players) hands[p] = [...(existingHands[p] ?? [])];
  let cursor = 0;
  for (let roundDeal = 0; roundDeal < 8; roundDeal += 1) {
    for (let offset = 1; offset <= 4; offset += 1) {
      const p = players[(dealerIndex + offset) % 4]!;
      hands[p]!.push(remainingDeck[cursor]!);
      cursor += 1;
    }
  }
  for (const p of players) {
    hands[p] = sortSatatHand(hands[p]!);
  }
  return hands;
}

function evaluateTrickWinner(
  trick: readonly SatatTrickCard[],
  trumpSuit: Suit,
  config: SatatConfig,
): SatatTrickCard {
  if (config.twoHeartsAlwaysWinsAndCountsAsHearts) {
    const twoHearts = trick.find((entry) => isTwoOfHearts(entry.card));
    if (twoHearts) return twoHearts;
  }

  const ledCard = trick[0]!.card;
  const ledSuit = ledCard.suit;
  const trumps = trick.filter((entry) => entry.card.suit === trumpSuit);
  const pool = trumps.length > 0 ? trumps : trick.filter((entry) => entry.card.suit === ledSuit);

  let best = pool[0]!;
  for (let i = 1; i < pool.length; i += 1) {
    const cand = pool[i]!;
    if (getSatatCardStrength(cand.card) > getSatatCardStrength(best.card)) {
      best = cand;
    }
  }
  return best;
}

function legalCardsForPlay(state: SatatState, player: PlayerId): StandardCard[] {
  const hand = state.hands[player] ?? [];
  if (state.currentTrick.length === 0) {
    return [...hand];
  }
  const lead = state.currentTrick[0]!.card;
  if (isTwoOfHearts(lead) && state.config.twoHeartsLedAllowsAnyCard) {
    return [...hand];
  }

  const ledSuit = lead.suit;
  const sameSuit = hand.filter((c) => c.suit === ledSuit);
  if (sameSuit.length === 0) {
    return [...hand];
  }

  if (state.config.twoHeartsAlwaysWinsAndCountsAsHearts) {
    const twoH = hand.find((c) => isTwoOfHearts(c));
    if (twoH && !sameSuit.some((c) => c.id === twoH.id)) {
      return [...sameSuit, twoH];
    }
  }
  return sameSuit;
}

function resolveRoundEnd(
  state: SatatState,
  winnerTeam: SatatTeam,
  kind: 'normal' | 'kapot_7' | 'kapot_13',
  events: GameEvent[],
): SatatState {
  const pts =
    kind === 'kapot_13'
      ? state.config.kapot13Points
      : kind === 'kapot_7'
        ? state.config.kapot7Points
        : state.config.normalWinPoints;

  const teamScores = {
    A: state.teamScores.A + (winnerTeam === 'A' ? pts : 0),
    B: state.teamScores.B + (winnerTeam === 'B' ? pts : 0),
  };

  if (kind === 'kapot_7' || kind === 'kapot_13') {
    events.push({
      type: 'kapot',
      payload: {
        round: state.round,
        team: winnerTeam,
        kind,
        points: pts,
      },
    });
  }

  const isMatchDone =
    teamScores.A >= state.config.targetScore || teamScores.B >= state.config.targetScore;
  const pendingExchange =
    !isMatchDone && state.config.kapotExchangeEnabled && (kind === 'kapot_7' || kind === 'kapot_13')
      ? kind
      : null;

  return {
    ...state,
    phase: isMatchDone ? 'match_over' : 'round_over',
    teamScores,
    roundWinnerTeam: winnerTeam,
    roundResultKind: kind,
    pendingKapotExchange: pendingExchange,
  };
}

function buildExchangePairs(
  players: readonly PlayerId[],
  winnerTeam: SatatTeam,
  kind: 'kapot_7' | 'kapot_13',
  hands: Readonly<Record<PlayerId, readonly StandardCard[]>>,
  trumpSuit: Suit,
  noTrumpGivesNothing: boolean,
): SatatExchangePair[] {
  const baseRequired = kind === 'kapot_13' ? 2 : 1;
  const losers = players.filter((p) => getSatatTeam(players, p) !== winnerTeam);
  const winners = players.filter((p) => getSatatTeam(players, p) === winnerTeam);

  return losers.map((loser, idx) => {
    const winner = winners[idx]!;
    const loserTrumps = (hands[loser] ?? []).filter((c) => c.suit === trumpSuit);
    const req = noTrumpGivesNothing
      ? Math.min(baseRequired, loserTrumps.length)
      : Math.min(baseRequired, (hands[loser] ?? []).length);
    return {
      loser,
      winner,
      requiredCount: req,
      givenTrumps: [],
      returnedCards: [],
      status: req === 0 ? 'done' : 'loser_give',
    };
  });
}

function startNewRoundFromDeck(
  players: readonly PlayerId[],
  config: SatatConfig,
  deck: readonly StandardCard[],
  round: number,
  dealerIndex: number,
  teamScores: { readonly A: number; readonly B: number },
  pendingKapotExchange: 'kapot_7' | 'kapot_13' | null,
  previousWinnerTeam: SatatTeam | null,
  previousTrumpSuit: Suit | null,
): SatatState {
  const trumpMakerIndex = (dealerIndex + 1) % 4;
  const { hands, remainingDeck } = dealFiveEachFromDeck(players, deck, dealerIndex);

  if (pendingKapotExchange && previousWinnerTeam && previousTrumpSuit) {
    // Deal full 13 cards first when carrying out Kapot exchange before next round
    const fullHands = dealRemainingEightEach(players, hands, remainingDeck, dealerIndex);
    const pairs = buildExchangePairs(
      players,
      previousWinnerTeam,
      pendingKapotExchange,
      fullHands,
      previousTrumpSuit,
      config.kapotNoTrumpGivesNothing,
    );
    const anyPending = pairs.some((p) => p.status !== 'done');
    if (anyPending) {
      return {
        config,
        players,
        phase: 'kapot_exchange',
        round,
        dealerIndex,
        trumpMakerIndex,
        trumpSuit: previousTrumpSuit,
        reshufflesUsed: 0,
        remainingDeck: [],
        hands: fullHands,
        currentPlayerIndex: players.indexOf(pairs.find((p) => p.status !== 'done')!.loser),
        currentTrick: [],
        trickHistory: [],
        teamTricks: { A: 0, B: 0 },
        teamScores,
        roundWinnerTeam: null,
        roundResultKind: null,
        pushingKapot13: false,
        pendingKapotExchange: null,
        exchangePairs: pairs,
        recentSignals: [],
        signalSeq: 0,
      };
    }
  }

  return {
    config,
    players,
    phase: 'call_trump',
    round,
    dealerIndex,
    trumpMakerIndex,
    trumpSuit: null,
    reshufflesUsed: 0,
    remainingDeck,
    hands,
    currentPlayerIndex: trumpMakerIndex,
    currentTrick: [],
    trickHistory: [],
    teamTricks: { A: 0, B: 0 },
    teamScores,
    roundWinnerTeam: null,
    roundResultKind: null,
    pushingKapot13: false,
    pendingKapotExchange: null,
    exchangePairs: [],
    recentSignals: [],
    signalSeq: 0,
  };
}

export function initSatatFromDeck(
  players: readonly PlayerId[],
  config: SatatConfig,
  deck: readonly StandardCard[],
): SatatState {
  return startNewRoundFromDeck(players, config, deck, 1, 0, { A: 0, B: 0 }, null, null, null);
}

export const satatModule: GameModule<SatatState, SatatAction, SatatConfig, SatatViewData> = {
  id: 'satat',
  defaultConfig: satatConfigSchema.parse({}),
  configSchema: satatConfigSchema,
  minPlayers: 4,
  maxPlayers: 4,

  deckPlan(): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players, rawConfig, rng): SatatState {
    if (players.length !== 4) {
      throw new Error(`Satat requires exactly 4 players, got ${players.length}`);
    }
    const config = satatConfigSchema.parse(rawConfig);
    const deck = rng.shuffle(buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[]);
    return initSatatFromDeck(players, config, deck);
  },

  legalActions(state, player): SatatAction[] {
    if (state.phase === 'match_over') return [];

    if (state.phase === 'round_over') {
      return player === state.players[0] ? [{ type: 'next_round', player }] : [];
    }

    if (state.phase === 'call_trump') {
      const maker = state.players[state.trumpMakerIndex];
      if (player !== maker) return [];
      const actions: SatatAction[] = SUITS.map((suit) => ({
        type: 'call_trump',
        player,
        suit,
      }));
      const makerHand = state.hands[player] ?? [];
      if (state.reshufflesUsed < state.config.maxReshufflesPerRound && !hasFaceCard(makerHand)) {
        actions.push({ type: 'request_reshuffle', player });
      }
      return actions;
    }

    if (state.phase === 'kapot_decision') {
      const current = state.players[state.currentPlayerIndex];
      if (player !== current) return [];
      return [
        { type: 'kapot_stop', player },
        { type: 'kapot_push', player },
      ];
    }

    if (state.phase === 'kapot_exchange') {
      const pending = state.exchangePairs.find((p) => p.status !== 'done');
      if (!pending) return [];
      if (pending.status === 'loser_give' && player === pending.loser) {
        const trumps = (state.hands[player] ?? []).filter((c) => c.suit === state.trumpSuit);
        const pool = trumps.length >= pending.requiredCount ? trumps : state.hands[player] ?? [];
        if (pending.requiredCount === 1) {
          return pool.map((c) => ({
            type: 'exchange_give_trump',
            player,
            cardIds: [c.id],
          }));
        }
        const actions: SatatAction[] = [];
        for (let i = 0; i < pool.length; i += 1) {
          for (let j = i + 1; j < pool.length; j += 1) {
            actions.push({
              type: 'exchange_give_trump',
              player,
              cardIds: [pool[i]!.id, pool[j]!.id],
            });
          }
        }
        return actions;
      }
      if (pending.status === 'winner_return' && player === pending.winner) {
        const hand = state.hands[player] ?? [];
        if (pending.requiredCount === 1) {
          return hand.map((c) => ({
            type: 'exchange_return_card',
            player,
            cardIds: [c.id],
          }));
        }
        const actions: SatatAction[] = [];
        for (let i = 0; i < hand.length; i += 1) {
          for (let j = i + 1; j < hand.length; j += 1) {
            actions.push({
              type: 'exchange_return_card',
              player,
              cardIds: [hand[i]!.id, hand[j]!.id],
            });
          }
        }
        return actions;
      }
      return [];
    }

    // Play phase
    const current = state.players[state.currentPlayerIndex];
    if (player !== current) return [];
    return legalCardsForPlay(state, player).map((c) => ({
      type: 'play_card',
      player,
      cardId: c.id,
    }));
  },

  apply(state, action, rng): { state: SatatState; events: GameEvent[] } {
    const events: GameEvent[] = [];

    if (action.type === 'send_signal') {
      if (state.phase !== 'play' || !SATAT_SIGNALS.includes(action.signal)) {
        return { state, events };
      }
      const team = getSatatTeam(state.players, action.player);
      const nextSeq = state.signalSeq + 1;
      const entry: SatatSignalEntry = {
        seq: nextSeq,
        player: action.player,
        team,
        signal: action.signal,
      };
      events.push({
        type: 'signal_sent',
        actor: action.player,
        payload: { team, signal: action.signal },
      });
      return {
        state: {
          ...state,
          signalSeq: nextSeq,
          recentSignals: [...state.recentSignals, entry].slice(-8),
        },
        events,
      };
    }

    if (action.type === 'request_reshuffle') {
      const maker = state.players[state.trumpMakerIndex];
      const makerHand = state.hands[maker!] ?? [];
      if (
        state.phase !== 'call_trump' ||
        action.player !== maker ||
        state.reshufflesUsed >= state.config.maxReshufflesPerRound ||
        hasFaceCard(makerHand)
      ) {
        throw new Error('Illegal reshuffle request');
      }
      const freshDeck = rng.shuffle(
        buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[],
      );
      const { hands, remainingDeck } = dealFiveEachFromDeck(
        state.players,
        freshDeck,
        state.dealerIndex,
      );
      return {
        state: {
          ...state,
          reshufflesUsed: state.reshufflesUsed + 1,
          hands,
          remainingDeck,
        },
        events,
      };
    }

    if (action.type === 'call_trump') {
      const maker = state.players[state.trumpMakerIndex];
      if (state.phase !== 'call_trump' || action.player !== maker) {
        throw new Error('Illegal trump call');
      }
      const fullHands = dealRemainingEightEach(
        state.players,
        state.hands,
        state.remainingDeck,
        state.dealerIndex,
      );
      events.push({
        type: 'trump_called',
        actor: action.player,
        payload: { suit: action.suit, round: state.round },
      });
      return {
        state: {
          ...state,
          phase: 'play',
          trumpSuit: action.suit,
          remainingDeck: [],
          hands: fullHands,
          currentPlayerIndex: state.trumpMakerIndex,
        },
        events,
      };
    }

    if (action.type === 'exchange_give_trump') {
      const pairIdx = state.exchangePairs.findIndex((p) => p.status !== 'done');
      const pair = pairIdx >= 0 ? state.exchangePairs[pairIdx] : undefined;
      if (
        state.phase !== 'kapot_exchange' ||
        !pair ||
        pair.status !== 'loser_give' ||
        action.player !== pair.loser ||
        action.cardIds.length !== pair.requiredCount
      ) {
        throw new Error('Illegal Kapot exchange trump give');
      }
      const loserHand = state.hands[pair.loser] ?? [];
      const given = action.cardIds.map((id) => {
        const c = loserHand.find((x) => x.id === id);
        if (!c) throw new Error('Card not in loser hand');
        return c;
      });
      const updatedPairs = state.exchangePairs.map((p, i) =>
        i === pairIdx ? { ...p, givenTrumps: given, status: 'winner_return' as const } : p,
      );
      const newLoserHand = sortSatatHand(
        loserHand.filter((c) => !action.cardIds.includes(c.id)),
      );
      const newWinnerHand = sortSatatHand([...(state.hands[pair.winner] ?? []), ...given]);
      return {
        state: {
          ...state,
          hands: { ...state.hands, [pair.loser]: newLoserHand, [pair.winner]: newWinnerHand },
          exchangePairs: updatedPairs,
          currentPlayerIndex: state.players.indexOf(pair.winner),
        },
        events,
      };
    }

    if (action.type === 'exchange_return_card') {
      const pairIdx = state.exchangePairs.findIndex((p) => p.status !== 'done');
      const pair = pairIdx >= 0 ? state.exchangePairs[pairIdx] : undefined;
      if (
        state.phase !== 'kapot_exchange' ||
        !pair ||
        pair.status !== 'winner_return' ||
        action.player !== pair.winner ||
        action.cardIds.length !== pair.requiredCount
      ) {
        throw new Error('Illegal Kapot exchange return');
      }
      const winnerHand = state.hands[pair.winner] ?? [];
      const returned = action.cardIds.map((id) => {
        const c = winnerHand.find((x) => x.id === id);
        if (!c) throw new Error('Card not in winner hand');
        return c;
      });
      const updatedPairs = state.exchangePairs.map((p, i) =>
        i === pairIdx ? { ...p, returnedCards: returned, status: 'done' as const } : p,
      );
      const newWinnerHand = sortSatatHand(
        winnerHand.filter((c) => !action.cardIds.includes(c.id)),
      );
      const newLoserHand = sortSatatHand([...(state.hands[pair.loser] ?? []), ...returned]);
      const hands = { ...state.hands, [pair.winner]: newWinnerHand, [pair.loser]: newLoserHand };

      const nextPending = updatedPairs.find((p) => p.status !== 'done');
      if (nextPending) {
        return {
          state: {
            ...state,
            hands,
            exchangePairs: updatedPairs,
            currentPlayerIndex: state.players.indexOf(nextPending.loser),
          },
          events,
        };
      }
      // Exchange finished: re-deal or move to call_trump? Spec says exchange happens before next round,
      // wait: if exchange was performed on dealt 13 cards, trump still needs to be called! Or if exchange was post-round?
      // Wait: to keep round fresh, after exchange we enter 'call_trump' with the 5-card subset? Wait: losers just gave trumps of the *previous* trump suit.
      // Let's transition straight into 'play' OR if trumpSuit is still set, wait - in Satat, dealer deals 5, trumpMaker calls trump, deals 8, THEN exchange happens? Or exchange happens before next round using previous trump suit and then next round proceeds?
      // Wait: if we dealt 13 cards and did exchange, entering 'play' with trumpMaker calling trump is cleaner if we move to 'call_trump' with 5 cards OR let trumpMaker call trump for the new round on their 13-card hand / keep trump! Actually calling trump from the exchanged hand works cleanly if we transition to 'call_trump' with full 13 cards (no reshuffle) and call_trump simply sets trumpSuit!
      // Wait: in `call_trump` handler above, if remainingDeck.length === 0, dealRemainingEightEach deals 0 cards! So `call_trump` works seamlessly even when all 13 cards are already dealt!
      return {
        state: {
          ...state,
          phase: 'call_trump',
          trumpSuit: null,
          hands,
          exchangePairs: updatedPairs,
          currentPlayerIndex: state.trumpMakerIndex,
        },
        events,
      };
    }

    if (action.type === 'kapot_stop') {
      if (
        state.phase !== 'kapot_decision' ||
        action.player !== state.players[state.currentPlayerIndex]
      ) {
        throw new Error('Illegal kapot_stop');
      }
      const winTeam = state.teamTricks.A === 7 ? 'A' : 'B';
      return {
        state: resolveRoundEnd(state, winTeam, 'kapot_7', events),
        events,
      };
    }

    if (action.type === 'kapot_push') {
      if (
        state.phase !== 'kapot_decision' ||
        action.player !== state.players[state.currentPlayerIndex]
      ) {
        throw new Error('Illegal kapot_push');
      }
      return {
        state: {
          ...state,
          phase: 'play',
          pushingKapot13: true,
        },
        events,
      };
    }

    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') {
        throw new Error('Round is not over');
      }
      const nextDealer = (state.dealerIndex + 1) % 4;
      const freshDeck = rng.shuffle(
        buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[],
      );
      return {
        state: startNewRoundFromDeck(
          state.players,
          state.config,
          freshDeck,
          state.round + 1,
          nextDealer,
          state.teamScores,
          state.pendingKapotExchange,
          state.roundWinnerTeam,
          state.trumpSuit,
        ),
        events,
      };
    }

    // Play card
    if (state.phase !== 'play' || action.player !== state.players[state.currentPlayerIndex]) {
      throw new Error('Not your turn to play');
    }
    const legal = legalCardsForPlay(state, action.player);
    const chosen = legal.find((c) => c.id === action.cardId);
    if (!chosen) {
      throw new Error(`Illegal Satat card play: ${action.cardId}`);
    }

    const updatedHand = (state.hands[action.player] ?? []).filter((c) => c.id !== chosen.id);
    const hands = { ...state.hands, [action.player]: updatedHand };
    const trick = [...state.currentTrick, { player: action.player, card: chosen }];

    if (trick.length < 4) {
      return {
        state: {
          ...state,
          hands,
          currentTrick: trick,
          currentPlayerIndex: (state.currentPlayerIndex + 1) % 4,
        },
        events,
      };
    }

    // Trick completed
    const winnerEntry = evaluateTrickWinner(trick, state.trumpSuit!, state.config);
    const winningTeam = getSatatTeam(state.players, winnerEntry.player);
    const trickNumber = state.trickHistory.length + 1;
    const record: SatatTrickRecord = {
      trickNumber,
      leader: trick[0]!.player,
      winner: winnerEntry.player,
      winningTeam,
      cards: trick,
    };
    const teamTricks = {
      A: state.teamTricks.A + (winningTeam === 'A' ? 1 : 0),
      B: state.teamTricks.B + (winningTeam === 'B' ? 1 : 0),
    };
    events.push({
      type: 'trick_won',
      actor: winnerEntry.player,
      payload: {
        trickNumber,
        winner: winnerEntry.player,
        team: winningTeam,
        round: state.round,
      },
    });

    const winnerIdx = state.players.indexOf(winnerEntry.player);
    const baseNext: SatatState = {
      ...state,
      hands,
      currentTrick: [],
      trickHistory: [...state.trickHistory, record],
      teamTricks,
      currentPlayerIndex: winnerIdx,
    };

    // Check Kapot push failure
    if (state.pushingKapot13) {
      const pushingTeam: SatatTeam = teamTricks.A >= 7 ? 'A' : 'B';
      const otherTeam: SatatTeam = pushingTeam === 'A' ? 'B' : 'A';
      if (teamTricks[otherTeam] > 0) {
        const resultKind = state.config.keepSevenZeroOnFailedPush ? 'kapot_7' : 'normal';
        return {
          state: resolveRoundEnd(baseNext, pushingTeam, resultKind, events),
          events,
        };
      }
      if (teamTricks[pushingTeam] === 13) {
        return {
          state: resolveRoundEnd(baseNext, pushingTeam, 'kapot_13', events),
          events,
        };
      }
      return { state: baseNext, events };
    }

    // Check 7-0 Kapot opportunity after trick 7
    if (trickNumber === 7 && (teamTricks.A === 7 || teamTricks.B === 7)) {
      return {
        state: {
          ...baseNext,
          phase: 'kapot_decision',
        },
        events,
      };
    }

    // Normal first-to-7 win
    if (teamTricks.A >= 7 || teamTricks.B >= 7) {
      const winTeam: SatatTeam = teamTricks.A >= 7 ? 'A' : 'B';
      return {
        state: resolveRoundEnd(baseNext, winTeam, 'normal', events),
        events,
      };
    }

    return { state: baseNext, events };
  },

  viewFor(state, viewer): PlayerView<SatatViewData> {
    const teams: Record<PlayerId, SatatTeam> = {};
    const handCounts: Record<PlayerId, number> = {};
    for (const p of state.players) {
      teams[p] = getSatatTeam(state.players, p);
      handCounts[p] = (state.hands[p] ?? []).length;
    }

    const viewerTeam = state.players.includes(viewer)
      ? getSatatTeam(state.players, viewer)
      : null;

    const visibleSignals =
      state.config.signalVisibility === 'partner_only'
        ? state.recentSignals.filter((s) => viewerTeam !== null && s.team === viewerTeam)
        : state.recentSignals;

    const hand: readonly VisibleOrHiddenCard[] =
      state.players.includes(viewer)
        ? (state.hands[viewer] ?? []).map((c) => c)
        : (state.hands[state.players[0]!] ?? []).map((c) => ({ id: c.id, hidden: true }));

    return {
      viewer,
      phase: state.phase,
      round: state.round,
      data: {
        players: state.players,
        teams,
        hand,
        handCounts,
        trumpSuit: state.trumpSuit,
        dealer: state.players[state.dealerIndex]!,
        trumpMaker: state.players[state.trumpMakerIndex]!,
        reshufflesUsed: state.reshufflesUsed,
        maxReshufflesPerRound: state.config.maxReshufflesPerRound,
        currentPlayer: state.players[state.currentPlayerIndex]!,
        currentTrick: state.currentTrick,
        trickHistory: state.trickHistory,
        teamTricks: state.teamTricks,
        teamScores: state.teamScores,
        roundWinnerTeam: state.roundWinnerTeam,
        roundResultKind: state.roundResultKind,
        pushingKapot13: state.pushingKapot13,
        exchangePairs: state.exchangePairs,
        recentSignals: visibleSignals,
      },
    };
  },

  isRoundOver(state): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state): ScoreDelta {
    const delta: ScoreDelta = {};
    for (const p of state.players) {
      delta[p] = state.teamScores[getSatatTeam(state.players, p)];
    }
    return delta;
  },

  isMatchOver(state): boolean {
    return state.phase === 'match_over';
  },
};
