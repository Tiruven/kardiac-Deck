import { motion } from 'framer-motion';
import { isHiddenCard, type VisibleOrHiddenCard } from '@card-game/shared';
import { cardMotionVariants, getCardTransition } from './animations.js';
import { getSuitStyle, useCardPreferences } from './context.js';

export interface CardProps {
  readonly card?: VisibleOrHiddenCard | null;
  readonly faceDown?: boolean;
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly highlighted?: boolean;
  readonly winGlow?: boolean;
  readonly animation?: 'none' | 'deal' | 'slide' | 'snap';
  readonly ariaLabel: string;
  readonly jokerLabel?: string;
  readonly compact?: boolean;
  readonly draggableCardId?: string;
  readonly onClick?: () => void;
  readonly className?: string;
}

export function Card({
  card,
  faceDown = false,
  selected = false,
  disabled = false,
  highlighted = false,
  winGlow = false,
  animation = 'none',
  ariaLabel,
  jokerLabel = 'JOKER',
  compact = false,
  draggableCardId,
  onClick,
  className = '',
}: CardProps) {
  const prefs = useCardPreferences();
  const isFaceDown = faceDown || !card || isHiddenCard(card);

  const sizeClass = compact
    ? prefs.largeCards
      ? 'w-16 h-24 text-sm'
      : 'w-12 h-18 text-xs'
    : prefs.largeCards
      ? 'w-24 h-36 sm:w-28 sm:h-40 text-lg'
      : 'w-[4.5rem] h-[6.5rem] sm:w-20 sm:h-28 text-base';

  const flipTransition = getCardTransition(
    prefs.animationSpeed,
    prefs.effectiveReducedMotion,
    'flip',
  );
  const motionTransition = getCardTransition(
    prefs.animationSpeed,
    prefs.effectiveReducedMotion,
    animation === 'none' ? 'deal' : animation,
  );
  const glowTransition = getCardTransition(
    prefs.animationSpeed,
    prefs.effectiveReducedMotion,
    'winGlow',
  );

  const ringClass = selected
    ? 'ring-3 ring-sky-400 -translate-y-2 shadow-lg shadow-sky-500/30'
    : highlighted
      ? 'ring-3 ring-amber-400 shadow-lg shadow-amber-500/25'
      : 'ring-1 ring-slate-300 dark:ring-slate-600 shadow-md';

  const interactiveClass = onClick && !disabled
    ? 'cursor-pointer hover:-translate-y-1 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400'
    : 'cursor-default';

  const disabledClass = disabled ? 'opacity-50 grayscale-[35%]' : '';

  const renderFace = () => {
    if (!card || isHiddenCard(card)) {
      return null;
    }

    if (card.kind === 'joker') {
      const colorHex = card.color === 'red' ? '#dc2626' : '#0f172a';
      return (
        <div
          className="flex h-full w-full flex-col items-center justify-between rounded-xl bg-white p-1.5 select-none"
          style={{ color: colorHex }}
        >
          <span className="self-start text-[10px] font-bold leading-none tracking-tight">
            ★
          </span>
          <span className="text-xs font-extrabold tracking-wider">{jokerLabel}</span>
          <span className="self-end text-[10px] font-bold leading-none tracking-tight">
            ★
          </span>
        </div>
      );
    }

    const suitStyle = getSuitStyle(card.suit, prefs);
    return (
      <div
        className="flex h-full w-full flex-col justify-between rounded-xl bg-white p-1.5 select-none"
        style={{ color: suitStyle.colorHex }}
      >
        <div className="flex items-start justify-between leading-none">
          <div className="flex flex-col items-center font-bold">
            <span className={prefs.largeCards ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'}>
              {card.rank}
            </span>
            <span className={prefs.largeCards ? 'text-sm sm:text-base' : 'text-xs'}>
              {suitStyle.symbol}
            </span>
          </div>
          {prefs.colorblindSuits ? (
            <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-extrabold text-slate-800">
              {suitStyle.badgeCode}
            </span>
          ) : null}
        </div>

        <div className="flex items-center justify-center">
          <span className={prefs.largeCards ? 'text-3xl sm:text-4xl' : 'text-xl sm:text-2xl'}>
            {suitStyle.symbol}
          </span>
        </div>

        <div className="flex rotate-180 items-start justify-between leading-none">
          <div className="flex flex-col items-center font-bold">
            <span className={prefs.largeCards ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'}>
              {card.rank}
            </span>
            <span className={prefs.largeCards ? 'text-sm sm:text-base' : 'text-xs'}>
              {suitStyle.symbol}
            </span>
          </div>
        </div>
      </div>
    );
  };

  const canDrag = Boolean(draggableCardId) && !disabled && !isFaceDown;

  return (
    <div
      draggable={canDrag}
      onDragStart={
        canDrag && draggableCardId
          ? (e) => {
              e.dataTransfer.setData('text/plain', draggableCardId);
              e.dataTransfer.effectAllowed = 'move';
            }
          : undefined
      }
      className="inline-block"
    >
    <motion.button
      type="button"
      disabled={disabled || !onClick}
      aria-label={ariaLabel}
      aria-pressed={selected || undefined}
      onClick={disabled ? undefined : onClick}
      variants={cardMotionVariants}
      initial={animation === 'none' ? 'idle' : animation}
      animate={
        winGlow
          ? {
              opacity: 1,
              x: 0,
              y: 0,
              scale: [1, 1.04, 1],
              boxShadow: [
                '0 0 0 0 rgba(250, 204, 21, 0.2)',
                '0 0 20px 6px rgba(250, 204, 21, 0.55)',
                '0 0 0 0 rgba(250, 204, 21, 0.2)',
              ],
            }
          : 'idle'
      }
      transition={winGlow ? glowTransition : motionTransition}
      className={`relative rounded-xl transition-transform [perspective:900px] ${sizeClass} ${ringClass} ${interactiveClass} ${disabledClass} ${className}`}
    >
      <motion.div
        className="relative h-full w-full [transform-style:preserve-3d]"
        animate={{ rotateY: isFaceDown ? 180 : 0 }}
        transition={flipTransition}
      >
        <div className="absolute inset-0 rounded-xl [backface-visibility:hidden]">
          {renderFace()}
        </div>

        <div
          className="absolute inset-0 flex items-center justify-center rounded-xl border-2 border-white/80 bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-900 p-1.5 [backface-visibility:hidden] [transform:rotateY(180deg)]"
          aria-hidden="true"
        >
          <div className="h-full w-full rounded-lg border border-indigo-300/40 bg-[radial-gradient(circle_at_center,rgba(199,210,254,0.22)_1px,transparent_1px)] [background-size:8px_8px]" />
        </div>
      </motion.div>
    </motion.button>
    </div>
  );
}
