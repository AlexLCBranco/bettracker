'use client';

// BT-308: the Stats tab of the Missions page: the plus/minus of every mission, each system, tier and book, and the graph.
// Every figure is src/lib/missionStats.ts's; the table looks and the chart's are the PP stats'.

import { useMemo, type ReactNode } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from './AppProvider';
import { useMissionTurn } from './useNow';
import { DateField } from './DateField';
import { MissionBonusLine } from './MissionBonus';
import { MONEY_TEXT } from './moneyStyle';
import { AXIS, COLORS, HitTable, TOOLTIP } from './pp/PPStats';
import { useView } from './useView';
import { formatDate, formatShortDate, parseDateInput, todayISO } from '@/lib/dates';
import { PICK_TIERS, TIER_LABEL } from '@/lib/missionBuild';
import { bestAndWorst, missionBooks, missionLostByOne, missionPoints, missionRuns, missionsBetween, missionTiers, missionTotal, orderRows, systemStats, type FigureKey, type MissionFigures, type MissionPoint } from '@/lib/missionStats';
import { formatMoney } from '@/lib/money';
import { MONEY, type Money } from '@/lib/types';

const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-100');

/** One amount per kind of money, never added up; `signed`: a plus/minus, coloured. Null = "-". */
function Amounts({ of, signed = false }: { of: Partial<Record<Money, number>> | null; signed?: boolean }) {
  if (!of) return <span className="text-zinc-500">-</span>;
  const some = MONEY.filter((m) => of[m]);
  return (some.length ? some : (['real'] as const)).map((m) => (
    <span key={m} className={`block whitespace-nowrap ${signed ? tone(of[m] ?? 0) : MONEY_TEXT[m]}`}>
      {formatMoney(of[m] ?? 0, m, signed)}
    </span>
  ));
}

function Box({ label, sign, title, testId, children }: { label: string; sign?: string; title: string; testId: string; children: ReactNode }) {
  return (
    <div className="relative min-w-44 rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2" title={title} data-testid={testId}>
      {sign && (
        <span aria-hidden className="absolute -left-5 top-1/2 w-5 -translate-y-1/2 text-center text-lg text-zinc-500">
          {sign}
        </span>
      )}
      <span className="block text-[10px] font-medium uppercase tracking-wide text-zinc-500">{label}</span>
      <span className="mt-1 block text-2xl font-bold tabular-nums leading-tight">{children}</span>
    </div>
  );
}

interface Column {
  key: FigureKey;
  label: string;
  title: string;
  cell(r: MissionFigures): ReactNode;
}
const claimed: Column = { key: 'claimed', label: 'Claimed', title: 'Of those, how many were claimed', cell: (r) => r.claimed };
const PAID = "What the bonuses claimed paid in real money: the bonus PPs of the PP batch each one was played on, once all are settled. A reward in real money is itself.";
const paid: Column = {
  key: 'paid',
  label: 'Bonus paid',
  title: PAID,
  cell: (r) => (
    <>
      <Amounts of={r.paid} signed />
      {r.unplayed > 0 && <span className="block whitespace-nowrap text-[11px] font-normal text-zinc-500">{formatMoney(r.unplayed, 'bonus')} not yet played</span>}
      {r.unplayedHypo > 0 && <span className="block whitespace-nowrap text-[11px] font-normal text-zinc-500">{formatMoney(r.unplayedHypo, 'hypothetical')} bonus not yet played</span>}
    </>
  ),
};
const plus: Column = { key: 'plus', label: 'With the bonus', title: "The bets' net plus what the bonuses paid", cell: (r) => <Amounts of={r.plus} signed /> };
const SYSTEM_COLUMNS: Column[] = [
  { key: 'missions', label: 'Used', title: 'Missions that used it', cell: (r) => r.missions },
  claimed,
  { key: 'expired', label: 'Expired', title: 'Of those, how many ended without the target', cell: (r) => r.expired },
  { key: 'bets', label: 'Bets', title: 'Bets made, void ones left out', cell: (r) => (r.pending ? `${r.bets} (${r.pending} pending)` : r.bets) },
  { key: 'won', label: 'Won', title: 'Bets that won', cell: (r) => r.won },
  { key: 'staked', label: 'Staked', title: 'What was put on them, pending ones too', cell: (r) => <Amounts of={r.staked} /> },
  { key: 'net', label: "Bets' net", title: 'What the settled bets made', cell: (r) => <Amounts of={r.net} signed /> },
  { key: 'bonus', label: 'Bonus claimed', title: 'A mission that used two systems is on both lines, its bonus shared by what was staked on each', cell: (r) => <Amounts of={r.bonus} /> },
  paid,
  plus,
];
const BOOK_COLUMNS: Column[] = [
  { key: 'missions', label: 'Missions', title: 'Missions at this book', cell: (r) => r.missions },
  claimed,
  { key: 'bonus', label: 'Bonus claimed', title: 'The rewards claimed', cell: (r) => <Amounts of={r.bonus} /> },
  paid,
  plus,
];

type Row = MissionFigures & { key: string; label: string };
interface Order {
  key: FigureKey;
  desc: boolean;
}

/** A click on a heading orders by it, the largest first; again: the smallest first. */
function MoneyTable<R extends Row>({ rows, first, columns, view, mark, testId }: { rows: R[]; first: string; columns: Column[]; view: string; mark?: (r: R) => ReactNode; testId: string }) {
  const [order, setOrder] = useView<Order>(view, { key: 'plus', desc: true });
  return (
    <div className="overflow-x-auto">
      <table className="mission-table w-full text-sm" data-testid={testId}>
        <thead>
          <tr className="text-left text-[11px] text-zinc-500">
            <th className="px-2 py-1.5 font-medium">{first}</th>
            {columns.map((c) => (
              <th key={c.key} className="px-2 py-1.5 text-right font-medium" title={c.title} data-col={c.key} aria-sort={order.key !== c.key ? undefined : order.desc ? 'descending' : 'ascending'}>
                <button className={`hover:text-white ${order.key === c.key ? 'text-zinc-200' : ''}`} onClick={() => setOrder((o) => ({ key: c.key, desc: o.key !== c.key || !o.desc }))}>
                  {c.label}
                  {order.key === c.key && <span aria-hidden>{order.desc ? ' ↓' : ' ↑'}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {orderRows(rows, order.key, order.desc).map((r) => (
            <tr key={r.key} className="border-t border-zinc-900 align-top" data-testid={`${testId}-row`} data-row={r.key}>
              <td className="px-2 py-1 text-zinc-200 [overflow-wrap:anywhere]">
                {r.label}
                {mark?.(r)}
              </td>
              {columns.map((c) => (
                <td key={c.key} className={`px-2 py-1 text-right tabular-nums text-zinc-300 ${c.key === 'plus' ? 'font-semibold' : ''}`} data-col={c.key}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Mark = ({ word, className }: { word: string; className: string }) => <span className={`ml-2 rounded px-1 text-[10px] font-bold uppercase leading-4 tracking-wide ${className}`}>{word}</span>;

export function MissionStats({ openCard }: { openCard(id: string): void }) {
  const { missions, allBets: bets, entries, batches } = useApp();
  const [from, setFrom] = useView('from', '');
  const [to, setTo] = useView('to', '');
  const today = todayISO();
  const turn = useMissionTurn(missions);
  const runs = useMemo(() => missionRuns(missionsBetween(missions, parseDateInput(from) ?? '', parseDateInput(to) ?? ''), bets, today, entries, missions, batches, turn), [missions, bets, today, entries, batches, from, to, turn]);
  const total = useMemo(() => missionTotal(runs), [runs]);
  const systems = useMemo(() => systemStats(runs), [runs]);
  const tiers = useMemo(() => missionTiers(runs, bets), [runs, bets]);
  const byOne = useMemo(() => missionLostByOne(runs, bets), [runs, bets]);
  const books = useMemo(() => missionBooks(runs), [runs]);
  const points = useMemo(() => missionPoints(runs, bets), [runs, bets]);
  const ends = bestAndWorst(systems);
  const bonuses = runs.filter((r) => r.play).reverse();
  return (
    <div className="space-y-3" data-testid="mission-stats">
      <section className="card space-y-3 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-semibold" data-testid="mission-stats-count">
            {total.missions} {total.missions === 1 ? 'mission' : 'missions'}
            <span className="text-sm font-normal text-zinc-500">
              {' '}
              · {total.claimed} claimed · {total.expired} expired
            </span>
          </h2>
          <div className="flex items-end gap-2" title="Missions that started between these dates">
            <label className="flex w-32 flex-col gap-0.5">
              <span className="text-[11px] text-zinc-500">Started from</span>
              <DateField value={from} onChange={(v) => setFrom(v, 'typing:from')} aria-label="Stats from" />
            </label>
            <label className="flex w-32 flex-col gap-0.5">
              <span className="text-[11px] text-zinc-500">To</span>
              <DateField value={to} onChange={(v) => setTo(v, 'typing:to')} aria-label="Stats to" />
            </label>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Box label="Bets' net" title="What the settled bets of these missions made. A bet that counts for two missions is added once." testId="mission-total-net">
            <Amounts of={total.net} signed />
          </Box>
          <Box label="Bonus paid" sign="+" title={PAID} testId="mission-total-paid">
            <Amounts of={total.paid} signed />
          </Box>
          <Box label="Plus/minus with the bonus" sign="=" title="The bets' net plus what the bonuses paid" testId="mission-total-plus">
            <Amounts of={total.plus} signed />
          </Box>
          {/* in no sum */}
          {(total.unplayed > 0 || total.unplayedHypo > 0) && (
            <Box label="Bonus not yet played" title="Bonuses claimed that are on no PP batch or bet, or on one still running: in no sum" testId="mission-total-unplayed">
              <Amounts of={{ bonus: total.unplayed, hypothetical: total.unplayedHypo }} />
            </Box>
          )}
        </div>
      </section>
      {runs.length === 0 ? (
        <section className="card">
          <p className="py-10 text-center text-sm text-zinc-500">{missions.length ? 'No mission started in these dates.' : 'No missions yet.'}</p>
        </section>
      ) : (
        <>
          <section className="card p-3">
            <h2 className="mb-2 text-sm font-semibold">Per system</h2>
            <MoneyTable
              rows={systems}
              first="System"
              columns={SYSTEM_COLUMNS}
              view="systems-order"
              testId="mission-systems"
              mark={(r) => (r.key === ends?.best ? <Mark word="Best" className="bg-emerald-400/20 text-emerald-200" /> : r.key === ends?.worst ? <Mark word="Worst" className="bg-red-400/20 text-red-200" /> : null)}
            />
          </section>
          <section className="card p-3">
            <h2 className="mb-2 text-sm font-semibold">
              Mission by mission <span className="font-normal text-zinc-500">· click a point to open its card</span>
            </h2>
            <Charts points={points} openCard={openCard} />
          </section>
          {bonuses.length > 0 && (
            <section className="card p-3">
              <h2 className="mb-2 text-sm font-semibold">Bonuses claimed</h2>
              <ul className="space-y-2 text-sm">
                {bonuses.map(({ mission: m }) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1" data-testid="mission-bonuses-row">
                    <span className="min-w-0 text-zinc-200 [overflow-wrap:anywhere]">
                      {m.book}: {m.task}
                    </span>
                    <MissionBonusLine mission={m} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <section className="card p-3">
              <h2 className="mb-2 text-sm font-semibold">Per tier</h2>
              <HitTable rows={tiers} first="Tier" testId="mission-tiers" />
            </section>
            <section className="card p-3" data-testid="mission-lost-by-one">
              <h2 className="mb-2 text-sm font-semibold">Lost by one</h2>
              {byOne.length === 0 ? (
                <p className="text-sm text-zinc-500">No combination has lost by one pick (yet).</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {byOne.map((x) => (
                    <li key={x.key} className="[overflow-wrap:anywhere]" data-testid="mission-lost-by-one-row">
                      <b className="text-red-300">{x.name}</b> killed <b>{x.count}</b>
                      <span className="text-zinc-500">
                        {' '}
                        · {x.mission.book}: {x.mission.task}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          <section className="card p-3">
            <h2 className="mb-2 text-sm font-semibold">Per book</h2>
            <MoneyTable rows={books} first="Book" columns={BOOK_COLUMNS} view="books-order" testId="mission-books" />
          </section>
        </>
      )}
    </div>
  );
}

function Charts({ points, openCard }: { points: MissionPoint[]; openCard(id: string): void }) {
  const percent = (rate: number | null) => (rate == null ? null : Math.round(rate * 1000) / 10);
  const data = points.map((p) => ({ id: p.id, ...Object.fromEntries(PICK_TIERS.map((t) => [t, percent(p.rates[t])])), ...p.running }));
  const at = new Map(points.map((p) => [p.id, p]));
  const rated = points.some((p) => PICK_TIERS.some((t) => p.rates[t] != null));
  const play = points.some((p) => p.running.hypothetical);
  const chart = {
    data,
    syncId: 'missions',
    margin: { top: 8, right: 12, bottom: 4, left: 0 },
    className: 'cursor-pointer',
    // the point nearest the pointer: the one the tooltip names
    onClick: (s: { activeLabel?: string | number }) => {
      if (s.activeLabel != null) openCard(String(s.activeLabel));
    },
  };
  const nameOf = (id: unknown) => {
    const p = at.get(String(id));
    return p ? `${p.name} · ${formatDate(p.date)}` : '';
  };
  const axis = { stroke: AXIS, tick: { fill: AXIS, fontSize: 11 }, tickLine: false };
  const grid = <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />;
  // by mission, not by day: two can start on the same one
  const x = <XAxis {...axis} dataKey="id" tickFormatter={(id: string) => formatShortDate(at.get(id)?.date ?? '')} />;
  return (
    <div className="space-y-3">
      <div>
        <h3 className="mb-1 text-sm text-zinc-300">Hit rate per tier</h3>
        {rated ? (
          <div className="h-56" data-testid="mission-tier-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart {...chart}>
                {grid}
                {x}
                <YAxis {...axis} width={64} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
                <Tooltip contentStyle={TOOLTIP} labelFormatter={nameOf} formatter={(v, name) => [v == null ? '-' : `${v}%`, String(name)]} />
                <Legend wrapperStyle={{ fontSize: 12, color: AXIS }} />
                {PICK_TIERS.map((t, i) => (
                  <Line key={t} type="linear" dataKey={t} name={TIER_LABEL[t]} stroke={COLORS[i]} strokeWidth={2} dot={{ r: 3 }} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-6 text-center text-sm text-zinc-500">Settle some picks made with “Build” to see it.</p>
        )}
      </div>
      <div>
        <h3 className="mb-1 text-sm text-zinc-300">Net with the bonus, added up</h3>
        <div className="h-48" data-testid="mission-net-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart {...chart}>
              {grid}
              {x}
              <YAxis {...axis} width={64} />
              <Tooltip contentStyle={TOOLTIP} labelFormatter={nameOf} formatter={(v, name) => [formatMoney(Number(v), name === 'H$' ? 'hypothetical' : 'real', true), 'Net with the bonus']} />
              <Line type="linear" dataKey="real" name="R$" stroke="#fbbf24" strokeWidth={2} dot={{ r: 3 }} />
              {play && <Line type="linear" dataKey="hypothetical" name="H$" stroke="#a78bfa" strokeWidth={2} dot={{ r: 3 }} />}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
