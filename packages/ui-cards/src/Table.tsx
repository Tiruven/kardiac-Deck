import type { ReactNode } from 'react';
import type { VisibleOrHiddenCard } from '@card-game/shared';
import { Card } from './Card.js';
import { Hand } from './Hand.js';

export interface TableSeat {
  readonly id: string;
  readonly name: string;
  readonly isSelf?: boolean;
  readonly isActive?: boolean;
  readonly isWinner?: boolean;
  readonly score: number;
  readonly badge?: string;
  readonly hand?: ReadonlyArray<VisibleOrHiddenCard>;
  readonly playedCard?: VisibleOrHiddenCard | null;
  readonly playedCardAriaLabel?: string;
}

export interface TableProps {
  readonly seats: readonly TableSeat[];
  readonly centerContent?: ReactNode;
  readonly getOpponentCardAriaLabel?: (seat: TableSeat, index: number) => string;
  readonly scoreLabel?: string;
  readonly jokerLabel?: string;
  readonly className?: string;
}

export function Table({
  seats,
  centerContent,
  getOpponentCardAriaLabel,
  scoreLabel = 'Score',
  jokerLabel,
  className = '',
}: TableProps) {
  const selfSeat = seats.find((s) => s.isSelf) ?? seats[0];
  const opponents = seats.filter((s) => s.id !== selfSeat?.id);

  const renderSeatCard = (seat: TableSeat) => {
    const activeBorder = seat.isActive
      ? 'border-amber-400 bg-slate-900/80 shadow-md shadow-amber-500/20'
      : seat.isWinner
        ? 'border-emerald-400 bg-emerald-950/70'
        : 'border-white/20 bg-slate-900/60';

    return (
      <div
        key={seat.id}
        className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2.5 py-2 text-white backdrop-blur-sm ${activeBorder}`}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span className="truncate max-w-[7rem]">{seat.name}</span>
          {seat.badge ? (
            <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">
              {seat.badge}
            </span>
          ) : null}
        </div>
        <div className="text-[11px] text-emerald-200">
          {scoreLabel}: <span className="font-bold text-white">{seat.score}</span>
        </div>

        <div className="flex items-center gap-2">
          {seat.hand && seat.hand.length > 0 && !seat.isSelf ? (
            <Hand
              cards={seat.hand}
              layout="fan"
              compact
              faceDown
              jokerLabel={jokerLabel}
              getCardAriaLabel={(_card, idx) =>
                getOpponentCardAriaLabel
                  ? getOpponentCardAriaLabel(seat, idx)
                  : `${seat.name} card ${idx + 1}`
              }
            />
          ) : null}

          {seat.playedCard ? (
            <Card
              card={seat.playedCard}
              compact
              winGlow={seat.isWinner}
              animation="snap"
              jokerLabel={jokerLabel}
              ariaLabel={seat.playedCardAriaLabel ?? `${seat.name} played card`}
            />
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <section
      className={`relative flex w-full flex-col justify-between gap-4 rounded-3xl border border-emerald-700/60 bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 p-3 shadow-inner sm:p-5 ${className}`}
    >
      {opponents.length > 0 ? (
        <div
          className={`grid gap-2 sm:gap-3 ${
            opponents.length === 1
              ? 'grid-cols-1 justify-items-center'
              : opponents.length === 2
                ? 'grid-cols-2'
                : opponents.length === 3
                  ? 'grid-cols-2 sm:grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          }`}
        >
          {opponents.map((seat) => renderSeatCard(seat))}
        </div>
      ) : null}

      <div className="flex flex-col items-center justify-center gap-3 py-2">
        {centerContent}
        {selfSeat?.playedCard ? (
          <div className="flex flex-col items-center gap-1">
            <Card
              card={selfSeat.playedCard}
              compact
              winGlow={selfSeat.isWinner}
              animation="snap"
              jokerLabel={jokerLabel}
              ariaLabel={selfSeat.playedCardAriaLabel ?? `${selfSeat.name} played card`}
            />
          </div>
        ) : null}
      </div>

      {selfSeat ? (
        <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-black/25 px-3 py-2 text-xs text-white">
          <div className="flex items-center gap-2 font-semibold">
            <span>{selfSeat.name}</span>
            {selfSeat.badge ? (
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold">
                {selfSeat.badge}
              </span>
            ) : null}
          </div>
          <span className="text-emerald-200">
            {scoreLabel}: <strong className="text-white">{selfSeat.score}</strong>
          </span>
        </div>
      ) : null}
    </section>
  );
}
