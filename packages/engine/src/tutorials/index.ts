import type { Card, Rank, StandardCard, Suit } from '@card-game/shared';
import { buildDeck } from '../deck.js';
import {
  blackjackModule,
  initBlackjackFromDeck,
  type BlackjackAction,
  type BlackjackState,
} from '../games/blackjack.js';
import {
  goFishModule,
  initGoFishFromDeck,
  type GoFishAction,
  type GoFishState,
} from '../games/go-fish.js';
import {
  initSolitaireFromDeck,
  solitaireModule,
  type SolitaireAction,
  type SolitaireState,
} from '../games/solitaire.js';

function card(suit: Suit, rank: Rank, deckIndex = 0): StandardCard {
  return {
    id: `d${deckIndex}-${suit}-${rank}`,
    kind: 'standard',
    deckIndex,
    suit,
    rank,
  };
}

export interface TutorialStep<Action, State = unknown> {
  readonly id: string;
  readonly titleKey: string;
  readonly descriptionKey: string;
  readonly action: Action;
  readonly resetState?: () => State;
}

export interface TutorialScript<State, Action> {
  readonly gameId: string;
  readonly createInitialState: () => State;
  readonly steps: readonly TutorialStep<Action, State>[];
}

export function createBlackjackTutorial(): TutorialScript<BlackjackState, BlackjackAction> {
  return {
    gameId: 'blackjack',
    createInitialState: () => {
      const presetShoe: Card[] = [
        card('spades', '8'), // player card 1
        card('hearts', '6'), // dealer upcard
        card('clubs', '3'), // player card 2 -> total 11
        card('diamonds', '10'), // dealer hole -> 16
        card('hearts', '10'), // player double card -> 21
        card('spades', '10'), // dealer hit -> 26 bust
        ...buildDeck({ decks: 1 }).slice(6),
      ];
      return initBlackjackFromDeck(
        ['human'],
        { ...blackjackModule.defaultConfig, targetRounds: 1 },
        presetShoe,
        'tutorial-blackjack',
      );
    },
    steps: [
      {
        id: 'bj-bet',
        titleKey: 'tutorials.blackjack.steps.bet.title',
        descriptionKey: 'tutorials.blackjack.steps.bet.description',
        action: { type: 'place_bet', player: 'human', amount: 10 },
      },
      {
        id: 'bj-double',
        titleKey: 'tutorials.blackjack.steps.double.title',
        descriptionKey: 'tutorials.blackjack.steps.double.description',
        action: { type: 'double', player: 'human' },
      },
    ],
  };
}

export function createGoFishTutorial(): TutorialScript<GoFishState, GoFishAction> {
  return {
    gameId: 'go-fish',
    createInitialState: () => {
      // 2 players, deal 7 each (14 cards alternating human, bot-1)
      // Give human three Aces and bot-1 one Ace so asking for Ace completes a book!
      const used = new Set<string>();
      const pick = (suit: Suit, rank: Rank) => {
        const c = card(suit, rank);
        used.add(c.id);
        return c;
      };
      const interleaved: StandardCard[] = [
        pick('spades', 'A'),
        pick('hearts', 'K'),
        pick('hearts', 'A'),
        pick('diamonds', 'A'), // bot-1 holds Ace of Diamonds
        pick('clubs', 'A'),
        pick('spades', '9'),
        pick('hearts', '7'),
        pick('clubs', '8'),
        pick('diamonds', '5'),
        pick('spades', '4'),
        pick('clubs', '3'),
        pick('hearts', '2'),
        pick('diamonds', '6'),
        pick('clubs', '10'),
      ];
      const rest = buildDeck({ decks: 1 }).filter((c) => !used.has(c.id));
      return initGoFishFromDeck(
        ['human', 'bot-1'],
        { ...goFishModule.defaultConfig, dealSizeMode: '7', targetBooks: 0 },
        [...interleaved, ...rest],
        'tutorial-go-fish',
      );
    },
    steps: [
      {
        id: 'gf-ask-ace',
        titleKey: 'tutorials.goFish.steps.askAce.title',
        descriptionKey: 'tutorials.goFish.steps.askAce.description',
        action: { type: 'ask', player: 'human', target: 'bot-1', rank: 'A' },
      },
      {
        id: 'gf-ask-seven',
        titleKey: 'tutorials.goFish.steps.askMiss.title',
        descriptionKey: 'tutorials.goFish.steps.askMiss.description',
        action: { type: 'ask', player: 'human', target: 'bot-1', rank: '7' },
      },
    ],
  };
}

export function createSolitaireTutorial(): TutorialScript<SolitaireState, SolitaireAction> {
  return {
    gameId: 'solitaire',
    createInitialState: () => {
      // Put Ace of Spades as face-up card on column 0 (index 0) and 2 of Hearts on col 1
      const aceSpades = card('spades', 'A');
      const kingClubs = card('clubs', 'K');
      const rest = buildDeck({ decks: 1 }).filter(
        (c) => c.id !== aceSpades.id && c.id !== kingClubs.id,
      );
      const arranged: StandardCard[] = [
        aceSpades, // col 0 face-up
        rest[0] as StandardCard, // col 1 face-down
        kingClubs, // col 1 face-up
        ...(rest.slice(1) as StandardCard[]),
      ];
      return initSolitaireFromDeck(
        ['human'],
        solitaireModule.defaultConfig,
        arranged,
        'tutorial-solitaire',
      );
    },
    steps: [
      {
        id: 'sol-foundation',
        titleKey: 'tutorials.solitaire.steps.foundation.title',
        descriptionKey: 'tutorials.solitaire.steps.foundation.description',
        action: {
          type: 'tableau_to_foundation',
          player: 'human',
          fromCol: 0,
          suit: 'spades',
        },
      },
      {
        id: 'sol-draw',
        titleKey: 'tutorials.solitaire.steps.draw.title',
        descriptionKey: 'tutorials.solitaire.steps.draw.description',
        action: { type: 'draw', player: 'human' },
      },
    ],
  };
}

export { createSatatTutorial } from './satat-tutorial.js';
