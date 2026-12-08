import { useEffect, useState } from 'react';
import type { TurnTimerState } from '@card-game/shared';

export interface TimerRingProps {
  readonly timer: TurnTimerState | null;
}

export function TimerRing({ timer }: TimerRingProps) {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!timer || timer.durationMs <= 0) {
      setRemainingMs(0);
      return;
    }
    const update = () => {
      setRemainingMs(Math.max(0, timer.expiresAt - Date.now()));
    };
    update();
    const id = setInterval(update, 250);
    return () => clearInterval(id);
  }, [timer]);

  if (!timer || timer.durationMs <= 0) {
    return null;
  }

  const seconds = Math.ceil(remainingMs / 1000);
  const ratio = Math.max(0, Math.min(1, remainingMs / timer.durationMs));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);
  const strokeColor = seconds <= 5 ? '#f43f5e' : '#38bdf8';

  return (
    <div
      className="flex items-center gap-1.5 rounded-full bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-white"
      aria-label={`Timer ${seconds}s`}
    >
      <svg width="38" height="38" viewBox="0 0 40 40" className="-rotate-90">
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="4"
        />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
        />
      </svg>
      <span className="tabular-nums">{seconds}s</span>
    </div>
  );
}
