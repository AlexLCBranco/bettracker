'use client';

// BT-173: Analytics' "Banked wins" tab: how the wins banked ended up, by the odds they were banked at, and what the same
// bets would have made with the line somewhere else. BT-206: said in words, what the next bets needed, and each row opens
// its rollovers. The figures and the sentences are src/lib/banking.ts.

import { Fragment, useMemo } from 'react';
import { isSmallSample } from '@/lib/analytics';
import { bankingReport, bankVerdict, lineText, type BankBlock, type BankRow, type BankShot, type NextBet } from '@/lib/banking';
import { betLabel } from '@/lib/dutch';
import { dutchName } from '@/lib/dutchName';
import { formatOdds } from '@/lib/money';
import { formatPercent } from '@/lib/stats';
import { RESULT_LABEL, type Bet, type Money } from '@/lib/types';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { OnlyTag } from './OnlySituation';
import { SMALL_TITLE, SmallMark } from './SmallSample';
import { betsOfKey, useOpenRow } from './useOpenLadder';
import { useView } from './useView';

/** `money`: the money the amount is in, when it is not the page's own. */
type Fmt = (n: number, signed?: boolean, money?: Money) => string;
const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');
const cell = 'px-2 py-2 text-right tabular-nums';

const HEADS: [head: string, title: string, width: string][] = [
  ['Wins rolled on', 'Wins banked at these odds and rolled on, now over (a dutch is one, at its combined odds)', '5%'],
  ['Next bet won', 'The rollover ended with a profit', '5%'],
  ['Next bet lost', 'A next bet lost it', '5%'],
  ['Conversion', 'Next bet won / (won + lost): green at or above Needed, red under it', '7.5%'],
  ['Next bet avg odds', 'The odds the wins were rolled onto; with more than one bet after the first, those multiplied', '6%'],
  ['Needed', 'The win rate those odds need to break even: 1 / odds, averaged', '6%'],
  ['What you made', 'What these made as it happened', '9%'],
  ['If you had stopped', 'What they would have made if each had been left as a plain win', '9%'],
  ['Rolling paid / cost', 'What you made minus if you had stopped: green when rolling paid', '9%'],
  ['If you had stopped and still made the next bet with 1u', 'The first win kept, and the same next bets at their real odds and results with 1 unit on each', '11%'],
  ['That way: more or less than you made', 'If you had stopped and still made the next bet with 1u, minus what you made', '9.5%'],
];
const NO_UNIT = 'Not known: this money has no unit size yet';

export function BankedWins({ bets, per, fmt }: { bets: Bet[]; /** In units: what 1u is of the amounts. */ per?: number; fmt: Fmt }) {
  const { units } = useApp();
  const blocks = useMemo(() => bankingReport(bets, (m) => per ?? units.unitSizes[m] ?? null), [bets, per, units]);
  return (
    <section className="card p-5" data-testid="banked-wins">
      <CopyPicture what="Banked wins" />
      <h2 className="font-semibold">
        Banked wins
        <OnlyTag />
      </h2>
      <p className="mb-4 text-sm text-zinc-400">What became of each win you rolled on, by the odds it was banked at. Only rollovers that are over count; ladders are not in it. Click a row for its bets.</p>
      {blocks.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500" data-testid="banked-wins-empty">
          No banked wins in this period.
        </p>
      ) : (
        <div className="space-y-10">
          {blocks.map((b) => (
            <Block key={b.key} b={b} fmt={fmt} />
          ))}
        </div>
      )}
    </section>
  );
}

function Block({ b, fmt }: { b: BankBlock; fmt: Fmt }) {
  // BT-163: the rows opened are a step of ← →
  const [open, setOpen] = useView<string[]>('bank-open', []);
  const verdict = bankVerdict(b, fmt);
  const made = b.waitingMade.map((w) => fmt(w.made, true, w.money)).join(' and ');
  const apart = [b.waiting && `${b.waiting} still waiting: ${made} banked, still riding`, b.playing && `${b.playing} with the next bet still open`].filter(Boolean).join(' · ');
  return (
    <div data-testid="bank-block">
      <h3 className="text-sm font-semibold text-white">
        <span data-testid="bank-sport">{b.label}</span>
        {apart && (
          <span className="ml-2 text-xs font-normal text-zinc-500" title="In none of the figures below" data-testid="bank-waiting">
            {apart}
          </span>
        )}
      </h3>
      {verdict && (
        <p className={`mt-1 font-medium ${tone(b.total.diff)}`} data-testid="bank-verdict">
          {verdict}
        </p>
      )}
      <div className="mt-2 overflow-x-auto">
        <table className="bank-table w-full min-w-[1180px] table-fixed text-sm" aria-label={`Banked wins: ${b.label}`}>
          <colgroup>
            <col />
            {HEADS.map(([h, , width]) => (
              <col key={h} style={{ width }} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-zinc-800 text-left align-bottom text-xs text-zinc-400">
              <th className="py-2 pr-3 font-medium">Banked at</th>
              {HEADS.map(([h, title]) => (
                <th key={h} className="px-2 py-2 text-right font-medium" title={title}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r) => {
              const id = `${b.key}|${r.key}`;
              const on = r.banked > 0 && open.includes(id);
              return (
                <Fragment key={r.key}>
                  <RangeRow r={r} fmt={fmt} open={on} toggle={r.banked ? () => setOpen((was) => (was.includes(id) ? was.filter((x) => x !== id) : [...was, id])) : undefined} />
                  {on && r.shots.map((s) => <ShotLine key={s.rolloverId} s={s} fmt={fmt} />)}
                </Fragment>
              );
            })}
            <RangeRow r={b.total} fmt={fmt} total />
          </tbody>
        </table>
      </div>
      <div className="mt-4 max-w-2xl rounded-md border border-zinc-800 px-4 py-3 text-sm" data-testid="bank-lines">
        <h4 className="font-medium text-zinc-200" title="The same bets: a win at or over the line kept as a win, one under it rolled as it really was">
          What if the line were somewhere else?
        </h4>
        <ul className="mt-1.5 space-y-1.5 tabular-nums text-zinc-300">
          {b.lines.map((l) => {
            const { text, record } = lineText(l, b.total.net, fmt);
            return (
              <li key={l.line} className={l.now ? 'font-semibold text-white' : ''} data-testid="line-row">
                {text}
                {record && <span className="block text-xs text-zinc-500">{record}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function RangeRow({ r, fmt, total, open, toggle }: { r: BankRow; fmt: Fmt; total?: boolean; open?: boolean; toggle?(): void }) {
  const none = r.banked === 0;
  // BT-65: a small sample keeps its numbers but not its colours
  const small = !none && isSmallSample({ wins: r.won, losses: r.lost });
  const colour = (n: number) => (none || small ? 'text-zinc-400' : tone(n));
  const amount = (n: number | null, testId?: string) => (
    <td className={`${cell} ${colour(n ?? 0)}`} title={!none && n == null ? NO_UNIT : undefined} data-testid={testId}>
      {none ? '-' : n == null ? 'no unit size' : fmt(n, true)}
    </td>
  );
  // judged as shown, at one decimal
  const enough = r.conversion != null && r.needed != null ? Math.round(r.conversion * 1000) >= Math.round(r.needed * 1000) : null;
  return (
    <tr
      className={`border-b ${total ? 'border-zinc-800 font-semibold' : 'border-zinc-900'} ${none || small ? 'opacity-60' : ''} ${toggle ? 'cursor-pointer hover:bg-zinc-900' : ''}`}
      title={small ? SMALL_TITLE : undefined}
      onClick={toggle}
      data-testid="bank-row"
      data-small={small || undefined}
    >
      <td className="py-2 pr-3 text-zinc-100">
        {toggle ? (
          <button type="button" className="text-left hover:underline" aria-expanded={!!open} onClick={(e) => (e.stopPropagation(), toggle())} data-testid="bank-open">
            <span className="mr-1.5 inline-block w-3 text-zinc-500">{open ? '▾' : '▸'}</span>
            {r.label}
          </button>
        ) : (
          <span className={total ? '' : 'pl-[1.125rem]'}>{r.label}</span>
        )}
      </td>
      <td className={cell} data-testid="bank-count">
        {r.banked}
        {small && <SmallMark />}
      </td>
      <td className={cell}>{r.won}</td>
      <td className={cell}>{r.lost}</td>
      <td className={`${cell} ${enough == null || small ? '' : enough ? 'text-emerald-400' : 'text-red-400'}`} data-testid="bank-conversion">
        {formatPercent(r.conversion)}
      </td>
      <td className={cell} data-testid="bank-next-odds">{r.nextOdds == null ? '-' : formatOdds(r.nextOdds, 2)}</td>
      <td className={`${cell} text-zinc-300`} data-testid="bank-needed">{formatPercent(r.needed)}</td>
      {amount(r.net)}
      {amount(r.kept)}
      {amount(r.diff, 'bank-diff')}
      {amount(r.flat, 'bank-flat')}
      {amount(r.flatDiff, 'bank-flat-diff')}
    </tr>
  );
}

const SAID: Record<NextBet['result'], string> = { ...RESULT_LABEL, even: 'Even' };
const resultTone = (r: NextBet['result']) => (r === 'won' || r === 'half-won' ? 'text-emerald-400' : r === 'lost' || r === 'half-lost' ? 'text-red-400' : 'text-zinc-400');

/** One rollover under its row, its figures in the row's own columns; what it was rolled onto takes the counts' place. */
function ShotLine({ s, fmt }: { s: BankShot; fmt: Fmt }) {
  const { bets: all, names, dutchNotes } = useApp();
  const openRow = useOpenRow();
  const nameOf = (of: Bet[]) => {
    const b = of[0]!;
    return of.length > 1 ? `${dutchName(dutchNotes[b.dutchId!], of, names)} (dutch)` : b.betText || betLabel(b);
  };
  const key = `rollover:${s.rolloverId}`;
  const amount = (n: number | null) => (
    <td className={`${cell} ${tone(n ?? 0)}`} title={n == null ? NO_UNIT : undefined}>
      {n == null ? 'no unit size' : fmt(n, true)}
    </td>
  );
  return (
    <tr className="border-b border-zinc-900 bg-zinc-900/40 align-top text-xs" data-testid="bank-shot" data-state={s.state}>
      <td className="py-2 pl-5 pr-3 [overflow-wrap:anywhere]">
        <button type="button" className="text-left text-zinc-100 hover:underline" title="Open it on the Bets page" onClick={() => openRow(key, betsOfKey(key, all))} data-testid="bank-shot-open">
          {nameOf(s.first)}
        </button>{' '}
        <span className="whitespace-nowrap tabular-nums text-zinc-500">@{formatOdds(s.odds, 2)}</span>
      </td>
      <td colSpan={4} className="px-2 py-2 [overflow-wrap:anywhere]" data-testid="bank-shot-next">
        {s.next.map((n) => (
          <span key={n.bets[0]!.id} className="block text-zinc-300">
            <span className="text-zinc-500">→</span> {nameOf(n.bets)} <span className="whitespace-nowrap tabular-nums text-zinc-500">@{formatOdds(n.odds, 2)}</span> <span className={`whitespace-nowrap font-medium ${resultTone(n.result)}`}>{SAID[n.result]}</span>
          </span>
        ))}
      </td>
      <td className={cell}>{s.nextOdds == null ? '-' : formatOdds(s.nextOdds, 2)}</td>
      <td className={`${cell} text-zinc-300`}>{s.nextOdds == null ? '-' : formatPercent(1 / s.nextOdds)}</td>
      {amount(s.net)}
      {amount(s.kept)}
      {amount(s.diff)}
      {amount(s.flat)}
      {amount(s.flatDiff)}
    </tr>
  );
}
