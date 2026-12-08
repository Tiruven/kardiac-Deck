import { useState, type ReactNode } from 'react';

export interface DropZoneProps {
  readonly label: string;
  readonly isValidTarget?: boolean;
  readonly onDropCard?: (cardId: string) => void;
  readonly onClick?: () => void;
  readonly children?: ReactNode;
  readonly className?: string;
}

export function DropZone({
  label,
  isValidTarget = false,
  onDropCard,
  onClick,
  children,
  className = '',
}: DropZoneProps) {
  const [isOver, setIsOver] = useState(false);

  const borderClass = isOver
    ? 'border-amber-400 bg-amber-500/20 ring-2 ring-amber-400'
    : isValidTarget
      ? 'border-sky-400 bg-sky-500/15 ring-2 ring-sky-400/70'
      : 'border-white/25 bg-black/15';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={label}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      onDragOver={(e) => {
        if (!onDropCard) return;
        e.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={(e) => {
        if (!onDropCard) return;
        e.preventDefault();
        setIsOver(false);
        const cardId = e.dataTransfer.getData('text/plain');
        if (cardId) {
          onDropCard(cardId);
        }
      }}
      className={`rounded-2xl border-2 border-dashed transition-colors ${
        onClick ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-400' : ''
      } ${borderClass} ${className}`}
    >
      {children}
    </div>
  );
}
