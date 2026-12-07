'use client';

import Link from 'next/link';
import { useApp } from './AppProvider';
import type { Bet } from '@/lib/types';

/**
 * BT-76: a small mark on a bet (or a dutch with such a bet) that counts toward an active mission; the hover says
 * which. Inline, the size of the other chips: no change in row height or alignment.
 */
export function MissionMark({ bets }: { bets: Pick<Bet, 'id'>[] }) {
  const { missionMarks } = useApp();
  if (!missionMarks.size) return null;
  const missions = [...new Map(bets.flatMap((b) => missionMarks.get(b.id) ?? []).map((m) => [m.id, m])).values()];
  if (!missions.length) return null;
  return (
    <Link
      href="/missions"
      className="ml-1.5 inline-block whitespace-nowrap rounded bg-sky-400/20 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-sky-200 hover:bg-sky-400/30"
      title={`Counts toward ${missions.length === 1 ? 'the mission' : 'missions'}: ${missions.map((m) => `${m.book}: ${m.task}`).join('; ')}`}
      aria-label={`Counts toward ${missions.length === 1 ? 'a mission' : `${missions.length} missions`}`}
      data-testid="mission-mark"
      onClick={(e) => e.stopPropagation()}
    >
      M
    </Link>
  );
}
