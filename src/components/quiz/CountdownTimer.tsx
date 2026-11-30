import { AlertTriangle, Clock, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { QUESTION_DURATION_MS } from '../../../shared/scoring';
import type { SessionPhase } from '../../types/quiz';

interface CountdownTimerProps {
  phase: SessionPhase;
  endsAt: number | null;
  clockOffsetMs: number;
  compact?: boolean;
  onExpire?: () => void;
}

export function CountdownTimer({
  phase,
  endsAt,
  clockOffsetMs,
  compact = false,
  onExpire,
}: CountdownTimerProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (phase !== 'active' || !endsAt) return 0;
    return Math.max(0, endsAt - (Date.now() + clockOffsetMs));
  });

  useEffect(() => {
    if (phase !== 'active' || !endsAt) {
      setRemainingMs(0);
      return;
    }

    let firedExpire = false;

    const tick = () => {
      const syncedNow = Date.now() + clockOffsetMs;
      const next = Math.max(0, endsAt - syncedNow);
      setRemainingMs(next);
      if (next <= 0 && !firedExpire) {
        firedExpire = true;
        onExpire?.();
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [phase, endsAt, clockOffsetMs, onExpire]);

  const seconds = remainingMs / 1000;
  const pct = Math.max(0, Math.min(100, (remainingMs / QUESTION_DURATION_MS) * 100));

  const isLocked = phase !== 'active' || remainingMs <= 0;
  const isCritical = !isLocked && seconds <= 5;
  const isWarning = !isLocked && !isCritical && seconds <= 15;

  const barColor = isLocked
    ? 'bg-[#52525B]'
    : isCritical
      ? 'bg-[#EF4444]'
      : isWarning
        ? 'bg-[#F59E0B]'
        : 'bg-[#D4AF37]';

  const textColor = isLocked
    ? 'text-[#A1A1AA]'
    : isCritical
      ? 'text-[#FCA5A5]'
      : isWarning
        ? 'text-[#FCD34D]'
        : 'text-[#D4AF37]';

  const stateLabel = isLocked
    ? 'Window Locked'
    : isCritical
      ? 'Final 5 Seconds'
      : isWarning
        ? 'Final 15 Seconds'
        : 'Submissions Open';

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between gap-4">
        <div className={`flex items-center gap-2 text-xs font-medium ${textColor}`}>
          {isLocked ? (
            <Lock className="h-4 w-4 shrink-0" />
          ) : isCritical || isWarning ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <Clock className="h-4 w-4 shrink-0" />
          )}
          <span>{stateLabel}</span>
        </div>

        <div
          className={`font-mono font-bold tabular-nums tracking-tight ${textColor} ${
            compact ? 'text-xl' : 'text-3xl sm:text-4xl'
          }`}
          aria-live="off"
        >
          {isLocked ? '00.0s' : `${seconds.toFixed(1).padStart(4, '0')}s`}
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1F1F27]">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${barColor}`}
          style={{ width: `${isLocked ? 0 : pct}%` }}
        />
      </div>
    </div>
  );
}
