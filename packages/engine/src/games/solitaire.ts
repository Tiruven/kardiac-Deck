import { z } from 'zod';
import {
  RANKS,
  SUITS,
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
  type StandardCard,
  type Suit,
} from '@card-game/shared';
import type { GameModule } from '../contract.js';
import { buildDeck } from '../deck.js';

export const SOLITAIRE_DRAW_OPTIONS = ['1', '3'] as const;
export const SOLITAIRE_SCORING_OPTIONS = ['standard', 'vegas'] as const;

export const solitaireConfigSchema = withSchemaMeta(
  z.object({
    drawCount: withFieldMeta(z.enum(SOLITAIRE_DRAW_OPTIONS).default('1'), {
      labelKey: 'games.solitaire.settings.drawCount.label',
      descriptionKey: 'games.solitaire.settings.drawCount.description',
      optionLabelKeys: {
        '1': 'games.solitaire.settings.drawCount.options.1',
        '3': 'games.solitaire.settings.drawCount.options.3',
      },
      order: 1,
    }),
    maxRedeals: withFieldMeta(z.number().int().min(-1).max(10).default(-1), {
      labelKey: 'games.solitaire.settings.maxRedeals.label',
      descriptionKey: 'games.solitaire.settings.maxRedeals.description',
      step: 1,
      order: 2,
    }),
    scoringMode: withFieldMeta(z.enum(SOLITAIRE_SCORING_OPTIONS).default('standard'), {
      labelKey: 'games.solitaire.settings.scoringMode.label',
      descriptionKey: 'games.solitaire.settings.scoringMode.description',
      optionLabelKeys: {
        standard: 'games.solitaire.settings.scoringMode.options.standard',
        vegas: 'games.solitaire.settings.scoringMode.options.vegas',
      },
      order: 3,
    }),
    allowUndo: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.solitaire.settings.allowUndo.label',
      descriptionKey: 'games.solitaire.settings.allowUndo.description',
      order: 4,
    }),
    allowAutoComplete: withFieldMeta(z.boolean().default(true), {
      labelKey: 'games.solitaire.settings.allowAutoComplete.label',
      descriptionKey: 'games.solitaire.settings.allowAutoComplete.description',
      order: 5,
    }),
  }),
  {
    presets: [
      {
        id: 'klondike_draw1',
        labelKey: 'games.solitaire.presets.klondike_draw1',
        values: {
          drawCount: '1',
          maxRedeals: -1,
          scoringMode: 'standard',
          allowUndo: true,
          allowAutoComplete: true,
        },
      },
      {
        id: 'klondike_draw3',
        labelKey: 'games.solitaire.presets.klondike_draw3',
        values: {
          drawCount: '3',
          maxRedeals: -1,
          scoringMode: 'standard',
          allowUndo: true,
          allowAutoComplete: true,
        },
      },
      {
        id: 'vegas_draw3',
        labelKey: 'games.solitaire.presets.vegas_draw3',
        values: {
          drawCount: '3',
          maxRedeals: 2,
          scoringMode: 'vegas',
          allowUndo: false,
          allowAutoComplete: true,
        },
      },
    ],
  },
);

export type SolitaireConfig = z.infer<typeof solitaireConfigSchema>;
export const DEFAULT_SOLITAIRE_CONFIG: SolitaireConfig = solitaireConfigSchema.parse({});

export type SolitairePhase = 'playing' | 'won' | 'lost';

export interface SolitaireColumn {
  readonly faceDown: readonly StandardCard[];
  readonly faceUp: readonly StandardCard[];
}

export interface SolitaireUndoSnapshot {
  readonly stock: readonly StandardCard[];
  readonly waste: readonly StandardCard[];
  readonly foundations: Readonly<Record<Suit, readonly StandardCard[]>>;
  readonly tableau: readonly SolitaireColumn[];
  readonly redealsUsed: number;
  readonly score: number;
  readonly moves: number;
}

export interface SolitaireState {
  readonly config: SolitaireConfig;
  readonly players: readonly PlayerId[];
  readonly matchSeed: string;
  readonly round: number;
  readonly roundSeed: string;
  readonly phase: SolitairePhase;
  readonly stock: readonly StandardCard[];
  readonly waste: readonly StandardCard[];
  readonly foundations: Readonly<Record<Suit, readonly StandardCard[]>>;
  readonly tableau: readonly SolitaireColumn[];
  readonly redealsUsed: number;
  readonly score: number;
  readonly moves: number;
  readonly undoStack: readonly SolitaireUndoSnapshot[];
  readonly eventSeq: number;
}

export type SolitaireAction =
  | { readonly type: 'draw'; readonly player: PlayerId }
  | { readonly type: 'redeal'; readonly player: PlayerId }
  | { readonly type: 'waste_to_foundation'; readonly player: PlayerId; readonly suit: Suit }
  | { readonly type: 'waste_to_tableau'; readonly player: PlayerId; readonly toCol: number }
  | {
      readonly type: 'tableau_to_foundation';
      readonly player: PlayerId;
      readonly fromCol: number;
      readonly suit: Suit;
    }
  | {
      readonly type: 'tableau_to_tableau';
      readonly player: PlayerId;
      readonly fromCol: number;
      readonly cardIndex: number;
      readonly toCol: number;
    }
  | {
      readonly type: 'foundation_to_tableau';
      readonly player: PlayerId;
      readonly suit: Suit;
      readonly toCol: number;
    }
  | { readonly type: 'auto_complete'; readonly player: PlayerId }
  | { readonly type: 'undo'; readonly player: PlayerId }
  | { readonly type: 'resign'; readonly player: PlayerId };

export interface SolitaireTableauView {
  readonly faceDown: readonly HiddenCard[];
  readonly faceDownCount: number;
  readonly faceUp: readonly StandardCard[];
}

export interface SolitaireViewData {
  readonly config: SolitaireConfig;
  readonly players: readonly PlayerId[];
  readonly roundSeed: string;
  readonly stockCount: number;
  readonly waste: readonly StandardCard[];
  readonly visibleWasteCount: number;
  readonly foundations: Readonly<Record<Suit, readonly StandardCard[]>>;
  readonly tableau: readonly SolitaireTableauView[];
  readonly redealsUsed: number;
  readonly score: number;
  readonly moves: number;
  readonly canUndo: boolean;
  readonly canAutoComplete: boolean;
}

export type SolitaireView = PlayerView<SolitaireViewData>;

const RANK_INDEX: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
};

export function getSolitaireRankValue(rank: Rank): number {
  return RANK_INDEX[rank];
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

export function canPlaceOnFoundation(
  card: StandardCard,
  foundationPile: readonly StandardCard[],
  targetSuit: Suit,
): boolean {
  if (card.suit !== targetSuit) {
    return false;
  }
  const top = foundationPile[foundationPile.length - 1];
  if (!top) {
    return card.rank === 'A';
  }
  return getSolitaireRankValue(card.rank) === getSolitaireRankValue(top.rank) + 1;
}

export function canPlaceOnTableau(
  movingCard: StandardCard,
  targetColumn: { readonly faceUp: readonly StandardCard[] },
): boolean {
  const top = targetColumn.faceUp[targetColumn.faceUp.length - 1];
  if (!top) {
    return movingCard.rank === 'K';
  }
  return (
    isRedSuit(movingCard.suit) !== isRedSuit(top.suit) &&
    getSolitaireRankValue(movingCard.rank) === getSolitaireRankValue(top.rank) - 1
  );
}

export function canAutoCompleteSolitaire(state: SolitaireState): boolean {
  if (!state.config.allowAutoComplete || state.phase !== 'playing') {
    return false;
  }
  if (state.stock.length > 0 || state.waste.length > 0) {
    return false;
  }
  if (state.tableau.some((col) => col.faceDown.length > 0)) {
    return false;
  }
  const totalFound = SUITS.reduce((acc, s) => acc + state.foundations[s].length, 0);
  return totalFound < 52;
}

function isWon(foundations: Readonly<Record<Suit, readonly StandardCard[]>>): boolean {
  return SUITS.every((s) => foundations[s].length === 13);
}

function createSnapshot(state: SolitaireState): SolitaireUndoSnapshot {
  return {
    stock: state.stock,
    waste: state.waste,
    foundations: state.foundations,
    tableau: state.tableau,
    redealsUsed: state.redealsUsed,
    score: state.score,
    moves: state.moves,
  };
}

export function initSolitaireFromDeck(
  players: PlayerId[],
  config: SolitaireConfig,
  presetDeck: readonly Card[],
  seed = 'tutorial-solitaire',
): SolitaireState {
  if (players.length !== 1) {
    throw new RangeError(`solitaire requires exactly 1 player, received ${players.length}`);
  }
  const parsed = solitaireConfigSchema.parse(config);
  const deck = presetDeck.filter((c): c is StandardCard => c.kind === 'standard');
  if (deck.length < 52) {
    throw new RangeError(`solitaire requires 52 standard cards, received ${deck.length}`);
  }

  let cursor = 0;
  const tableau: SolitaireColumn[] = [];
  for (let col = 0; col < 7; col += 1) {
    const faceDown = deck.slice(cursor, cursor + col);
    cursor += col;
    const faceUp = [deck[cursor]!];
    cursor += 1;
    tableau.push({ faceDown, faceUp });
  }

  const stock = deck.slice(cursor);
  const foundations: Record<Suit, StandardCard[]> = {
    spades: [],
    hearts: [],
    diamonds: [],
    clubs: [],
  };

  return {
    config: parsed,
    players: players.slice(),
    matchSeed: seed,
    round: 1,
    roundSeed: `${seed}:round-1`,
    phase: 'playing',
    stock,
    waste: [],
    foundations,
    tableau,
    redealsUsed: 0,
    score: parsed.scoringMode === 'vegas' ? -52 : 0,
    moves: 0,
    undoStack: [],
    eventSeq: 0,
  };
}

export const solitaireModule: GameModule<
  SolitaireState,
  SolitaireAction,
  SolitaireConfig,
  SolitaireViewData
> = {
  id: 'solitaire',
  defaultConfig: DEFAULT_SOLITAIRE_CONFIG,
  configSchema: solitaireConfigSchema,
  minPlayers: 1,
  maxPlayers: 1,

  deckPlan(_players: number, _config: SolitaireConfig): DeckSpec {
    return { decks: 1, jokersPerDeck: 0 };
  },

  init(players: PlayerId[], config: SolitaireConfig, rng: Rng): SolitaireState {
    if (players.length !== 1) {
      throw new RangeError(`solitaire requires exactly 1 player, received ${players.length}`);
    }
    const parsed = solitaireConfigSchema.parse(config);
    const roundRng = rng.fork('round-1');
    const deck = roundRng.shuffle(buildDeck({ decks: 1, jokersPerDeck: 0 }));
    return initSolitaireFromDeck(players, parsed, deck, rng.seed);
  },

  legalActions(state: SolitaireState, player: PlayerId): SolitaireAction[] {
    if (state.phase !== 'playing' || state.players[0] !== player) {
      return [];
    }

    const actions: SolitaireAction[] = [];

    if (canAutoCompleteSolitaire(state)) {
      actions.push({ type: 'auto_complete', player });
    }

    if (state.stock.length > 0) {
      actions.push({ type: 'draw', player });
    } else if (
      state.waste.length > 0 &&
      (state.config.maxRedeals < 0 || state.redealsUsed < state.config.maxRedeals)
    ) {
      actions.push({ type: 'redeal', player });
    }

    const wasteTop = state.waste[state.waste.length - 1];
    if (wasteTop) {
      for (const suit of SUITS) {
        if (canPlaceOnFoundation(wasteTop, state.foundations[suit], suit)) {
          actions.push({ type: 'waste_to_foundation', player, suit });
        }
      }
      for (let toCol = 0; toCol < 7; toCol += 1) {
        if (canPlaceOnTableau(wasteTop, state.tableau[toCol]!)) {
          actions.push({ type: 'waste_to_tableau', player, toCol });
        }
      }
    }

    for (let fromCol = 0; fromCol < 7; fromCol += 1) {
      const col = state.tableau[fromCol]!;
      const topCard = col.faceUp[col.faceUp.length - 1];
      if (topCard) {
        for (const suit of SUITS) {
          if (canPlaceOnFoundation(topCard, state.foundations[suit], suit)) {
            actions.push({ type: 'tableau_to_foundation', player, fromCol, suit });
          }
        }
      }

      for (let cardIndex = 0; cardIndex < col.faceUp.length; cardIndex += 1) {
        const moving = col.faceUp[cardIndex]!;
        for (let toCol = 0; toCol < 7; toCol += 1) {
          if (toCol === fromCol) {
            continue;
          }
          if (canPlaceOnTableau(moving, state.tableau[toCol]!)) {
            actions.push({
              type: 'tableau_to_tableau',
              player,
              fromCol,
              cardIndex,
              toCol,
            });
          }
        }
      }
    }

    for (const suit of SUITS) {
      const pile = state.foundations[suit];
      const top = pile[pile.length - 1];
      if (!top) {
        continue;
      }
      for (let toCol = 0; toCol < 7; toCol += 1) {
        if (canPlaceOnTableau(top, state.tableau[toCol]!)) {
          actions.push({ type: 'foundation_to_tableau', player, suit, toCol });
        }
      }
    }

    if (state.config.allowUndo && state.undoStack.length > 0) {
      actions.push({ type: 'undo', player });
    }

    actions.push({ type: 'resign', player });
    return actions;
  },

  apply(
    state: SolitaireState,
    action: SolitaireAction,
    _rng: Rng,
  ): { state: SolitaireState; events: GameEvent[] } {
    const legal = this.legalActions(state, action.player);
    const isLegal = legal.some((candidate) => {
      if (candidate.type !== action.type || candidate.player !== action.player) {
        return false;
      }
      if (candidate.type === 'waste_to_foundation' && action.type === 'waste_to_foundation') {
        return candidate.suit === action.suit;
      }
      if (candidate.type === 'waste_to_tableau' && action.type === 'waste_to_tableau') {
        return candidate.toCol === action.toCol;
      }
      if (candidate.type === 'tableau_to_foundation' && action.type === 'tableau_to_foundation') {
        return candidate.fromCol === action.fromCol && candidate.suit === action.suit;
      }
      if (candidate.type === 'tableau_to_tableau' && action.type === 'tableau_to_tableau') {
        return (
          candidate.fromCol === action.fromCol &&
          candidate.cardIndex === action.cardIndex &&
          candidate.toCol === action.toCol
        );
      }
      if (candidate.type === 'foundation_to_tableau' && action.type === 'foundation_to_tableau') {
        return candidate.suit === action.suit && candidate.toCol === action.toCol;
      }
      return true;
    });

    if (!isLegal) {
      throw new Error(`Illegal action ${action.type} for ${action.player}`);
    }

    let seq = state.eventSeq;
    const events: GameEvent[] = [];

    if (action.type === 'undo') {
      const prev = state.undoStack[state.undoStack.length - 1]!;
      seq += 1;
      events.push({ type: 'solitaire_undo', seq, actor: action.player, payload: {} });
      return {
        state: {
          ...state,
          stock: prev.stock,
          waste: prev.waste,
          foundations: prev.foundations,
          tableau: prev.tableau,
          redealsUsed: prev.redealsUsed,
          score: prev.score,
          moves: prev.moves + 1,
          undoStack: state.undoStack.slice(0, -1),
          eventSeq: seq,
        },
        events,
      };
    }

    if (action.type === 'resign') {
      seq += 1;
      events.push({
        type: 'match_ended',
        seq,
        actor: action.player,
        payload: { result: 'lost', score: state.score, moves: state.moves },
      });
      return {
        state: {
          ...state,
          phase: 'lost',
          eventSeq: seq,
        },
        events,
      };
    }

    const undoStack = state.config.allowUndo
      ? [...state.undoStack, createSnapshot(state)].slice(-100)
      : state.undoStack;

    if (action.type === 'auto_complete') {
      const fullFoundations: Record<Suit, StandardCard[]> = {
        spades: [],
        hearts: [],
        diamonds: [],
        clubs: [],
      };
      let addedScore = 0;
      for (const suit of SUITS) {
        const currentLen = state.foundations[suit].length;
        const missing = 13 - currentLen;
        addedScore += state.config.scoringMode === 'vegas' ? missing * 5 : missing * 10;
        fullFoundations[suit] = RANKS.map((rank) => {
          const existing =
            state.foundations[suit].find((c) => c.rank === rank) ??
            state.tableau.flatMap((col) => col.faceUp).find((c) => c.suit === suit && c.rank === rank);
          return (
            existing ?? {
              id: `d0-${suit}-${rank}`,
              kind: 'standard',
              deckIndex: 0,
              suit,
              rank,
            }
          );
        });
      }
      const emptyTableau = state.tableau.map(() => ({ faceDown: [], faceUp: [] }));
      const finalScore = state.score + addedScore;
      seq += 1;
      events.push({
        type: 'match_ended',
        seq,
        actor: action.player,
        payload: { result: 'won', score: finalScore, moves: state.moves + 1 },
      });
      return {
        state: {
          ...state,
          phase: 'won',
          foundations: fullFoundations,
          tableau: emptyTableau,
          score: finalScore,
          moves: state.moves + 1,
          undoStack,
          eventSeq: seq,
        },
        events,
      };
    }

    let stock = state.stock.slice();
    let waste = state.waste.slice();
    const foundations: Record<Suit, StandardCard[]> = {
      spades: state.foundations.spades.slice(),
      hearts: state.foundations.hearts.slice(),
      diamonds: state.foundations.diamonds.slice(),
      clubs: state.foundations.clubs.slice(),
    };
    const tableau: SolitaireColumn[] = state.tableau.map((col) => ({
      faceDown: col.faceDown.slice(),
      faceUp: col.faceUp.slice(),
    }));
    let redealsUsed = state.redealsUsed;
    let score = state.score;

    if (action.type === 'draw') {
      const count = Math.min(Number(state.config.drawCount), stock.length);
      for (let i = 0; i < count; i += 1) {
        const card = stock.shift()!;
        waste.push(card);
      }
    } else if (action.type === 'redeal') {
      stock = waste.slice();
      waste = [];
      redealsUsed += 1;
      if (state.config.scoringMode === 'standard') {
        score = Math.max(0, score - (state.config.drawCount === '1' ? 100 : 20));
      }
    } else if (action.type === 'waste_to_foundation') {
      const card = waste.pop()!;
      foundations[action.suit].push(card);
      score += state.config.scoringMode === 'vegas' ? 5 : 10;
    } else if (action.type === 'waste_to_tableau') {
      const card = waste.pop()!;
      const col = tableau[action.toCol]!;
      tableau[action.toCol] = {
        faceDown: col.faceDown,
        faceUp: [...col.faceUp, card],
      };
      if (state.config.scoringMode === 'standard') {
        score += 5;
      }
    } else if (action.type === 'tableau_to_foundation') {
      const from = tableau[action.fromCol]!;
      const nextFaceUp = from.faceUp.slice();
      const card = nextFaceUp.pop()!;
      const nextFaceDown = from.faceDown.slice();
      if (nextFaceUp.length === 0 && nextFaceDown.length > 0) {
        const flipped = nextFaceDown.pop()!;
        nextFaceUp.push(flipped);
        if (state.config.scoringMode === 'standard') {
          score += 5;
        }
      }
      tableau[action.fromCol] = { faceDown: nextFaceDown, faceUp: nextFaceUp };
      foundations[action.suit].push(card);
      score += state.config.scoringMode === 'vegas' ? 5 : 10;
    } else if (action.type === 'tableau_to_tableau') {
      const from = tableau[action.fromCol]!;
      const moving = from.faceUp.slice(action.cardIndex);
      const nextFromUp = from.faceUp.slice(0, action.cardIndex);
      const nextFromDown = from.faceDown.slice();
      if (nextFromUp.length === 0 && nextFromDown.length > 0) {
        const flipped = nextFromDown.pop()!;
        nextFromUp.push(flipped);
        if (state.config.scoringMode === 'standard') {
          score += 5;
        }
      }
      tableau[action.fromCol] = { faceDown: nextFromDown, faceUp: nextFromUp };
      const to = tableau[action.toCol]!;
      tableau[action.toCol] = {
        faceDown: to.faceDown,
        faceUp: [...to.faceUp, ...moving],
      };
    } else if (action.type === 'foundation_to_tableau') {
      const card = foundations[action.suit].pop()!;
      const to = tableau[action.toCol]!;
      tableau[action.toCol] = {
        faceDown: to.faceDown,
        faceUp: [...to.faceUp, card],
      };
      score -= state.config.scoringMode === 'vegas' ? 5 : 15;
      if (state.config.scoringMode === 'standard') {
        score = Math.max(0, score);
      }
    }

    const won = isWon(foundations);
    seq += 1;
    events.push({
      type: won ? 'match_ended' : 'solitaire_move',
      seq,
      actor: action.player,
      payload: {
        action: action.type,
        score,
        moves: state.moves + 1,
        ...(won ? { result: 'won' } : {}),
      },
    });

    return {
      state: {
        ...state,
        phase: won ? 'won' : 'playing',
        stock,
        waste,
        foundations,
        tableau,
        redealsUsed,
        score,
        moves: state.moves + 1,
        undoStack,
        eventSeq: seq,
      },
      events,
    };
  },

  viewFor(state: SolitaireState, player: PlayerId): SolitaireView {
    const tableauView: SolitaireTableauView[] = state.tableau.map((col, colIdx) => ({
      faceDown: col.faceDown.map((_, idx) => ({
        id: `hidden-t-${colIdx}-${idx}`,
        hidden: true as const,
      })),
      faceDownCount: col.faceDown.length,
      faceUp: col.faceUp,
    }));

    return {
      viewer: player,
      phase: state.phase,
      round: state.round,
      data: {
        config: state.config,
        players: state.players,
        roundSeed: state.roundSeed,
        stockCount: state.stock.length,
        waste: state.waste,
        visibleWasteCount: Number(state.config.drawCount),
        foundations: state.foundations,
        tableau: tableauView,
        redealsUsed: state.redealsUsed,
        score: state.score,
        moves: state.moves,
        canUndo: state.config.allowUndo && state.undoStack.length > 0 && state.phase === 'playing',
        canAutoComplete: canAutoCompleteSolitaire(state),
      },
    };
  },

  isRoundOver(state: SolitaireState): boolean {
    return state.phase === 'won' || state.phase === 'lost';
  },

  scoreRound(state: SolitaireState): ScoreDelta {
    return { [state.players[0]!]: state.score };
  },

  isMatchOver(state: SolitaireState): boolean {
    return state.phase === 'won' || state.phase === 'lost';
  },
};
