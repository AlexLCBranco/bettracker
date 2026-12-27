'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { formatDate } from '@/lib/dates';
import type { BetRow } from '@/lib/dutch';
import { marketRecords, type MarketRecord as Line, type RecordNet } from '@/lib/marketRecord';
import { formatMoney, MONEY_SYMBOL } from '@/lib/money';
import { MONEY_SCOPE_LABEL } from '@/lib/scope';
import { formatPercent } from '@/lib/stats';
import type { Tone } from '@/lib/tone';
import type { Bet } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { whoHref } from '@/lib/who';
import { useMoneyScope } from './Money';
import { MONEY_TEXT } from './moneyStyle';
import { betsOfKey, useOpenRow } from './useOpenLadder';

const SQUARE: Record<Tone, string> = { win: 'bg-emerald-500', loss: 'bg-red-500', partial: 'bg-amber-400', neutral: 'bg-zinc-500', pending: 'bg-zinc-700', alive: 'bg-blue-500' };
const SAID: Record<Tone, string> = { win: 'won', loss: 'lost', partial: 'half won or half lost', neutral: 'even', pending: 'pending', alive: 'alive' };

/**
 * BT-178: his record on the open bet's markets, and on the player or team it names. `bets`: the ones the money switch shows.
 * `onOpen`: a square was clicked, its row is shown in the rail.
 */
export function MarketRecords({ row, bets, onOpen }: { row: BetRow; bets: Bet[]; onOpen(key: string): void }) {
  const { bets: all, names, nba, sameNames } = useApp();
  const [scope] = useMoneyScope();
  const openRow = useOpenRow();
  const lines = useMemo(() => marketRecords(row, bets, all, nba.teams, names, sameNames), [row, bets, all, nba.teams, names, sameNames]);
  if (!lines.length) return null;
  return (
    <section className="space-y-2.5 border-t border-zinc-800 pt-3" aria-label="Your record" data-testid="rail-records">
      {lines.map((r) => (
        <div key={r.key} data-testid="rail-record" data-kind={r.kind}>
          <h3 className="text-xs font-semibold text-zinc-300 [overflow-wrap:anywhere]" title={r.kind === 'market' ? 'Your other bets with every leg on this market, as Analytics counts them' : 'Your other bets with every leg on this player or team'}>
            {r.who ? (
              <Link href={whoHref(r.who)} className="hover:text-white hover:underline" title="All your bets on this player or team" data-testid="rail-record-who">
                {r.label}
              </Link>
            ) : (
              r.label
            )}
          </h3>
          {r.bets === 0 && !r.net.length ? (
            <p className="text-xs text-zinc-500">{r.first ? 'First bet on this market' : `No settled${scope === 'both' ? '' : ` ${MONEY_SCOPE_LABEL[scope]}`} bet on just this market yet`}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-400">
              <span>
                {r.bets} {r.bets === 1 ? 'bet' : 'bets'}
              </span>
              <span className="text-zinc-200" title="Won – lost">
                {r.wins}–{r.losses}
              </span>
              <span title="Won / (won + lost)">{formatPercent(r.winRate)}</span>
              {r.net.map((n) => (
                <Net key={n.money} n={n} named={r.net.length > 1 || n.money !== 'real'} />
              ))}
              <Squares r={r} open={(key) => {
                openRow(key, betsOfKey(key, all));
                onOpen(key);
              }} />
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Net({ n, named }: { n: RecordNet; named: boolean }) {
  const money = formatMoney(n.profit, n.paid, true);
  return (
    <span className={`font-semibold ${n.profit > 0 ? 'text-emerald-400' : n.profit < 0 ? 'text-red-400' : 'text-zinc-400'}`} title={`Net: ${money}`} data-testid="rail-record-net">
      {named && n.units != null && <span className={`mr-1 text-[10px] font-normal ${MONEY_TEXT[n.money] || 'text-zinc-500'}`}>{MONEY_SYMBOL[n.money]}</span>}
      {n.units != null ? formatUnits(n.units, true) : money}
    </span>
  );
}

function Squares({ r, open }: { r: Line; open(key: string): void }) {
  return (
    <span className="ml-auto flex gap-1">
      {r.last.map((b) => {
        const said = `${b.name} · ${formatDate(b.date)} · ${SAID[b.tone]}`;
        return <button key={b.key} type="button" className={`h-3 w-3 rounded-sm hover:ring-2 hover:ring-zinc-300 ${SQUARE[b.tone]}`} title={`${said}. Click to open it`} aria-label={said} onClick={() => open(b.key)} data-testid="rail-record-bet" data-tone={b.tone} data-row={b.key} />;
      })}
    </span>
  );
}
