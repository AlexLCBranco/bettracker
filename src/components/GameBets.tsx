'use client';

// BT-272: what the "1 bet" chip of a game in the "Tonight" list shows on hover: its bets, a block each. The pop-up around
// it is the list's own (MarkPopups.tsx).

import { useMemo } from 'react';
import { CardTag, Pill } from '@/betkit/Cards';
import { When } from '@/betkit/Rows';
import { gameBets } from '@/lib/gameBets';
import { onTheirNights } from '@/lib/gameNight';
import { resultTone } from '@/lib/tone';
import type { Bet } from '@/lib/types';
import { ResultSquare } from './Amounts';
import { useApp } from './AppProvider';
import { useUnitsView } from './Money';
import { MONEY_TEXT } from './moneyStyle';
import { TwiceChip } from './SplitShot';
import { betsOfKey, useOpenRow } from './useOpenLadder';

/** `bets`: the ones the money switch shows. `onOpen`: a block was clicked; its row is selected in the table. */
export function GameBets({ bets, date, game, onOpen }: { bets: Bet[]; date: string; game: string; onOpen(key: string): void }) {
  const { bets: all, names, dutchNotes, nba } = useApp();
  const [unitsView] = useUnitsView();
  const openRow = useOpenRow();
  const list = useMemo(() => gameBets(onTheirNights(bets, nba.schedule, nba.teams), date, game, { all, names, dutchNotes, unitsView }), [bets, date, game, all, names, dutchNotes, nba, unitsView]);
  return (
    <ul className="w-72 divide-y divide-zinc-700" data-testid="game-bets">
      {list.map((b) => (
        <li key={b.key}>
          <button
            type="button"
            className="block w-full rounded px-1.5 py-1.5 text-left outline-none hover:bg-zinc-800 focus-visible:bg-zinc-800 focus-visible:ring-1 focus-visible:ring-emerald-500"
            onClick={() => {
              openRow(b.key, betsOfKey(b.key, all));
              onOpen(b.key);
            }}
            data-testid="game-bet"
            data-row={b.key}
          >
            {(b.tag || b.twice) && (
              <span className="mb-0.5 flex flex-wrap items-center gap-1">
                {b.tag && <CardTag text={b.tag} />}
                {b.twice && <TwiceChip />}
              </span>
            )}
            {b.legs.map((l, i) => (
              <span key={i} className={`flex items-baseline gap-1.5 text-[13px] leading-[18px] ${l.here ? 'font-semibold text-zinc-100' : 'font-normal text-zinc-500'}`} data-testid="game-bet-leg" data-here={l.here || undefined}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{l.text}</span>
                {b.legs.length > 1 && l.result !== 'pending' && <ResultSquare tone={resultTone(l.result)} />}
              </span>
            ))}
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span className="flex gap-1">
                <When situation={b.situation} />
              </span>
              <span className="text-zinc-300">@ {b.odds}</span>
              <span className={`font-semibold ${MONEY_TEXT[b.money] || 'text-zinc-300'}`}>{b.stake}</span>
              {b.pill.tone !== 'pending' && <Pill pill={b.pill} small />}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
