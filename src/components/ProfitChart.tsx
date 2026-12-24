'use client';

import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatShortDate } from '@/lib/dates';
import { formatMoney, type MoneyScope } from '@/lib/money';
import { cumulativeProfit, drawdown } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { formatUnits } from '@/lib/units';

const AXIS = '#a1a1aa'; // zinc-400: readable on the dark card
const GRID = '#27272a';

/**
 * Cumulative profit by game date. Dates stay strings ("YYYY-MM-DD"), formatted without Date parsing. BT-72: the worst
 * drop from a peak is shaded, with a line under the chart; `per`: every amount in units, this much of it being 1u (BT-38).
 */
export function ProfitChart({ bets, money = 'real', per = null }: { bets: Bet[]; money?: MoneyScope; per?: number | null }) {
  const points = cumulativeProfit(bets);
  const scale = per ?? 1;
  const data = points.map((p) => ({ ...p, profit: p.profit / scale, cumulative: p.cumulative / scale }));
  if (data.length === 0) return <p className="grid h-64 place-items-center text-sm text-zinc-500">Settle some bets to see your performance chart.</p>;
  const fmt = (n: number, signed = false) => (per ? formatUnits(n, signed) : formatMoney(n, money, signed));
  const last = data[data.length - 1]!.cumulative;
  const color = last >= 0 ? '#34d399' : '#f87171';
  const dd = drawdown(points);
  const span = (d: string | null) => (d ? formatShortDate(d) : 'start');
  return (
    <>
      <div className="h-72" data-testid="profit-chart">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 16, bottom: 4, left: 8 }}>
            <defs>
              <linearGradient id="pfill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={GRID} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="date" tickFormatter={formatShortDate} stroke={AXIS} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} minTickGap={24} />
            <YAxis stroke={AXIS} tick={{ fill: AXIS, fontSize: 12 }} tickLine={false} width={84} tickFormatter={(v: number) => fmt(v)} />
            {dd.max && <ReferenceArea x1={dd.max.from ?? data[0]!.date} x2={dd.max.to} fill="#f87171" fillOpacity={0.08} stroke="none" ifOverflow="extendDomain" />}
            <ReferenceLine y={0} stroke="#52525b" />
            <Tooltip
              contentStyle={{ background: '#18181b', border: '1px solid #3f3f46', borderRadius: 8, color: '#f4f4f5' }}
              labelStyle={{ color: '#d4d4d8' }}
              labelFormatter={(d) => formatDate(String(d))}
              formatter={(v, name) => [fmt(Number(v), true), name === 'cumulative' ? 'Cumulative' : 'Day']}
            />
            <Area type="linear" dataKey="cumulative" stroke={color} strokeWidth={2} fill="url(#pfill)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* BT-72 */}
      <p className="mt-2 text-xs tabular-nums text-zinc-400" data-testid="drawdown">
        {dd.max ? (
          <>
            Worst drop: <span className="text-red-400" data-testid="drawdown-max">{fmt(-dd.max.amount / scale, true)}</span> ({span(dd.max.from)} → {span(dd.max.to)}) ·{' '}
          </>
        ) : (
          'No drop from a peak yet · '
        )}
        <span data-testid="drawdown-now">{dd.current > 0 ? `Now: ${fmt(dd.current / scale)} under the peak` : 'Now: at a new high'}</span>
      </p>
    </>
  );
}
