'use client';

// BT-208: Analytics' "Biggest swings": the nights where the most money hung on one player's number or (BT-218) one team's result. A night opens into the
// player's picks, a pick into the bets that had it. The figures are src/lib/bigSwings.ts.

import Link from 'next/link';
import { Fragment, useMemo } from 'react';
import { biggestSwings, filterSwings, marginText, nightMoney, swingBetName, swingsBySport, type SwingBet, type SwingKind, type SwingNight, type SwingPick, type SwingSide } from '@/lib/bigSwings';
import { formatDayMonth } from '@/lib/dates';
import { groupHref } from '@/lib/groupFilter';
import { formatMoney, formatOdds } from '@/lib/money';
import { displayGame } from '@/lib/table';
import { MONEY, type Bet, type Money } from '@/lib/types';
import { asUnitBets, formatUnits } from '@/lib/units';
import { OnlyTag } from './OnlySituation';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { useView } from './useView';
import { views } from '@/lib/viewHistory';
import { whoHref } from '@/lib/who';

type Fmt = (n: number, signed?: boolean) => string;
const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

const SIDES: [SwingSide, string][] = [['all', 'All'], ['cost', 'Cost me'], ['paid', 'Paid me']];
const KIND: Record<SwingKind, [string, string]> = { dutch: ['Dutch', 'Dutches'], ladder: ['Ladder', 'Ladders'], rollover: ['Rollover', 'Rollovers'], combination: ['Combination', 'Combinations'], solo: ['Bet', 'Bets'] };
const MONEY_NAME: Record<Money, string> = { real: 'Real money', bonus: 'Bonus', hypothetical: 'Hypothetical' };
/** Nights shown per sport before "Show all". */
const FIRST = 5;

export function BigSwings({ bets, units }: { bets: Bet[]; units: boolean }) {
  const { bets: all, nba, names, sameNames } = useApp();
  const [side, setSide] = useView<SwingSide>('swing-side', 'all');
  const [near, setNear] = useView('swing-near', false);
  const [open, setOpen] = useView<string[]>('swing-open', []);
  const [whole, setWhole] = useView<string[]>('swing-all', []);
  // each kind of money on its own, in units when all its bets have a unit size
  const kinds = useMemo(
    () =>
      MONEY.flatMap((money) => {
        const mine = bets.filter((b) => b.money === money);
        const u = units ? asUnitBets(mine) : null;
        const nights = biggestSwings(u?.bets ?? mine, all, nba.teams, names, sameNames);
        const fmt: Fmt = (n, signed = true) => (u ? formatUnits(n / u.per, signed) : formatMoney(n, money, signed));
        return nights.length ? [{ money, nights, fmt }] : [];
      }),
    [bets, all, units, nba.teams, names, sameNames],
  );
  const shown = kinds.map((k) => ({ ...k, sports: swingsBySport(filterSwings(k.nights, side, near)) }));
  const toggle = (keys: string[], on: boolean) => setOpen((was) => (on ? [...was.filter((k) => !keys.includes(k)), ...keys] : was.filter((k) => !keys.includes(k))));

  return (
    <section className="card p-5" data-testid="big-swings">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h2 className="font-semibold">
        Biggest swings
        <OnlyTag />
      </h2>
          <p className="mb-3 text-sm text-zinc-400">
            The most money that hung on one player&apos;s number or one team&apos;s result in a game: what your bets made, against what they would have made had the pick gone the other way. A ladder or rollover counts at the rung or bet the pick was on. Cash-outs are out: they paid the same either way.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3" data-no-picture>
          <div role="group" aria-label="Which swings" className="flex gap-1">
            {SIDES.map(([k, label]) => (
              <button key={k} type="button" className={`btn px-2 py-1 text-xs ${side === k ? 'border-emerald-600 text-white' : ''}`} aria-pressed={side === k} onClick={() => setSide(k)}>
                {label}
              </button>
            ))}
          </div>
          <button type="button" role="switch" aria-checked={near} className={`btn px-2 py-1 text-xs ${near ? 'border-emerald-600 text-white' : ''}`} title="Missed by 1 or 2, or won on the exact number (needs the final number typed on the bet)" onClick={() => setNear(!near)}>
            Near misses only
          </button>
          <CopyPicture what="Biggest swings" also={[side !== 'all' && SIDES.find(([k]) => k === side)![1], near && 'Near misses only']} className="" />
        </div>
      </div>
      {shown.every((k) => !k.sports.length) && (
        <p className="py-6 text-center text-sm text-zinc-500" data-testid="big-swings-empty">
          {kinds.length ? 'None of these in this period.' : "No settled bet on a player's number or a team's result in this period."}
        </p>
      )}
      {shown.map(({ money, sports, fmt }) => (
        <Fragment key={money}>
          {sports.map((s) => {
            const id = `${money}|${s.key}`;
            const list = whole.includes(id) ? s.nights : s.nights.slice(0, FIRST);
            return (
              <div key={id} data-testid="swing-sport">
                <h3 className="pb-1 pt-3 text-sm font-semibold text-white">
                  {s.label}
                  {kinds.length > 1 && <span className="ml-2 text-xs font-normal text-zinc-500">{MONEY_NAME[money]}</span>}
                </h3>
                <ul className="max-w-4xl divide-y divide-zinc-900" aria-label={`Biggest swings: ${s.label}`}>
                  {list.map((n) => (
                    <Night key={n.key} n={n} id={`${money}|${n.key}`} open={open} toggle={toggle} fmt={fmt} />
                  ))}
                </ul>
                {s.nights.length > FIRST && (
                  <button type="button" data-no-picture className="mt-2 text-xs text-zinc-400 underline hover:text-white" onClick={() => setWhole((was) => (was.includes(id) ? was.filter((x) => x !== id) : [...was, id]))}>
                    {whole.includes(id) ? `Show the first ${FIRST}` : `Show all ${s.nights.length}`}
                  </button>
                )}
              </div>
            );
          })}
        </Fragment>
      ))}
    </section>
  );
}

const Arrow = ({ on }: { on: boolean }) => (
  <span aria-hidden className="inline-block w-3 shrink-0 text-xs text-zinc-500">
    {on ? '▾' : '▸'}
  </span>
);

function Night({ n, id, open, toggle, fmt }: { n: SwingNight; id: string; open: string[]; toggle(keys: string[], on: boolean): void; fmt: Fmt }) {
  const { names } = useApp();
  const on = open.includes(id);
  const { main, other } = nightMoney(n);
  const pickId = (p: SwingPick) => `${id}|${p.key}`;
  const game = n.game && displayGame(n.game, n.sport, names);
  // a night opens with its biggest pick's bets in view
  const press = () => toggle(on ? [id, ...n.picks.map(pickId)] : [id, pickId(n.picks[0]!)], !on);
  const page = n.team && whoHref(n.team);
  return (
    <li data-testid="swing-night">
      <div className="flex items-baseline gap-x-2 text-sm hover:bg-zinc-900/60">
        {page && (
          <>
            <button type="button" className="py-2" aria-expanded={on} aria-label={`${n.player}: ${on ? 'close' : 'open'}`} onClick={press}>
              <Arrow on={on} />
            </button>
            <Link
              href={page}
              className="font-medium text-zinc-100 hover:underline"
              title={`Every bet on ${n.player}`}
              onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                views.go(page);
              }}
              data-testid="swing-team"
            >
              {n.player}
            </Link>
          </>
        )}
        <button type="button" className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 py-2 text-left" aria-expanded={on} onClick={press}>
          {!page && (
            <>
              <Arrow on={on} />
              <span className="font-medium text-zinc-100">{n.player}</span>
            </>
          )}
          <span className="text-zinc-400">{[game, formatDayMonth(n.date)].filter(Boolean).join(' · ')}</span>
          <span className="ml-auto flex items-baseline gap-2 tabular-nums">
            {other !== 0 && (
              <span className="text-xs text-zinc-500" title={other > 0 ? 'What the other picks, which won, paid' : 'What the other picks, which lost, cost'} data-testid="swing-other">
                {fmt(other)} on other picks
              </span>
            )}
            <span className={`font-semibold ${tone(main)}`} data-testid="swing-money">
              {fmt(main)}
            </span>
          </span>
        </button>
      </div>
      {on && (
        <ul className="mb-2 ml-3 border-l border-zinc-800 pl-3">
          {n.picks.map((p) => (
            <Pick key={p.key} p={p} on={open.includes(pickId(p))} toggle={(x) => toggle([pickId(p)], x)} fmt={fmt} />
          ))}
        </ul>
      )}
    </li>
  );
}

function Pick({ p, on, toggle, fmt }: { p: SwingPick; on: boolean; toggle(on: boolean): void; fmt: Fmt }) {
  return (
    <li data-testid="swing-pick">
      <button type="button" className="flex w-full flex-wrap items-baseline gap-x-2 py-1 text-left text-sm hover:bg-zinc-900/60" aria-expanded={on} onClick={() => toggle(!on)}>
        <Arrow on={on} />
        <span className="text-zinc-200">{p.label}</span>
        <span className="text-xs text-zinc-400" data-testid="swing-margin">
          {marginText(p)}
        </span>
        <span className={`ml-auto tabular-nums ${tone(p.money)}`}>{fmt(p.money)}</span>
      </button>
      {on &&
        p.groups.map((g) => (
          <div key={g.kind} className="ml-5 py-1 text-xs" data-testid="swing-group" data-kind={g.kind}>
            <div className="flex items-baseline gap-2 text-zinc-500">
              <span className="font-semibold">
                {KIND[g.kind][g.bets.length > 1 ? 1 : 0]}
                {g.bets.length > 1 && ` ×${g.bets.length}`}
              </span>
              {g.bets.length > 1 && <span className={`ml-auto tabular-nums ${tone(g.money)}`}>{fmt(g.money)}</span>}
            </div>
            <ul>
              {g.bets.map((b) => (
                <BetLine key={b.key} b={b} label={p.label} fmt={fmt} />
              ))}
            </ul>
          </div>
        ))}
    </li>
  );
}

function BetLine({ b, label, fmt }: { b: SwingBet; label: string; fmt: Fmt }) {
  const { names } = useApp();
  const name = swingBetName(b, names);
  const notes = [
    b.had != null && `had ${b.had} coming in`,
    b.rung != null && `${b.kind === 'ladder' ? 'rung' : 'bet'} ${b.rung}`,
    `@${[...new Set(b.bets.map((x) => formatOdds(x.odds, 2)))].join(' / ')}`,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 py-0.5" data-testid="swing-bet">
      <Link href={groupHref([{ kind: 'bet', key: b.bets[0]!.id }])} className="text-zinc-300 hover:underline" title={label}>
        {name}
      </Link>
      <span className="text-zinc-500">{notes.join(' · ')}</span>
      <span className="ml-auto flex items-baseline gap-2 tabular-nums">
        {b.riding && <span className="text-amber-300/80">still riding</span>}
        {b.cameTo != null && (
          <span className="text-zinc-500" title="The same money with every bet that came after it">
            came to {fmt(b.cameTo)}
          </span>
        )}
        <span className={tone(b.money)}>{fmt(b.money)}</span>
      </span>
    </li>
  );
}
