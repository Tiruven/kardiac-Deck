import {
  RANKS,
  SUITS,
  deckSpecSchema,
  type Card,
  type DeckSpec,
  type JokerCard,
  type StandardCard,
} from '@card-game/shared';

export function buildDeck(spec: DeckSpec): Card[] {
  const parsed = deckSpecSchema.parse(spec);
  const excludedSet = new Set(
    (parsed.excludeCards ?? []).map((item) => `${item.suit}:${item.rank}`),
  );
  const jokersPerDeck = parsed.jokersPerDeck ?? 0;
  const cards: Card[] = [];

  for (let deckIndex = 0; deckIndex < parsed.decks; deckIndex += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        if (excludedSet.has(`${suit}:${rank}`)) {
          continue;
        }
        const card: StandardCard = {
          id: `d${deckIndex}-${suit}-${rank}`,
          kind: 'standard',
          deckIndex,
          suit,
          rank,
        };
        cards.push(card);
      }
    }

    for (let j = 0; j < jokersPerDeck; j += 1) {
      const color = j % 2 === 0 ? 'red' : 'black';
      const joker: JokerCard = {
        id: `d${deckIndex}-joker-${color}-${j}`,
        kind: 'joker',
        deckIndex,
        color,
        jokerIndex: j,
      };
      cards.push(joker);
    }
  }

  return cards;
}
