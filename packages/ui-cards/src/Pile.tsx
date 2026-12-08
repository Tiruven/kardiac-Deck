import type { VisibleOrHiddenCard } from '@card-game/shared';
import { Card } from './Card.js';

export interface PileProps {
  readonly label: string;
  readonly count: number;
  readonly topCard?: VisibleOrHiddenCard | null;
  readonly faceDown?: boolean;
  readonly emptyLabel: string;
  readonly highlighted?: boolean;
  readonly jokerLabel?: string;
  readonly getCardAriaLabel?: (card: VisibleOrHiddenCard) => string;
  readonly onClick?: () => void;
  readonly className?: string;
}

export function Pile({
  label,
  count,
  topCard,
  faceDown = false,
  emptyLabel,
  highlighted = false,
  jokerLabel,
  getCardAriaLabel,
  onClick,
  className = '',
}: PileProps) {
  const cardAria = topCard
    ? getCardAriaLabel
      ? getCardAriaLabel(topCard)
      : label
    : `${label}: ${emptyLabel}`;

  return (
    <div className={`flex flex-col items-center gap-1.5 ${className}`}>
      <div className="relative">
        {count > 2 ? (
          <div
            aria-hidden="true"
            className="absolute top-1 left-1 h-full w-full rounded-xl bg-slate-800/35 ring-1 ring-white/20"
          />
        ) : null}
        {count > 0 && topCard ? (
          <Card
            card={topCard}
            faceDown={faceDown}
            highlighted={highlighted}
            jokerLabel={jokerLabel}
            ariaLabel={cardAria}
            onClick={onClick}
          />
        ) : count > 0 && faceDown ? (
          <Card
            faceDown
            highlighted={highlighted}
            jokerLabel={jokerLabel}
            ariaLabel={cardAria}
            onClick={onClick}
          />
        ) : (
          <button
            type="button"
            disabled={!onClick}
            onClick={onClick}
            aria-label={cardAria}
            className="flex h-[6.5rem] w-[4.5rem] items-center justify-center rounded-xl border-2 border-dashed border-white/30 bg-black/15 px-1 text-center text-xs font-medium text-white/70 sm:h-28 sm:w-20"
          >
            {emptyLabel}
          </button>
        )}

        <span className="absolute -top-2 -right-2 rounded-full bg-slate-900 px-2 py-0.5 text-xs font-bold text-white ring-2 ring-white/70">
          {count}
        </span>
      </div>
      <span className="text-xs font-medium text-white/90">{label}</span>
    </div>
  );
}
