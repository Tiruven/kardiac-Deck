import { createContext, useContext, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  DEFAULT_CARD_VISUAL_SETTINGS,
  type CardVisualSettings,
  type Suit,
} from '@card-game/shared';

export interface CardPreferencesContextValue extends CardVisualSettings {
  readonly effectiveReducedMotion: boolean;
}

const CardPreferencesContext = createContext<CardPreferencesContextValue>({
  ...DEFAULT_CARD_VISUAL_SETTINGS,
  effectiveReducedMotion: false,
});

export interface CardPreferencesProviderProps {
  readonly value: CardVisualSettings;
  readonly children: ReactNode;
}

export function CardPreferencesProvider({ value, children }: CardPreferencesProviderProps) {
  const osReducedMotion = useReducedMotion();
  const effectiveReducedMotion = value.reducedMotion || Boolean(osReducedMotion);

  return (
    <CardPreferencesContext.Provider value={{ ...value, effectiveReducedMotion }}>
      {children}
    </CardPreferencesContext.Provider>
  );
}

export function useCardPreferences(): CardPreferencesContextValue {
  return useContext(CardPreferencesContext);
}

export interface SuitStyle {
  readonly symbol: string;
  readonly colorHex: string;
  readonly badgeCode: string;
}

const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '\u2660',
  hearts: '\u2665',
  diamonds: '\u2666',
  clubs: '\u2663',
};

const SUIT_BADGES: Record<Suit, string> = {
  spades: 'S',
  hearts: 'H',
  diamonds: 'D',
  clubs: 'C',
};

export function getSuitStyle(
  suit: Suit,
  options: Pick<CardVisualSettings, 'fourColorDeck' | 'colorblindSuits'>,
): SuitStyle {
  const symbol = SUIT_SYMBOLS[suit];
  const badgeCode = SUIT_BADGES[suit];

  if (options.colorblindSuits) {
    const colorblindPalette: Record<Suit, string> = {
      spades: '#0f172a',
      hearts: '#d55e00',
      diamonds: '#0072b2',
      clubs: '#009e73',
    };
    return {
      symbol,
      colorHex: colorblindPalette[suit],
      badgeCode,
    };
  }

  if (options.fourColorDeck) {
    const fourColorPalette: Record<Suit, string> = {
      spades: '#0f172a',
      hearts: '#dc2626',
      diamonds: '#2563eb',
      clubs: '#15803d',
    };
    return {
      symbol,
      colorHex: fourColorPalette[suit],
      badgeCode,
    };
  }

  const classicColor = suit === 'hearts' || suit === 'diamonds' ? '#dc2626' : '#0f172a';
  return {
    symbol,
    colorHex: classicColor,
    badgeCode,
  };
}
