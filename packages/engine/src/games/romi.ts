import { z } from 'zod';
import {
  type Card,
  type DeckSpec,
  type GameEvent,
  type PlayerId,
  type PlayerView,
  type Rng,
  type ScoreDelta,
  type VisibleOrHiddenCard,
  withFieldMeta,
  withSchemaMeta,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';
import {
  canLayOffCard,
  computeCardPoints,
  computeMeldPoints,
  findPossibleMelds,
  isPureRun,
  isValidRun,
  isValidSet,
  type AceRunMode,
  type Meld,
  type MeldKind,
  type MeldOptions,
} from '../shared/matching-melding.js';

export const romiConfigSchema = withSchemaMeta(
  z.object({
    deckCountMode: withFieldMeta(z.enum(['auto', '1', '2']).default('auto'), {
      labelKey: 'games.romi.settings.deckCountMode.label',
      optionLabelKeys: {
        auto: 'games.romi.settings.deckCountMode.options.auto',
        '1': 'games.romi.settings.deckCountMode.options.1',
        '2': 'games.romi.settings.deckCountMode.options.2',
      },
      order: 1,
    }),
    jokersPerDeck: withFieldMeta(z.number().int().min(0).max(4).default(2), {
      labelKey: 'games.romi.settings.jokersPerDeck.label',
      step: 1,
      order: 2,
    }),
    dealCount2P: withFieldMeta(z.number().int().min(5).max(13).default(7), {
      labelKey: 'games.romi.settings.dealCount2P.label',
      step: 1,
      order: 3,
    }),
    dealCount3Plus: withFieldMeta(z.number().int().min(5).max(13).default(6), {
      labelKey: 'games.romi.settings.dealCount3Plus.label',
      step: 1,
      order: 4,
    }),
    aceRunMode: withFieldMeta(z.enum(['both', 'low', 'high']).default('both'), {
      labelKey: 'games.romi.settings.aceRunMode.label',
      optionLabelKeys: {
        both: 'games.romi.settings.aceRunMode.options.both',
        low: 'games.romi.settings.aceRunMode.options.low',
        high: 'games.romi.settings.aceRunMode.options.high',
      },
      order: 5,
    }),
    allowWrapAround: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.romi.settings.allowWrapAround.label',
      order: 6,
    }),
    openingMeldMinPoints: withFieldMeta(z.number().int().min(0).max(60).default(0), {
      labelKey: 'games.romi.settings.openingMeldMinPoints.label',
      descriptionKey: 'games.romi.settings.openingMeldMinPoints.description',
      step: 5,
      order: 7,
    }),
    requirePureSequence: withFieldMeta(z.boolean().default(false), {
      labelKey: 'games.romi.settings.requirePureSequence.label',
      order: 8,
    }),
    jokerRule: withFieldMeta(
      z.enum(['wild_any', 'one_per_meld', 'none']).default('wild_any'),
      {
        labelKey: 'games.romi.settings.jokerRule.label',
        optionLabelKeys: {
          wild_any: 'games.romi.settings.jokerRule.options.wild_any',
          one_per_meld: 'games.romi.settings.jokerRule.options.one_per_meld',
          none: 'games.romi.settings.jokerRule.options.none',
        },
        order: 9,
      },
    ),
    allowLayOff: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.romi.settings.allowLayOff.label',
      order: 10,
    }),
    acePoints: withFieldMeta(z.enum(['1', '11']).default('11'), {
      labelKey: 'games.romi.settings.acePoints.label',
      optionLabelKeys: {
        '1': 'games.romi.settings.acePoints.options.1',
        '11': 'games.romi.settings.acePoints.options.11',
      },
      order: 11,
    }),
    targetScore: withFieldMeta(z.number().int().min(20).max(500).default(100), {
      labelKey: 'games.romi.settings.targetScore.label',
      step: 10,
      order: 12,
    }),
  }),
  {
    presets: [
      {
        id: 'proposed_default',
        labelKey: 'games.romi.presets.proposedDefault',
        values: { openingMeldMinPoints: 0, requirePureSequence: false },
      },
      {
        id: 'classic_30',
        labelKey: 'games.romi.presets.classic30',
        values: { openingMeldMinPoints: 30, requirePureSequence: true },
      },
    ],
  },
);

export type RomiConfig = z.infer<typeof romiConfigSchema>;

export type RomiPhase = 'draw' | 'play' | 'round_over' | 'match_over';

export interface RomiState {
  readonly config: RomiConfig;
  readonly players: readonly PlayerId[];
  readonly phase: RomiPhase;
  readonly round: number;
  readonly currentPlayerIndex: number;
  readonly hands: Readonly<Record<PlayerId, readonly Card[]>>;
  readonly stock: readonly Card[];
  readonly discardPile: readonly Card[];
  readonly melds: readonly Meld[];
  readonly hasOpened: Readonly<Record<PlayerId, boolean>>;
  readonly hasPureRun: Readonly<Record<PlayerId, boolean>>;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly roundWinner: PlayerId | null;
  readonly meldSeq: number;
  readonly stockRecycles: number;
}

export type RomiAction =
  | { readonly type: 'draw_stock'; readonly player: PlayerId }
  | { readonly type: 'draw_discard'; readonly player: PlayerId }
  | {
      readonly type: 'meld';
      readonly player: PlayerId;
      readonly kind: MeldKind;
      readonly cardIds: readonly string[];
    }
  | {
      readonly type: 'lay_off';
      readonly player: PlayerId;
      readonly cardId: string;
      readonly meldId: string;
    }
  | { readonly type: 'discard'; readonly player: PlayerId; readonly cardId: string }
  | { readonly type: 'next_round'; readonly player: PlayerId };

export interface RomiViewData {
  readonly players: readonly PlayerId[];
  readonly currentPlayer: PlayerId;
  readonly hand: readonly VisibleOrHiddenCard[];
  readonly handCounts: Readonly<Record<PlayerId, number>>;
  readonly stockCount: number;
  readonly discardCount: number;
  readonly topDiscard: Card | null;
  readonly melds: readonly Meld[];
  readonly hasOpened: Readonly<Record<PlayerId, boolean>>;
  readonly scores: Readonly<Record<PlayerId, number>>;
  readonly roundWinner: PlayerId | null;
}

function resolveDeckSpec(players: number, config: RomiConfig): DeckSpec {
  const decks =
    config.deckCountMode === 'auto' ? (players >= 5 ? 2 : 1) : Number(config.deckCountMode);
  return {
    decks,
    jokersPerDeck: config.jokersPerDeck,
  };
}

function getMeldOptions(config: RomiConfig, playerCount: number): MeldOptions {
  return {
    allowJokers: config.jokerRule !== 'none',
    maxJokers: config.jokerRule === 'one_per_meld' ? 1 : config.jokerRule === 'none' ? 0 : 2,
    aceMode: config.aceRunMode as AceRunMode,
    allowWrapAround: config.allowWrapAround,
    allowDuplicateSuits: playerCount >= 5 || config.deckCountMode === '2',
  };
}

function getAcePointVal(config: RomiConfig): 1 | 11 {
  return config.acePoints === '1' ? 1 : 11;
}

function startRound(
  players: readonly PlayerId[],
  config: RomiConfig,
  rng: Rng,
  round: number,
  scores: Readonly<Record<PlayerId, number>>,
): RomiState {
  const spec = resolveDeckSpec(players.length, config);
  const deck = rng.shuffle(buildDeck(spec));
  const dealCount = players.length === 2 ? config.dealCount2P : config.dealCount3Plus;

  const hands: Record<PlayerId, Card[]> = {};
  const hasOpened: Record<PlayerId, boolean> = {};
  const hasPureRun: Record<PlayerId, boolean> = {};
  for (const p of players) {
    hands[p] = [];
    hasOpened[p] = config.openingMeldMinPoints === 0;
    hasPureRun[p] = !config.requirePureSequence;
  }

  let cursor = 0;
  for (let i = 0; i < dealCount; i += 1) {
    for (const p of players) {
      hands[p]!.push(deck[cursor]!);
      cursor += 1;
    }
  }

  const firstDiscard = deck[cursor]!;
  cursor += 1;

  return {
    config,
    players,
    phase: 'draw',
    round,
    currentPlayerIndex: (round - 1) % players.length,
    hands,
    stock: deck.slice(cursor),
    discardPile: [firstDiscard],
    melds: [],
    hasOpened,
    hasPureRun,
    scores,
    roundWinner: null,
    meldSeq: 0,
    stockRecycles: 0,
  };
}

function finishRoundWithWinner(
  state: RomiState,
  winner: PlayerId,
  hands: Readonly<Record<PlayerId, readonly Card[]>>,
  events: GameEvent[],
): RomiState {
  const acePts = getAcePointVal(state.config);
  let pointsWon = 0;
  for (const p of state.players) {
    if (p === winner) continue;
    for (const c of hands[p] ?? []) {
      pointsWon += computeCardPoints(c, acePts);
    }
  }
  const scores = {
    ...state.scores,
    [winner]: (state.scores[winner] ?? 0) + pointsWon,
  };
  events.push({
    type: 'romi_round_won',
    actor: winner,
    payload: { round: state.round, winner, pointsWon },
  });
  const isMatchDone = Object.values(scores).some((s) => s >= state.config.targetScore);
  return {
    ...state,
    phase: isMatchDone ? 'match_over' : 'round_over',
    hands,
    scores,
    roundWinner: winner,
  };
}

export const romiModule: GameModule<RomiState, RomiAction, RomiConfig, RomiViewData> = {
  id: 'romi',
  defaultConfig: romiConfigSchema.parse({}),
  configSchema: romiConfigSchema,
  minPlayers: 2,
  maxPlayers: 6,

  deckPlan(players, config): DeckSpec {
    return resolveDeckSpec(players, romiConfigSchema.parse(config));
  },

  init(players, rawConfig, rng): RomiState {
    if (players.length < 2 || players.length > 6) {
      throw new Error(`Romi supports 2 to 6 players, got ${players.length}`);
    }
    const config = romiConfigSchema.parse(rawConfig);
    const scores: Record<PlayerId, number> = {};
    for (const p of players) scores[p] = 0;
    return startRound(players, config, rng, 1, scores);
  },

  legalActions(state, player): RomiAction[] {
    if (state.phase === 'match_over') return [];
    if (state.phase === 'round_over') {
      return player === state.players[0] ? [{ type: 'next_round', player }] : [];
    }
    const current = state.players[state.currentPlayerIndex];
    if (player !== current) return [];

    if (state.phase === 'draw') {
      const actions: RomiAction[] = [];
      if (state.stock.length > 0 || (state.discardPile.length > 1 && state.stockRecycles < 2)) {
        actions.push({ type: 'draw_stock', player });
      }
      if (state.discardPile.length > 0) {
        actions.push({ type: 'draw_discard', player });
      }
      return actions;
    }

    // Play phase: meld, lay_off, discard
    const actions: RomiAction[] = [];
    const hand = state.hands[player] ?? [];
    const meldOpts = getMeldOptions(state.config, state.players.length);
    const acePts = getAcePointVal(state.config);
    const opened = state.hasOpened[player] ?? false;
    const pureSatisfied = state.hasPureRun[player] ?? false;

    const candidates = findPossibleMelds(hand, meldOpts);
    for (const cand of candidates) {
      if (!opened && computeMeldPoints(cand.cards, acePts) < state.config.openingMeldMinPoints) {
        continue;
      }
      if (!pureSatisfied && !(cand.kind === 'run' && isPureRun(cand.cards, meldOpts))) {
        continue;
      }
      actions.push({
        type: 'meld',
        player,
        kind: cand.kind,
        cardIds: cand.cards.map((c) => c.id),
      });
    }

    if (state.config.allowLayOff && opened && pureSatisfied) {
      for (const card of hand) {
        for (const meld of state.melds) {
          if (canLayOffCard(card, meld, meldOpts)) {
            actions.push({
              type: 'lay_off',
              player,
              cardId: card.id,
              meldId: meld.id,
            });
          }
        }
      }
    }

    for (const card of hand) {
      actions.push({ type: 'discard', player, cardId: card.id });
    }
    return actions;
  },

  apply(state, action, rng): { state: RomiState; events: GameEvent[] } {
    const events: GameEvent[] = [];

    if (action.type === 'next_round') {
      if (state.phase !== 'round_over') throw new Error('Round is not over');
      return {
        state: startRound(state.players, state.config, rng, state.round + 1, state.scores),
        events,
      };
    }

    const current = state.players[state.currentPlayerIndex];
    if (action.player !== current) {
      throw new Error('Not your turn in Romi');
    }

    if (action.type === 'draw_stock') {
      if (state.phase !== 'draw') throw new Error('Not in draw phase');
      let stock = [...state.stock];
      let discardPile = [...state.discardPile];
      let stockRecycles = state.stockRecycles;
      if (stock.length === 0) {
        if (discardPile.length <= 1 || stockRecycles >= 2) {
          throw new Error('No cards left to draw');
        }
        const top = discardPile.pop()!;
        stock = rng.shuffle(discardPile);
        discardPile = [top];
        stockRecycles += 1;
      }
      const drawn = stock.pop()!;
      const hand = [...(state.hands[action.player] ?? []), drawn];
      return {
        state: {
          ...state,
          phase: 'play',
          stock,
          discardPile,
          stockRecycles,
          hands: { ...state.hands, [action.player]: hand },
        },
        events,
      };
    }

    if (action.type === 'draw_discard') {
      if (state.phase !== 'draw' || state.discardPile.length === 0) {
        throw new Error('Cannot draw from discard');
      }
      const discardPile = [...state.discardPile];
      const drawn = discardPile.pop()!;
      const hand = [...(state.hands[action.player] ?? []), drawn];
      return {
        state: {
          ...state,
          phase: 'play',
          discardPile,
          hands: { ...state.hands, [action.player]: hand },
        },
        events,
      };
    }

    if (action.type === 'meld') {
      if (state.phase !== 'play') throw new Error('Not in play phase');
      const hand = state.hands[action.player] ?? [];
      const meldCards = action.cardIds.map((id) => {
        const found = hand.find((c) => c.id === id);
        if (!found) throw new Error(`Card ${id} not in hand`);
        return found;
      });
      const meldOpts = getMeldOptions(state.config, state.players.length);
      const valid =
        action.kind === 'set'
          ? isValidSet(meldCards, meldOpts)
          : isValidRun(meldCards, meldOpts);
      if (!valid) throw new Error('Invalid meld');

      const acePts = getAcePointVal(state.config);
      const opened = state.hasOpened[action.player] ?? false;
      if (!opened && computeMeldPoints(meldCards, acePts) < state.config.openingMeldMinPoints) {
        throw new Error('Does not meet opening meld minimum points');
      }
      const pureSatisfied = state.hasPureRun[action.player] ?? false;
      const isPure = action.kind === 'run' && isPureRun(meldCards, meldOpts);
      if (!pureSatisfied && !isPure) {
        throw new Error('Pure sequence required before other melds');
      }

      const idSet = new Set(action.cardIds);
      const nextHand = hand.filter((c) => !idSet.has(c.id));
      const hands = { ...state.hands, [action.player]: nextHand };
      const nextSeq = state.meldSeq + 1;
      const newMeld: Meld = {
        id: `meld-${nextSeq}`,
        owner: action.player,
        kind: action.kind,
        cards: meldCards,
      };

      const updated: RomiState = {
        ...state,
        hands,
        melds: [...state.melds, newMeld],
        hasOpened: { ...state.hasOpened, [action.player]: true },
        hasPureRun: { ...state.hasPureRun, [action.player]: pureSatisfied || isPure },
        meldSeq: nextSeq,
      };

      if (nextHand.length === 0) {
        return {
          state: finishRoundWithWinner(updated, action.player, hands, events),
          events,
        };
      }
      return { state: updated, events };
    }

    if (action.type === 'lay_off') {
      if (state.phase !== 'play' || !state.config.allowLayOff) {
        throw new Error('Lay off not allowed');
      }
      if (!(state.hasOpened[action.player] ?? false) || !(state.hasPureRun[action.player] ?? false)) {
        throw new Error('Must open before laying off');
      }
      const hand = state.hands[action.player] ?? [];
      const card = hand.find((c) => c.id === action.cardId);
      const meldIdx = state.melds.findIndex((m) => m.id === action.meldId);
      if (!card || meldIdx < 0) throw new Error('Invalid layoff target');

      const meldOpts = getMeldOptions(state.config, state.players.length);
      const meld = state.melds[meldIdx]!;
      if (!canLayOffCard(card, meld, meldOpts)) {
        throw new Error('Card does not fit meld');
      }
      const nextHand = hand.filter((c) => c.id !== card.id);
      const hands = { ...state.hands, [action.player]: nextHand };
      const melds = state.melds.map((m, i) =>
        i === meldIdx ? { ...m, cards: [...m.cards, card] } : m,
      );
      const updated = { ...state, hands, melds };
      if (nextHand.length === 0) {
        return {
          state: finishRoundWithWinner(updated, action.player, hands, events),
          events,
        };
      }
      return { state: updated, events };
    }

    // Discard
    if (state.phase !== 'play') throw new Error('Not in play phase');
    const hand = state.hands[action.player] ?? [];
    const discarded = hand.find((c) => c.id === action.cardId);
    if (!discarded) throw new Error('Discard card not in hand');
    const nextHand = hand.filter((c) => c.id !== discarded.id);
    const hands = { ...state.hands, [action.player]: nextHand };
    const discardPile = [...state.discardPile, discarded];

    if (nextHand.length === 0) {
      return {
        state: finishRoundWithWinner(
          { ...state, discardPile },
          action.player,
          hands,
          events,
        ),
        events,
      };
    }

    // Check deck exhaustion
    if (state.stock.length === 0 && (discardPile.length <= 1 || state.stockRecycles >= 2)) {
      return {
        state: {
          ...state,
          phase: 'round_over',
          hands,
          discardPile,
          roundWinner: null,
        },
        events,
      };
    }

    return {
      state: {
        ...state,
        phase: 'draw',
        hands,
        discardPile,
        currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
      },
      events,
    };
  },

  viewFor(state, viewer): PlayerView<RomiViewData> {
    const handCounts: Record<PlayerId, number> = {};
    for (const p of state.players) {
      handCounts[p] = (state.hands[p] ?? []).length;
    }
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
        currentPlayer: state.players[state.currentPlayerIndex]!,
        hand,
        handCounts,
        stockCount: state.stock.length,
        discardCount: state.discardPile.length,
        topDiscard:
          state.discardPile.length > 0
            ? state.discardPile[state.discardPile.length - 1]!
            : null,
        melds: state.melds,
        hasOpened: state.hasOpened,
        scores: state.scores,
        roundWinner: state.roundWinner,
      },
    };
  },

  isRoundOver(state): boolean {
    return state.phase === 'round_over' || state.phase === 'match_over';
  },

  scoreRound(state): ScoreDelta {
    return state.scores;
  },

  isMatchOver(state): boolean {
    return state.phase === 'match_over';
  },
};
