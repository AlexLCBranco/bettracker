'use client';

import { bigDayOf } from '@/lib/bigDay';
import { useApp } from './AppProvider';

/** BT-199: the name of a big day ("Christmas Day") next to its date; nothing on an ordinary one. It is cut before what stands beside it. */
export function BigDayChip({ date, className = '' }: { date: string; className?: string }) {
  const { bets, nba } = useApp();
  const big = bigDayOf(date, bets, nba.schedule.days);
  if (!big) return null;
  return (
    <span className={`min-w-0 shrink-[99] truncate rounded-full border border-amber-400/40 px-1.5 text-[11px] font-semibold leading-4 text-amber-300 ${className}`} title={`${big.label}\n${big.tip}`} data-testid="big-day">
      {big.label}
    </span>
  );
}
