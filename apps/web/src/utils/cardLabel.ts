import type { TFunction } from 'i18next';
import { isHiddenCard, type VisibleOrHiddenCard } from '@card-game/shared';

export function formatCardAriaLabel(card: VisibleOrHiddenCard, t: TFunction): string {
  if (isHiddenCard(card)) {
    return t('cards.hidden');
  }
  if (card.kind === 'joker') {
    return card.color === 'red' ? t('cards.redJoker') : t('cards.blackJoker');
  }
  return t('cards.ariaCard', {
    rank: card.rank,
    suit: t(`cards.suits.${card.suit}`),
  });
}
