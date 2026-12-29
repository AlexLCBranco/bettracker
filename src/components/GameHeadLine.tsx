'use client';

// BT-253: what the line over a game's bets says, "Blazers @ Wizards 21:00 LIVE 3 bets": in the Bets table and in the
// Calendar's day panel (BT-314), with the order on "By game".

import { startTime } from '@/lib/dayRail';
import type { GameHead } from '@/lib/dayOrder';
import { betsText } from '@/lib/table';
import { useGameState } from './useGameStart';

export function GameHeadLine({ head }: { head: GameHead }) {
  const state = useGameState(head);
  const time = startTime(head.start);
  return (
    <div className="flex h-7 items-center gap-2 whitespace-nowrap text-xs text-zinc-500">
      <span className="font-semibold text-zinc-300" data-testid="game-heading-name">
        {head.name}
      </span>
      {time && <span className="tabular-nums" data-testid="game-heading-start">{state === 'started' ? `started ${time}` : time}</span>}
      {state === 'live' && <span className="font-bold text-red-400">LIVE</span>}
      {state === 'final' && <span>Final</span>}
      <span data-testid="game-heading-count">{betsText(head.count)}</span>
    </div>
  );
}
