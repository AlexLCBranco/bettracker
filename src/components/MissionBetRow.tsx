'use client';

// BT-357: a bet on a mission's card, in each of its lists: its name, its game and what happened under it, and "+ result"
// where a settled bet says nothing of that: it opens the editor of the Bets table (what happened, and a label).

import { useState, type ReactNode } from 'react';
import { detailLines, lacksActual } from '@/lib/happened';
import { withDutch } from '@/lib/missionLog';
import type { Bet } from '@/lib/types';
import { Annotator } from './Annotator';
import { useApp } from './AppProvider';

/** `under`: lines after the details; `right`: the odds, money and buttons. */
export function MissionBetRow({ bet: b, name, under, right, menu = false, testId }: { bet: Bet; name: ReactNode; under?: ReactNode; right: ReactNode; menu?: boolean; testId: string }) {
  const { allBets } = useApp();
  const [typing, setTyping] = useState(false);
  return (
    <li className={menu ? 'rounded px-1 py-0.5 hover:bg-zinc-800/50' : 'py-0.5'} data-menu-row={menu || undefined} data-testid={testId}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">
          {name}
          {lacksActual(b) && !typing && (
            <button className="ml-1.5 whitespace-nowrap text-zinc-500 hover:text-white" title="Type what happened" onClick={() => setTyping(true)}>
              + result
            </button>
          )}
          {detailLines(b).map((line, i) => (
            <span key={i} className="block text-zinc-500" data-testid="mission-bet-detail">
              {line}
            </span>
          ))}
          {under}
        </div>
        {right}
      </div>
      {typing && <Annotator kind="bet" bet={b} group={withDutch(b, allBets)} onClose={() => setTyping(false)} />}
    </li>
  );
}
