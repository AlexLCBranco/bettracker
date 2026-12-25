'use client';

// BT-173: Analytics' "Banked wins" tab: how the wins banked ended up, by the odds they were banked at, and what the same
// bets would have made with the line somewhere else. The figures are src/lib/banking.ts.

import { useMemo } from 'react';
import { isSmallSample } from '@/lib/analytics';
import { bankingReport, type BankBlock, type BankRow, type LineRow } from '@/lib/banking';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { OnlyTag } from './OnlySituation';
import { SMALL_TITLE, SmallMark } from './SmallSample';

type Fmt = (n: number, signed?: boolean) => string;
const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');
const cell = 'whitespace-nowrap px-3 py-2 text-right tabular-nums';

const HEADS: [string, string][] = [
  ['Banked', 'Wins banked at these odds and rolled on, now over (a dutch is one, at its combined odds)'],
  ['Shot won', 'The rollover ended with a profit'],
  ['Lost later', 'A later bet lost it'],
  ['Conversion', 'Shot won / (shot won + lost later)'],
  ['Net', 'What these made as it happened'],
  ['If kept', 'What they would have made if each had been left as a plain win'],
  ['Banking', 'Net minus If kept: green when banking paid'],
];

export function BankedWins({ bets, fmt }: { bets: Bet[]; fmt: Fmt }) {
  const blocks = useMemo(() => bankingReport(bets), [bets]);
  return (
    <section className="card p-5" data-testid="banked-wins">
      <h2 className="font-semibold">
        Banked wins
        <OnlyTag />
      </h2>
      <p className="mb-4 text-sm text-zinc-400">What became of each win you rolled on, by the odds it was banked at. Only rollovers that are over count; ladders are not in it.</p>
      {blocks.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500" data-testid="banked-wins-empty">
          No banked wins in this period.
        </p>
      ) : (
        <div className="space-y-8">
          {blocks.map((b) => (
            <Block key={b.key} b={b} fmt={fmt} />
          ))}
        </div>
      )}
    </section>
  );
}

function Block({ b, fmt }: { b: BankBlock; fmt: Fmt }) {
  const apart = [b.waiting && `${b.waiting} still waiting`, b.playing && `${b.playing} with the next bet still open`].filter(Boolean).join(' · ');
  return (
    <div data-testid="bank-block">
      <h3 className="mb-2 text-sm font-semibold text-white">
        <span data-testid="bank-sport">{b.label}</span>
        {apart && (
          <span className="ml-2 text-xs font-normal text-zinc-500" title="In none of the figures below" data-testid="bank-waiting">
            {apart}
          </span>
        )}
      </h3>
      <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" aria-label={`Banked wins: ${b.label}`}>
            <thead>
              <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                <th className="py-2 pr-3 font-medium">Banked at</th>
                {HEADS.map(([h, title]) => (
                  <th key={h} className="px-3 py-2 text-right font-medium" title={title}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((r) => (
                <RangeRow key={r.key} r={r} fmt={fmt} />
              ))}
              <RangeRow r={b.total} fmt={fmt} total />
            </tbody>
          </table>
        </div>
        <table className="w-full text-sm" aria-label={`Where the line sits: ${b.label}`}>
          <thead>
            <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
              <th className="py-2 pr-3 font-medium">Where the line sits</th>
              <th className="py-2 pl-3 text-right font-medium" title="The same bets: a win at or over the line kept as a win, one under it rolled as it really was">
                Net of the same bets
              </th>
            </tr>
          </thead>
          <tbody>
            {b.lines.map((l) => (
              <LineLine key={l.line} l={l} fmt={fmt} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RangeRow({ r, fmt, total }: { r: BankRow; fmt: Fmt; total?: boolean }) {
  const none = r.banked === 0;
  // BT-65: a small sample keeps its numbers but not its colours
  const small = !none && isSmallSample({ wins: r.won, losses: r.lost });
  const colour = (n: number) => (none || small ? 'text-zinc-400' : tone(n));
  const money = (n: number) => (none ? '-' : fmt(n, true));
  return (
    <tr className={`border-b ${total ? 'border-zinc-800 font-semibold' : 'border-zinc-900'} ${none || small ? 'opacity-60' : ''}`} title={small ? SMALL_TITLE : undefined} data-testid="bank-row" data-small={small || undefined}>
      <td className="whitespace-nowrap py-2 pr-3 text-zinc-100">{r.label}</td>
      <td className={cell} data-testid="bank-count">
        {r.banked}
        {small && <SmallMark />}
      </td>
      <td className={cell}>{r.won}</td>
      <td className={cell}>{r.lost}</td>
      <td className={cell} data-testid="bank-conversion">{formatPercent(r.conversion)}</td>
      <td className={`${cell} ${colour(r.net)}`}>{money(r.net)}</td>
      <td className={`${cell} ${colour(r.kept)}`}>{money(r.kept)}</td>
      <td className={`${cell} ${colour(r.diff)}`} data-testid="bank-diff">{money(r.diff)}</td>
    </tr>
  );
}

function LineLine({ l, fmt }: { l: LineRow; fmt: Fmt }) {
  const x = l.notRolled;
  return (
    <tr className="border-b border-zinc-900" data-testid="line-row">
      <td className="whitespace-nowrap py-2 pr-3 align-top text-zinc-100">
        {l.line.toFixed(2)}
        {l.now && <span className="text-zinc-500"> (now)</span>}
      </td>
      {x ? (
        <td className="py-2 pl-3 text-right text-xs text-zinc-400">
          not known: {x.wins} {x.wins === 1 ? 'win' : 'wins'} at {x.from.toFixed(2)}–{x.to.toFixed(2)} {x.wins === 1 ? 'was' : 'were'} not rolled
          <span className="block text-zinc-500">
            bets at those odds won {formatPercent(x.winRate)} ({x.wins}W/{x.losses}L)
          </span>
        </td>
      ) : (
        <td className={`whitespace-nowrap py-2 pl-3 text-right tabular-nums ${tone(l.net!)}`}>{fmt(l.net!, true)}</td>
      )}
    </tr>
  );
}
