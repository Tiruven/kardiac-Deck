import type { Rank, StandardCard, Suit } from '@card-game/shared';
import { buildDeck } from '../deck.js';
import { createRng } from '../rng.js';
import {
  initSatatFromDeck,
  satatModule,
  type SatatAction,
  type SatatState,
} from '../games/satat.js';
import type { TutorialScript } from './index.js';

function card(suit: Suit, rank: Rank, deckIndex = 0): StandardCard {
  return {
    id: `d${deckIndex}-${suit}-${rank}`,
    kind: 'standard',
    deckIndex,
    suit,
    rank,
  };
}

export function createSatatTutorial(): TutorialScript<SatatState, SatatAction> {
  return {
    gameId: 'satat',
    createInitialState: () => {
      // Dealer is bot-1 (seat 0); Trump Maker is human (seat 1)
      // Give human A, K, Q of Spades + 2 of Hearts + 9 of Clubs in first 5 cards
      const used = new Set<string>();
      const pick = (suit: Suit, rank: Rank) => {
        const c = card(suit, rank);
        used.add(c.id);
        return c;
      };
      // Deal order per round: seat 1 (human), seat 2 (bot-2), seat 3 (bot-3), seat 0 (bot-1)
      const firstFiveRounds: StandardCard[] = [
        pick('spades', 'A'),
        pick('clubs', '7'),
        pick('diamonds', '8'),
        pick('clubs', 'A'),
        pick('spades', 'K'),
        pick('hearts', '6'),
        pick('diamonds', '5'),
        pick('clubs', '4'),
        pick('spades', 'Q'),
        pick('hearts', '9'),
        pick('diamonds', '3'),
        pick('clubs', '10'),
        pick('hearts', '2'),
        pick('hearts', 'J'),
        pick('diamonds', '9'),
        pick('clubs', '6'),
        pick('clubs', '9'),
        pick('hearts', '4'),
        pick('diamonds', '7'),
        pick('clubs', '3'),
      ];
      const rest = (buildDeck({ decks: 1, jokersPerDeck: 0 }) as StandardCard[]).filter(
        (c) => !used.has(c.id),
      );
      return initSatatFromDeck(
        ['bot-1', 'human', 'bot-2', 'bot-3'],
        satatModule.defaultConfig,
        [...firstFiveRounds, ...rest],
      );
    },
    steps: [
      {
        id: 'satat-trump',
        titleKey: 'tutorials.satat.steps.trump.title',
        descriptionKey: 'tutorials.satat.steps.trump.description',
        action: { type: 'call_trump', player: 'human', suit: 'spades' },
      },
      {
        id: 'satat-two-hearts',
        titleKey: 'tutorials.satat.steps.twoHearts.title',
        descriptionKey: 'tutorials.satat.steps.twoHearts.description',
        action: { type: 'play_card', player: 'human', cardId: 'd0-hearts-2' },
      },
      {
        id: 'satat-kapot',
        titleKey: 'tutorials.satat.steps.kapot.title',
        descriptionKey: 'tutorials.satat.steps.kapot.description',
        resetState: () => {
          const base = satatModule.init(
            ['bot-1', 'human', 'bot-2', 'bot-3'],
            satatModule.defaultConfig,
            createRng('tutorial-satat-kapot'),
          );
          return {
            ...base,
            phase: 'kapot_decision',
            trumpSuit: 'spades',
            currentPlayerIndex: 1,
            teamTricks: { A: 0, B: 7 },
          };
        },
        action: { type: 'kapot_stop', player: 'human' },
      },
    ],
  };
}
