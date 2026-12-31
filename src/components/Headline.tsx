'use client';

// BT-55: the Bets page's headline tiles: Net (with a sparkline and the small figures under it), Bankroll, Open. BT-193: the net's figures are boxes. BT-225: they read as one sum.

import Link from 'next/link';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { inLadders } from '@/lib/ladderLog';
import { ladderBox, otherParts, sparkPath, type HeadlineGroup } from '@/lib/headline';
import type { NumberedKind } from '@/lib/countNumbers';
import type { CountedKind } from '@/lib/dutch';
import { formatMoney } from '@/lib/money';
import { formatPercent } from '@/lib/stats';
import { formatUnits } from '@/lib/units';
import { OnlyTag } from './OnlySituation';
import { useApp } from './AppProvider';
import { LadderEnds } from './LadderEnds';
import { BankrollBar, HeadlineUnitSize, useBankrollSet } from './Bankroll';
import { MONEY_TEXT } from './moneyStyle';
import { segmentText, type Segment } from '@/lib/bestWorst';

const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-100');
const fmtOf = (g: Pick<HeadlineGroup, 'units' | 'money'>) => (n: number, signed = false) => (g.units ? formatUnits(n, signed) : formatMoney(n, g.money, signed));

export function Tile({ label, children, testId, className = '', right }: { label: string; children: ReactNode; testId: string; className?: string; right?: ReactNode }) {
  return (
    <section className={`rounded-lg border border-zinc-800 bg-zinc-950 px-4 py-3 ${className}`} data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">{label}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const last = values.at(-1)!;
  return (
    <svg viewBox="0 0 120 32" className="ml-auto h-6 w-[5.6rem] shrink-0" aria-hidden data-testid="net-spark">
      <path d={sparkPath(values, 120, 32)} fill="none" stroke={last >= 0 ? '#34d399' : '#f87171'} strokeWidth={1.5} />
    </svg>
  );
}

/**
 * "14W / 10L · 7 pending", three buttons. The wins and the losses each filter the page to the bets they counted (again
 * to take the filter off). The pending count opens the bets settled as neither a win nor a loss (void, cash-out, half
 * results, a dutch that broke even), by name; each name filters the same way.
 */
function WinLoss({ s, testId, other, numbering }: { s: HeadlineGroup['summary']; testId?: string; other?: OtherPick; numbering?: Numbering | null }) {
  const [open, setOpen] = useState(false);
  const rest = otherParts(s.other);
  const pick = (k: CountedKind, text: string) => (
    <button
      type="button"
      className={`hover:text-zinc-200 hover:underline ${other?.picked === k ? 'font-semibold text-amber-300' : ''}`}
      aria-pressed={other?.picked === k}
      title={other?.picked === k ? 'Show every bet again' : 'Show only these bets'}
      onClick={() => other?.pick(k)}
    >
      {text}
    </button>
  );
  const pending = `${s.pendingCount} pending`;
  return (
    <span className="text-zinc-500">
      <span data-testid={testId}>
        {pick('won', `${s.wins}W`)}
        {' / '}
        {pick('lost', `${s.losses}L`)}
        {(s.pendingCount > 0 || rest.length > 0) && ' · '}
        {rest.length > 0 ? (
          <button
            type="button"
            className="underline decoration-zinc-700 decoration-dotted underline-offset-2 hover:text-zinc-200"
            aria-expanded={open}
            title={open ? 'Hide the bets that are neither a win nor a loss' : 'Show the bets settled as neither a win nor a loss (void, cash-out, half results, a dutch that broke even)'}
            onClick={() => setOpen((o) => !o)}
          >
            {pending}
          </button>
        ) : (
          s.pendingCount > 0 && pending
        )}
      </span>
      {open && rest.length > 0 && (
        <>
          {' · '}
          <span data-testid={testId && `${testId}-other`}>
            {rest.map((p, i) => (
              <span key={p.key}>
                {i > 0 && ' · '}
                {pick(p.key, p.text)}
              </span>
            ))}
          </span>
        </>
      )}
      {numbering && <NumberSwitch {...numbering} className="ml-2" />}
    </span>
  );
}

/** BT-284: "Number them", there only while the wins or the losses are picked. */
export interface Numbering {
  on: boolean;
  set(on: boolean): void;
}
export function NumberSwitch({ on, set, className = '' }: Numbering & { className?: string }) {
  return (
    <label className={`inline-flex h-4 items-center gap-1 whitespace-nowrap align-bottom text-xs text-zinc-300 ${className}`} title="Put #1, #2, #3… on each bet this record counted, oldest first: the last number is the record's" data-testid="number-them">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
      Number them
    </label>
  );
}

const BOX = 'block min-w-0 rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2';
const BOX_LABEL = 'block text-[10px] font-medium uppercase tracking-wide text-zinc-500';
const BOX_VALUE = 'mt-1.5 block text-2xl font-bold tabular-nums leading-none [overflow-wrap:anywhere]';
const BOX_MONEY = 'text-sm font-semibold tabular-nums leading-none [overflow-wrap:anywhere]';

/**
 * The money in ladders (BT-225: a line under Open, never added to Net), whatever the period or the filters; nothing with
 * none. `open`: the Open amount over it. "of which" is said only while that amount can hold it: a period or a filter can
 * leave a ladder's bet out of Open, and a won rung waiting for the next one is in no pending bet.
 */
function InLadders({ g, open }: { g: Pick<HeadlineGroup, 'money' | 'units'>; open?: number }) {
  const { bets, waitingLadders, units } = useApp();
  const { ladders, amounts } = useMemo(() => inLadders(bets, waitingLadders, g.money), [bets, waitingLadders, g.money]);
  if (!amounts.length) return null;
  const shown = amounts.map(({ money, amount }) => {
    const unit = g.units ? units.unitSizes[money] : null;
    return { money, value: unit ? amount / unit : amount, text: unit ? formatUnits(amount / unit) : formatMoney(amount, money), inMoney: formatMoney(amount, money) };
  });
  const within = open != null && shown.reduce((n, a) => n + a.value, 0) <= open + 0.005;
  return (
    <Link
      href="/ladders"
      className="mt-1.5 block text-xs text-zinc-400 hover:text-zinc-200 hover:underline"
      title={`${shown.map((a) => a.inMoney).join(' and ')} in ${ladders} ${ladders === 1 ? 'ladder' : 'ladders'}, whatever the period and the filters: it is not in Settled until a ladder is over. Click to open them.`}
      data-testid="in-ladders"
    >
      {within ? 'of which in ladders ' : 'in ladders '}
      {shown.map((a, i) => (
        <span key={a.money}>
          {i > 0 && ' · '}
          <b className={`whitespace-nowrap font-semibold tabular-nums ${MONEY_TEXT[a.money] || 'text-zinc-200'}`}>{a.text}</b>
        </span>
      ))}
    </Link>
  );
}

/** BT-225: the "+" or "=" before a box, in the space between two boxes. */
const Sign = ({ children }: { children: string }) => (
  <span className="absolute -left-5 top-1/2 w-5 -translate-y-1/2 text-center text-base font-semibold leading-none text-zinc-400" data-testid="net-sign">
    {children}
  </span>
);

/** BT-240: the fourth box: the ladders' money, whatever the period or the filters. A thing of its own: no sign, in no sum. BT-273: the ladders that are over are not said here. */
function LadderAliveBox({ g }: { g: Pick<HeadlineGroup, 'money' | 'units'> }) {
  const { bets, waitingLadders, units } = useApp();
  const box = useMemo(() => ladderBox(inLadders(bets, waitingLadders, g.money), (m) => (g.units ? units.unitSizes[m] : null)), [bets, waitingLadders, g.money, g.units, units]);
  const [first, ...rest] = box.figures;
  const color = (m: keyof typeof MONEY_TEXT) => MONEY_TEXT[m] || 'text-zinc-100';
  return (
    <Link href="/ladders" className={`${BOX} hover:border-zinc-600`} title={first ? 'What rides on your ladders now, whatever the period and the filters. It is in none of the other boxes. Click to open them.' : 'No ladder is being played. Click to open the Ladders page.'} data-testid="net-ladder">
      <span className={BOX_LABEL}>{first ? box.label : 'Ladder'}</span>
      {first ? (
        <>
          <span className={`${BOX_VALUE} ${color(first.money)}`}>{first.text}</span>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            {first.inMoney && <span className={`${BOX_MONEY} ${color(first.money)} opacity-70`}>{first.inMoney}</span>}
            {rest.map((f) => (
              <span key={f.money} className={`${BOX_MONEY} ${color(f.money)}`}>
                {f.text}
                {f.inMoney && <span className="opacity-70"> {f.inMoney}</span>}
              </span>
            ))}
            {box.count && <span className="text-xs leading-none text-zinc-400">{box.count}</span>}
          </div>
        </>
      ) : (
        <span className="mt-2 block text-sm text-zinc-500">{box.label}</span>
      )}
    </Link>
  );
}

type NetGroupOf = Pick<HeadlineGroup, 'money' | 'units' | 'curve' | 'boxes'>;

/**
 * BT-193: the Net header of the Bets and Analytics pages, one meaning per box: the net, what the banked wins waiting
 * have made, and the two added up, drawn as the sum they are (BT-225); then, in no sum, the ladders' money (BT-240). `id`: the test id of the net's figure. `children`: under the net.
 */
function NetBoxesRow({ g, id, children }: { g: NetGroupOf; id: string; children?: ReactNode }) {
  const { settled, banked, asWins } = g.boxes;
  const one = banked?.count === 1;
  const wins = one ? 'the banked win' : `the ${banked?.count} banked wins`;
  const value = (n: number) => (g.units ? formatUnits(n, true) : formatMoney(n, g.money, true));
  const under = (n: number | null, color: string, testId?: string) =>
    n != null && (
      <span className={`${BOX_MONEY} ${color} opacity-70`} data-testid={testId}>
        {formatMoney(n, g.money, true)}
      </span>
    );
  return (
    <div className="grid max-w-5xl auto-rows-fr grid-cols-[repeat(auto-fill,minmax(min(12.5rem,100%),1fr))] min-[1815px]:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] half:grid-cols-4 slim:grid-cols-2 gap-x-5 gap-y-2" data-testid="net-boxes">
      <div className={BOX} title="The net of the settled bets in this period" data-testid="net-settled">
        <span className={BOX_LABEL}>Settled</span>
        <span className={`${BOX_VALUE} ${tone(settled.value)}`} data-testid={`${id}-value`}>
          {value(settled.value)}
        </span>
        <div className="mt-1.5 flex flex-wrap items-start justify-between gap-x-2">
          {under(settled.money, tone(settled.value), `${id}-money`)}
          <Spark values={g.curve} />
        </div>
        {children}
      </div>
      {banked && (
        <div className={`${BOX} relative`} title={`What ${wins} still waiting for a next bet ${one ? 'has' : 'have'} made so far. Settled has none of it yet.`} data-testid="net-banked">
          <Sign>+</Sign>
          <span className={BOX_LABEL}>Banked, still riding</span>
          <span className={`${BOX_VALUE} text-sky-300`}>{value(banked.value)}</span>
          <div className="mt-1.5 flex">{under(banked.money, 'text-sky-300')}</div>
        </div>
      )}
      {asWins && (
        <div className={`${BOX} relative`} title={`Settled plus Banked: the net if ${wins} still waiting for a next bet simply counted as won.`} data-testid="stat-banked-as-wins">
          <Sign>=</Sign>
          <span className={BOX_LABEL}>If banked count as wins</span>
          <span className={`${BOX_VALUE} ${tone(asWins.value)}`}>{value(asWins.value)}</span>
          <div className="mt-1.5 flex">{under(asWins.money, tone(asWins.value))}</div>
        </div>
      )}
      <LadderAliveBox g={g} />
    </div>
  );
}

/** One money group's Net: its boxes, then ROI, win rate, wagered and bonus as small text. */
function NetGroup({ g, many, other, numbering }: { g: HeadlineGroup; many: boolean; other?: OtherPick; numbering?: Numbering | null }) {
  const s = g.summary;
  const fmt = fmtOf(g);
  return (
    <div className="min-w-0" data-testid={`stat-net-${g.money}`}>
      <NetBoxesRow g={g} id={many ? `stat-net-${g.money}` : 'stat-net'} />
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-zinc-400">
        <span data-testid={many ? undefined : 'stat-roi'}>
          ROI{' '}
          <b className={`font-semibold tabular-nums ${tone(s.roi ?? 0)}`} data-testid={many ? undefined : 'stat-roi-value'}>
            {formatPercent(s.roi, true)}
          </b>
        </span>
        <span data-testid={many ? undefined : 'stat-winrate'}>
          Win{' '}
          <b className="font-semibold tabular-nums text-zinc-200" data-testid={many ? undefined : 'stat-winrate-value'}>
            {formatPercent(s.winRate)}
          </b>{' '}
          <WinLoss s={s} testId={many ? undefined : 'stat-record'} other={other} numbering={numbering} />
          <LadderEnds ends={g.ends} lead=" · " />
        </span>
        <span data-testid={many ? undefined : 'stat-wagered-line'}>
          Wagered{' '}
          <b className="font-semibold tabular-nums text-zinc-200" data-testid={many ? undefined : 'stat-wagered-value'}>
            {fmt(s.totalWagered)}
          </b>
          {g.moneySummary && <span className="text-zinc-500"> · {formatMoney(g.moneySummary.totalWagered, g.money)}</span>}
        </span>
        {/* BT-33: bonus spent and the real money it turned into, as short labels */}
        {(s.bonusSpent > 0 || s.bonusPending > 0) && (
          <span className="text-amber-300/90" data-testid="stat-bonus" title="Bonus spent on settled bets · real money won from it · won / spent · bonus in pending bets">
            Bonus {formatMoney(s.bonusSpent, 'bonus')} · won {formatMoney(s.bonusWon, 'real')} · {formatPercent(s.bonusConverted)}
            {s.bonusPending > 0 && ` · ${formatMoney(s.bonusPending, 'bonus')} pend.`}
          </span>
        )}
      </div>
    </div>
  );
}

/** The record's name in use as a filter, and what a click on a name does (the same name again takes it off). */
export interface OtherPick {
  picked: CountedKind | '';
  pick(k: CountedKind): void;
}

export interface HeadlineProps {
  groups: HeadlineGroup[];
  /** Bets counted (a dutch once) and the bets in this money scope. */
  betCount: number;
  totalCount: number;
  /** Bets ready to settle (the Open tab's first group, BT-95). */
  toSettle: number;
  openSettle(): void;
  unitsView: boolean;
  /** In the Net tile's corner: BT-56's period switch. */
  period?: ReactNode;
  other?: OtherPick;
  /** BT-284: null while neither the wins nor the losses are picked. */
  numbering?: Numbering | null;
  /** BT-97: the summed swing, while "Show total swing" is on. */
  swing?: ReactNode;
}

/** From 1815px the right panel stands beside the tiles (BT-219): Net takes more of what is left, so its boxes stay on one line. */
export function Headline({ groups, betCount, totalCount, toSettle, openSettle, unitsView, period, other, numbering, swing }: HeadlineProps) {
  const many = groups.length > 1;
  const allUnits = groups.every((g) => g.units);
  const bankroll = useBankrollSet();
  const pending = groups.reduce((n, g) => n + g.summary.pendingCount, 0);
  return (
    <div
      className="flex flex-wrap items-stretch gap-3"
      data-testid="stats"
      data-units={allUnits ? 'true' : undefined}
      title={unitsView && !allUnits ? 'Shown in money: some of these bets have no unit size, or money types are mixed' : undefined}
    >
      <Tile label="Net" testId="stat-net" className="min-w-[22rem] flex-[3] min-[1815px]:flex-[4] half:basis-full" right={period}>
        <div className="mt-1.5 space-y-3">
          {groups.map((g, i) => (
            <NetGroup key={g.money} g={g} many={many} other={other} numbering={i ? null : numbering} />
          ))}
        </div>
        <p className="mt-1 text-[11px] text-zinc-500" data-testid="stat-wagered">
          {betCount} of {totalCount} {totalCount === 1 ? 'bet' : 'bets'}
          {swing && <> · {swing}</>}
        </p>
      </Tile>
      {bankroll && (
        <Tile label="Bankroll" testId="stat-bankroll" className="flex-1">
          <div className="mt-1">
            <BankrollBar tile />
          </div>
        </Tile>
      )}
      <Tile label="Open" testId="stat-pending" className="flex-1" right={<HeadlineUnitSize />}>
        <div className="mt-1 flex gap-6">
          {groups.map((g) => (
            <div key={g.money}>
              <span className="text-2xl font-bold tabular-nums leading-none text-zinc-100" data-testid={many ? `stat-open-${g.money}` : 'stat-open-amount'} title="Stake riding on pending bets (a shot at what it has grown to)">
                {fmtOf(g)(g.summary.pendingAmount)}
              </span>
              <InLadders g={g} open={g.summary.pendingAmount} />
            </div>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-400">
          <span data-testid="stat-pending-value">{pending}</span> pending ·{' '}
          <button className={`hover:underline ${toSettle > 0 ? 'font-semibold text-amber-300' : ''}`} onClick={openSettle} title="Open the Open tab: its first group is the bets ready to settle" data-testid="stat-to-settle">
            {toSettle} to settle
          </button>
        </p>
      </Tile>
    </div>
  );
}

/** BT-62: one money group's figures for the Analytics headline. */
export interface AnalyticsGroup {
  /** BT-251: how the period's ladders ended. */
  ends: HeadlineGroup['ends'];
  money: HeadlineGroup['money'];
  units: boolean;
  summary: HeadlineGroup['summary'];
  curve: number[];
  boxes: HeadlineGroup['boxes'];
  best: Segment | null;
  worst: Segment | null;
  /** BT-63: the same figures over the previous period; null on All or when that period has no settled bets. */
  previous?: HeadlineGroup['summary'] | null;
}

/** BT-284: the wins or the losses of one kind of money's record, clicked: the bets it counted open under it. */
export interface RecordPick {
  money: HeadlineGroup['money'];
  kind: NumberedKind;
}
export const recordFigure = (p: RecordPick) => `record|${p.money}|${p.kind}`;

/** BT-62: Analytics' headline: the Net boxes (BT-193), then ROI, Win rate, Bets, then the best and worst segment. */
export function AnalyticsHeadline({ groups, picked, pick, vs }: { groups: AnalyticsGroup[]; picked: RecordPick | null; pick(p: RecordPick | null): void; vs?: (g: AnalyticsGroup, k: 'net' | 'roi' | 'winRate' | 'bets') => ReactNode }) {
  const many = groups.length > 1;
  const id = (base: string, g: AnalyticsGroup) => (many ? `${base}-${g.money}-value` : `${base}-value`);
  const each = (render: (g: AnalyticsGroup, fmt: ReturnType<typeof fmtOf>) => ReactNode) => (
    <div className={`mt-1 flex ${many ? 'gap-6' : ''}`}>
      {groups.map((g) => (
        <div key={g.money} className="min-w-0">
          {render(g, fmtOf(g))}
        </div>
      ))}
    </div>
  );
  const big = 'text-2xl font-bold tabular-nums leading-none';
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5" data-testid="analytics-headline">
      <Tile label="Net" right={<OnlyTag />} testId="an-net" className="col-span-full">
        <div className="mt-1.5 space-y-3">
          {groups.map((g) => (
            <NetBoxesRow key={g.money} g={g} id={many ? `an-net-${g.money}` : 'an-net'}>
              {vs?.(g, 'net')}
            </NetBoxesRow>
          ))}
        </div>
      </Tile>
      <Tile label="ROI" right={<OnlyTag short />} testId="an-roi">
        {each((g) => (
          <>
            <span className={`${big} ${tone(g.summary.roi ?? 0)}`} data-testid={id('an-roi', g)}>
              {formatPercent(g.summary.roi, true)}
            </span>
            {vs?.(g, 'roi')}
          </>
        ))}
      </Tile>
      <Tile label="Win rate" right={<OnlyTag short />} testId="an-winrate">
        {each((g) => (
          <>
            <span className={`${big} text-zinc-100`} data-testid={id('an-winrate', g)}>
              {formatPercent(g.summary.winRate)}
            </span>
            <p className="mt-1 text-xs text-zinc-500">
              {(['won', 'lost'] as const).map((kind) => {
                const p = { money: g.money, kind };
                const open = !!picked && recordFigure(picked) === recordFigure(p);
                return (
                  <Fragment key={kind}>
                    {kind === 'lost' && ' / '}
                    <button type="button" className={`hover:text-zinc-200 hover:underline ${open ? 'font-semibold text-amber-300' : ''}`} title="Show the bets it counted" aria-haspopup="dialog" aria-expanded={open} data-figure={recordFigure(p)} onClick={() => pick(open ? null : p)}>
                      {kind === 'won' ? `${g.summary.wins}W` : `${g.summary.losses}L`}
                    </button>
                  </Fragment>
                );
              })}
              <LadderEnds ends={g.ends} lead=" · " />
            </p>
            {vs?.(g, 'winRate')}
          </>
        ))}
      </Tile>
      <Tile label="Bets" right={<OnlyTag short />} testId="an-bets">
        {each((g) => (
          <>
            <span className={`${big} text-zinc-100`} data-testid={id('an-bets', g)}>
              {g.summary.betCount}
            </span>
            {g.summary.pendingCount > 0 && <p className="mt-1 text-xs text-zinc-500">{g.summary.pendingCount} pending</p>}
            <InLadders g={g} />
            {vs?.(g, 'bets')}
          </>
        ))}
      </Tile>
      {(['best', 'worst'] as const).map((k) => (
        <Tile key={k} label={k === 'best' ? 'Best' : 'Worst'} right={<OnlyTag short />} testId={`an-${k}`}>
          {each((g, fmt) => {
            const s = g[k];
            return s ? (
              <div title={`The ${k} row of the sport, market, book, type and situation breakdowns (small samples left out)`}>
                <p className="truncate text-sm font-semibold text-zinc-100" data-testid={id(`an-${k}`, g)}>
                  {segmentText(s)}
                </p>
                <p className={`mt-0.5 text-lg font-bold tabular-nums ${tone(s.profit)}`}>{fmt(s.profit, true)}</p>
              </div>
            ) : (
              <span className={`${big} text-zinc-500`} data-testid={id(`an-${k}`, g)} title="Needs two rows with 10 settled bets or more">
                -
              </span>
            );
          })}
        </Tile>
      ))}
    </div>
  );
}
