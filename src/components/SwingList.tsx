'use client';

// BT-221: the swing list in Analytics, and "#3 on the swing list" on the rows of the Bets table. What is on it: src/lib/swingList.ts.

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react';
import { formatDayMonth } from '@/lib/dates';
import { betLabel } from '@/lib/dutch';
import { groupHref } from '@/lib/groupFilter';
import { formatMoney, formatOdds } from '@/lib/money';
import { byMoney } from '@/lib/scope';
import { rankText, swingLists, swingsByBet, TOP, type ListedSwing } from '@/lib/swingList';
import { displayGame } from '@/lib/table';
import { tidyText } from '@/lib/tidy';
import type { Bet, Money } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { useJudged } from './BadInfo';
import { useMoneyScope } from './Money';
import { useView } from './useView';

const MONEY_NAME: Record<Money, string> = { real: 'Real money', bonus: 'Bonus', hypothetical: 'Hypothetical' };

/** Every list there is, over all the bets: no period and no filter. */
function useSwingLists() {
  const { bets: every, nba, names, sameNames } = useApp();
  // BT-342: not the ones placed on bad information, unless he counts them
  const bets = useJudged(every);
  return useMemo(() => swingLists(bets, nba.teams, names, sameNames), [bets, nba.teams, names, sameNames]);
}

const Ranks = createContext<Map<string, ListedSwing[]>>(new Map());

export function SwingRanksProvider({ children }: { children: ReactNode }) {
  const lists = useSwingLists();
  return <Ranks.Provider value={useMemo(() => swingsByBet(lists), [lists])}>{children}</Ranks.Provider>;
}

/** The label on a row: the best place of its bets' picks; its tooltip names every one. */
export function SwingRank({ bets }: { bets: Bet[] }) {
  const ranks = useContext(Ranks);
  const mine = [...new Set(bets.flatMap((b) => ranks.get(b.id) ?? []))].sort((a, b) => a.rank - b.rank);
  const best = mine[0];
  if (!best) return null;
  return (
    <Link
      href={`/analytics?swing=${encodeURIComponent(best.key)}`}
      className={`ml-1.5 inline-block whitespace-nowrap rounded border px-1 align-[1px] text-[10px] font-semibold leading-[14px] ${best.open ? 'border-dashed border-orange-400/40 text-orange-300/90' : 'border-orange-400/40 bg-orange-400/10 text-orange-300'} hover:bg-orange-400/25 hover:text-orange-100`}
      title={`${mine.map((s) => `${s.player} ${s.label}: ${rankText(s)}, ${s.bets.length} ${s.bets.length === 1 ? 'bet' : 'bets'} together`).join('\n')}\nClick to see the list`}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      data-testid="swing-rank"
    >
      {rankText(best)}
    </Link>
  );
}

const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-red-400' : 'text-zinc-400');

export function SwingList() {
  const all = useSwingLists();
  const { bets } = useApp();
  const [scope] = useMoneyScope();
  const lists = useMemo(() => {
    const kinds = new Set(byMoney(bets, scope).map((b) => b.money));
    return all.filter((l) => kinds.has(l.money));
  }, [all, bets, scope]);
  const asked = useSearchParams().get('swing');
  // the one a label led to is open until something is clicked here
  const [picked, setPicked] = useView<string[] | null>('swing-list', null);
  const open = picked ?? (asked ? [asked] : []);
  const at = useRef<HTMLLIElement>(null);
  const there = lists.some((l) => l.swings.some((s) => s.key === asked));
  useEffect(() => {
    if (there) at.current?.scrollIntoView({ block: 'center' });
  }, [asked, there]);
  return (
    <section className="card p-5" data-testid="swing-list">
      <CopyPicture what="Swing list" over={{ period: 'all', situation: 'all' }} />
      <h2 className="font-semibold">Swing list</h2>
      <p className="mb-3 max-w-3xl text-sm text-zinc-400">
        The {TOP} things the most ever hung on: every bet you had on one stat of a player, or on a team&apos;s result, in the same game, added up whatever the line. The size is all that is between every line hitting and every line missing. A line already won or lost when a later bet was placed is not in that bet&apos;s swing. All time, whatever the period above says; one still open shows where it would rank.
      </p>
      {!lists.length && <p className="py-6 text-center text-sm text-zinc-500">No bet on a player&apos;s number or a team&apos;s result yet.</p>}
      {lists.map(({ money, per, swings }) => {
        const fmt = (n: number, signed = false) => (per ? formatUnits(n / per, signed) : formatMoney(n, money, signed));
        return (
          <div key={money} data-testid="swing-list-money" data-money={money}>
            {lists.length > 1 && <h3 className="pb-1 pt-3 text-sm font-semibold text-white">{MONEY_NAME[money]}</h3>}
            <ul className="max-w-4xl divide-y divide-zinc-900" aria-label={`Swing list: ${MONEY_NAME[money]}`}>
              {swings.map((s) => (
                <Line key={s.key} s={s} on={open.includes(s.key)} asked={s.key === asked} at={s.key === asked ? at : undefined} fmt={fmt} toggle={() => setPicked(open.includes(s.key) ? open.filter((k) => k !== s.key) : [...open, s.key])} />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function Line({ s, on, asked, at, fmt, toggle }: { s: ListedSwing; on: boolean; asked: boolean; at?: Ref<HTMLLIElement>; fmt(n: number, signed?: boolean): string; toggle(): void }) {
  const { names } = useApp();
  return (
    <li ref={at} className={asked ? 'rounded bg-orange-400/10' : ''} data-testid="swing-list-row" data-rank={s.rank} data-open={s.open || undefined} data-asked={asked || undefined}>
      <button type="button" className="flex w-full flex-wrap items-baseline gap-x-2 px-1 py-2 text-left text-sm hover:bg-zinc-900/60" aria-expanded={on} onClick={toggle}>
        <span aria-hidden className="inline-block w-3 shrink-0 text-xs text-zinc-500">
          {on ? '▾' : '▸'}
        </span>
        <span className={`w-8 shrink-0 tabular-nums ${s.open ? 'text-zinc-500' : 'font-semibold text-orange-300'}`}>#{s.rank}</span>
        <span className="font-medium text-zinc-100">
          {s.player} {s.label}
        </span>
        <span className="text-zinc-400">{[s.game && displayGame(s.game, s.sport, names), formatDayMonth(s.date)].filter(Boolean).join(' · ')}</span>
        {s.open && <span className="text-xs text-amber-300/80">open: would rank here</span>}
        <span className="ml-auto flex items-baseline gap-3 tabular-nums">
          <span className="text-xs" data-testid="swing-came-out">
            {s.open ? (
              <span className="text-zinc-400">
                {fmt(s.best, true)} or {fmt(s.worst, true)}
              </span>
            ) : (
              <span className={tone(s.best)}>
                {s.mixed ? 'some won, some lost' : s.won ? 'won' : 'lost'} {fmt(s.best, true)}
              </span>
            )}
          </span>
          <span className="font-semibold text-white" title="What is between every line hitting and every line missing" data-testid="swing-size">
            {fmt(s.size)}
          </span>
        </span>
      </button>
      {on && (
        <ul className="mb-2 ml-12 mr-1 text-xs">
          {s.bets.map(({ bet, size }) => (
            <li key={bet.id} className="flex flex-wrap items-baseline gap-x-2 py-0.5" data-testid="swing-list-bet">
              <Link href={groupHref([{ kind: 'bet', key: bet.id }])} className="text-zinc-300 hover:underline">
                {tidyText(bet.betText || betLabel(bet), names)}
              </Link>
              <span className="text-zinc-500">
                {[bet.ladder ? 'ladder' : bet.dutchId ? 'dutch' : bet.rolloverId ? 'rollover' : '', `${fmt(bet.stake)} @${formatOdds(bet.odds, 2)}`].filter(Boolean).join(' · ')}
              </span>
              <span className="ml-auto tabular-nums text-zinc-400">{fmt(size)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
