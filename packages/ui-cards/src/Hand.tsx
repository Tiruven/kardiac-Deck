import type { VisibleOrHiddenCard } from '@card-game/shared';
import { Card } from './Card.js';

export type HandLayout = 'fan' | 'row' | 'grid';

export interface HandProps {
  readonly cards: ReadonlyArray<VisibleOrHiddenCard>;
  readonly layout?: HandLayout;
  readonly selectedIds?: ReadonlySet<string>;
  readonly highlightedIds?: ReadonlySet<string>;
  readonly disabledIds?: ReadonlySet<string>;
  readonly faceDown?: boolean;
  readonly compact?: boolean;
  readonly jokerLabel?: string;
  readonly getCardAriaLabel: (card: VisibleOrHiddenCard, index: number) => string;
  readonly onCardClick?: (card: VisibleOrHiddenCard, index: number) => void;
  readonly className?: string;
}

export function Hand({
  cards,
  layout = 'fan',
  selectedIds,
  highlightedIds,
  disabledIds,
  faceDown = false,
  compact = false,
  jokerLabel,
  getCardAriaLabel,
  onCardClick,
  className = '',
}: HandProps) {
  if (layout === 'grid') {
    return (
      <div className={`grid grid-cols-2 gap-2 sm:gap-3 ${className}`}>
        {cards.map((card, index) => (
          <Card
            key={card.id}
            card={card}
            faceDown={faceDown}
            compact={compact}
            jokerLabel={jokerLabel}
            selected={selectedIds?.has(card.id)}
            highlighted={highlightedIds?.has(card.id)}
            disabled={disabledIds?.has(card.id)}
            animation="deal"
            ariaLabel={getCardAriaLabel(card, index)}
            onClick={onCardClick ? () => onCardClick(card, index) : undefined}
          />
        ))}
      </div>
    );
  }

  if (layout === 'row') {
    return (
      <div
        className={`flex max-w-full flex-wrap items-center justify-center gap-1.5 sm:gap-2 ${className}`}
      >
        {cards.map((card, index) => (
          <Card
            key={card.id}
            card={card}
            faceDown={faceDown}
            compact={compact}
            jokerLabel={jokerLabel}
            selected={selectedIds?.has(card.id)}
            highlighted={highlightedIds?.has(card.id)}
            disabled={disabledIds?.has(card.id)}
            animation="deal"
            ariaLabel={getCardAriaLabel(card, index)}
            onClick={onCardClick ? () => onCardClick(card, index) : undefined}
          />
        ))}
      </div>
    );
  }

  // 'fan' layout
  const count = cards.length;
  const mid = (count - 1) / 2;

  return (
    <div className={`flex items-end justify-center pt-3 pb-1 ${className}`}>
      {cards.map((card, index) => {
        const offset = index - mid;
        const angle = count > 1 ? offset * Math.min(7, 28 / count) : 0;
        const lift = count > 1 ? Math.abs(offset) * 3 : 0;
        return (
          <div
            key={card.id}
            style={{
              transform: `rotate(${angle}deg) translateY(${lift}px)`,
              marginLeft: index === 0 ? 0 : compact ? '-1.5rem' : '-1.1rem',
              zIndex: index + 1,
            }}
            className="transition-transform"
          >
            <Card
              card={card}
              faceDown={faceDown}
              compact={compact}
              jokerLabel={jokerLabel}
              selected={selectedIds?.has(card.id)}
              highlighted={highlightedIds?.has(card.id)}
              disabled={disabledIds?.has(card.id)}
              animation="deal"
              ariaLabel={getCardAriaLabel(card, index)}
              onClick={onCardClick ? () => onCardClick(card, index) : undefined}
            />
          </div>
        );
      })}
    </div>
  );
}
