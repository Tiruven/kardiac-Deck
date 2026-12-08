import { z } from 'zod';

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export type Suit = (typeof SUITS)[number];

export const RANKS = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;
export type Rank = (typeof RANKS)[number];

export const JOKER_COLORS = ['red', 'black'] as const;
export type JokerColor = (typeof JOKER_COLORS)[number];

export type CardId = string;

export interface StandardCard {
  readonly id: CardId;
  readonly kind: 'standard';
  readonly deckIndex: number;
  readonly suit: Suit;
  readonly rank: Rank;
}

export interface JokerCard {
  readonly id: CardId;
  readonly kind: 'joker';
  readonly deckIndex: number;
  readonly color: JokerColor;
  readonly jokerIndex: number;
}

export type Card = StandardCard | JokerCard;

export interface HiddenCard {
  readonly id: string;
  readonly hidden: true;
}

export type VisibleOrHiddenCard = Card | HiddenCard;

export function isHiddenCard(card: VisibleOrHiddenCard): card is HiddenCard {
  return 'hidden' in card && card.hidden === true;
}

export function isJokerCard(card: Card): card is JokerCard {
  return card.kind === 'joker';
}

export const suitSchema = z.enum(SUITS);
export const rankSchema = z.enum(RANKS);

export const excludedCardSchema = z.object({
  suit: suitSchema,
  rank: rankSchema,
});

export const deckSpecSchema = z.object({
  decks: z.number().int().min(1).max(8),
  jokersPerDeck: z.number().int().min(0).max(4).optional(),
  excludeCards: z.array(excludedCardSchema).optional(),
});

export type DeckSpec = z.infer<typeof deckSpecSchema>;
