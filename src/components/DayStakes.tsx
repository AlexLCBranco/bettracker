'use client';

// BT-323: what "At stake" and "If all win" of the panel's day show on hover: every bet the number counts, a short line
// each, by game. The pop-up around it is the panel's own (MarkPopups.tsx).

import { useMemo } from 'react';
import { CardTag } from '@/betkit/Cards';
import { betsOfDay } from '@/lib/dayRail';
import { dayStakes, type Amount, type StakeBlock } from '@/lib/dayStakes';
import { onTheirNights } from '@/lib/gameNight';
import { formatMoney, profitMoney } from '@/lib/money';
import type { Bet, Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { MONEY_TEXT } from './moneyStyle';
import { betsOfKey, useOpenRow } from './useOpenLadder';

/** `bets`: the ones the money switch shows. `onOpen`: a bet was clicked; its row is selected in the table. */
export function DayStakes({ bets, date, money, kind, onOpen }: { bets: Bet[]; date: string; money: Money; kind: 'stake' | 'all-win'; onOpen(key: string): void }) {
  const { bets: all, names, nba } = useApp();
  const openRow = useOpenRow();
  const { groups, everySide } = useMemo(() => dayStakes(betsOfDay(onTheirNights(bets, nba.schedule, nba.teams), date), money, { all, names, ...nba }), [bets, date, money, all, names, nba]);
  const win = kind === 'all-win';
  const text = (a: Amount, of: Money, signed = false) => (a.units == null ? formatMoney(a.money, of, signed) : formatUnits(a.units, signed));
  const adds = (a: Amount) => text(a, profitMoney(money), true);
  const chain = groups.some((g) => g.blocks.some((b) => b.rides));
  return (
    <div className="w-80 space-y-2 py-1 text-[11px] font-normal leading-4" data-testid="day-stakes" data-kind={kind}>
      {win && everySide && <p className="text-amber-200">Dutches are counted with every side winning.</p>}
      {!win && chain && <p className="text-zinc-400">A rollover or ladder counts what you first put in.</p>}
      {groups.map((g) => (
        <section key={g.name}>
          <h3 className="px-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">{g.name}</h3>
          <ul>
            {g.blocks.map((b) => (
              <li key={b.key}>
                <button
                  type="button"
                  className="block w-full rounded px-1 py-0.5 text-left outline-none hover:bg-zinc-800 focus-visible:bg-zinc-800 focus-visible:ring-1 focus-visible:ring-emerald-500"
                  onClick={() => {
                    openRow(b.key, betsOfKey(b.key, all));
                    onOpen(b.key);
                  }}
                  data-testid="stake-bet"
                  data-row={b.key}
                >
                  {b.tag && <CardTag text={b.tag} />}
                  {b.lines.map((l, i) => (
                    <span key={i} className="flex items-baseline gap-2" data-testid="stake-line">
                      <span className="min-w-0 flex-1 text-zinc-100 [overflow-wrap:anywhere]">{l.text}</span>
                      <span className="shrink-0 tabular-nums text-zinc-400">@ {l.odds}</span>
                      <span className={`shrink-0 text-right tabular-nums ${win ? 'text-zinc-400' : `font-semibold ${MONEY_TEXT[money] || 'text-zinc-200'}`}`}>{text(l.stake, money)}</span>
                      {win && <span className="min-w-12 shrink-0 text-right font-semibold tabular-nums text-emerald-400">{adds(l.adds)}</span>}
                    </span>
                  ))}
                  <Note b={b} win={win} adds={adds} rides={b.rides && text(b.rides, b.rides.in)} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Note({ b, win, adds, rides }: { b: StakeBlock; win: boolean; adds(a: Amount): string; rides: string | null }) {
  const note = win ? b.wins && `${b.wins}: ${adds(b.adds)}` : rides && `${rides} on this bet now`;
  return note ? (
    <span className="block text-zinc-400" data-testid="stake-note">
      {note}
    </span>
  ) : null;
}
