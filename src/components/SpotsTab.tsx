'use client';

// BT-334: Analytics' "Spots" tab: how the picks of each spot went, by market. Counted in src/lib/spotRecord.ts; every number opens its picks.

import { useMemo, type ReactNode } from 'react';
import { isSmallSample, vsNeeds } from '@/lib/analytics';
import { formatOdds } from '@/lib/money';
import type { DateRange } from '@/lib/period';
import { SPOTS } from '@/lib/spot';
import { RECENT_DAYS, rowName, spotBehind, spotPicks, spotRows, type SpotFigure, type SpotRow } from '@/lib/spotRecord';
import { netsOf } from '@/lib/marketRecord';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { Amounts, netAmounts } from './Amounts';
import { useApp } from './AppProvider';
import { CopyPicture } from './CopyPicture';
import { BetsPopup } from './BetsPopup';
import { OnlyTag } from './OnlySituation';
import { SMALL_TITLE, SmallMark } from './SmallSample';
import { useView } from './useView';

const COLUMNS: { label: string; title?: string }[] = [
  { label: 'Picks', title: 'Every pick with this spot, on any kind of bet' },
  { label: 'Won' },
  { label: 'Lost' },
  { label: 'Win rate', title: 'Won / (won + lost)' },
  { label: 'Avg odds', title: 'The average odds of the picks won and lost' },
  { label: 'Needs', title: 'The win rate those average odds need to break even: 1 / average odds' },
  { label: `Last ${RECENT_DAYS} days`, title: 'Won–lost and win rate of the last 30 days, today included, whatever the period' },
  { label: 'Net', title: 'Only the bets where the pick was the whole bet' },
  { label: 'Ladders died on it', title: 'Ladders that ended on a lost pick with this spot' },
];

/** `bets`: of every period; `range`: the page's. */
export function SpotsTab({ bets, range, today }: { bets: Bet[]; range: DateRange; today: string }) {
  const { names } = useApp();
  const all = useMemo(() => spotPicks(bets), [bets]);
  const rows = useMemo(() => spotRows(all, range, today, names), [all, range, today, names]);
  const [picked, setPicked] = useView<{ row: string; figure: SpotFigure } | null>('spot-figure', null);
  const row = picked && rows.find((r) => r.key === picked.row);
  const behind = useMemo(() => (row && picked ? spotBehind(row, picked.figure, bets, names) : null), [row, picked, bets, names]);
  const idOf = (key: string, figure: SpotFigure) => `spot|${key}|${figure}`;
  const open = (r: SpotRow, figure: SpotFigure, said: string, children: ReactNode) => {
    const on = picked?.row === r.key && picked.figure === figure;
    return (
      <button type="button" className={`text-right hover:underline ${on ? 'underline' : ''}`} aria-haspopup="dialog" aria-expanded={on} aria-label={`${rowName(r)}: ${said}`} title="Show the picks behind it" data-figure={idOf(r.key, figure)} data-testid={`spot-${figure}`} onClick={() => setPicked(on ? null : { row: r.key, figure })}>
        {children}
      </button>
    );
  };
  return (
    <section className="card p-5" data-testid="spots">
      <CopyPicture what={SPOTS} />
      <h2 className="font-semibold">
        {SPOTS}
        <OnlyTag />
      </h2>
      <p className="mb-4 text-sm text-zinc-400">How your picks did in each kind of situation. Every pick counts on its own, in whatever bet it was.</p>
      {!rows.length ? (
        <p className="py-8 text-center text-sm text-zinc-500" data-testid="spots-empty">
          {all.length ? 'No pick with a spot in this period.' : 'No pick has a spot yet: put one on a bet in its form, or with “Set spot…” in its menu.'}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="spots-table w-full text-sm" aria-label={SPOTS}>
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400">
                  <th className="py-2 pr-3 text-left font-medium">Spot</th>
                  {COLUMNS.map((c) => (
                    <th key={c.label} className="px-3 py-2 text-right font-medium" title={c.title}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Line key={r.key} r={r} open={(...x) => open(r, ...x)} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-zinc-500" data-testid="spots-note">
            Net is only of the bets where the pick was the whole bet: a pick in a combination, a dutch, a rollover or a ladder has no money of its own. The same pick on two bets counts twice; a pick shared by every split of a dutch counts once.
          </p>
        </>
      )}
      {picked && behind && <BetsPopup key={idOf(picked.row, picked.figure)} figure={idOf(picked.row, picked.figure)} of={behind} close={() => setPicked(null)} />}
    </section>
  );
}

function Line({ r, open }: { r: SpotRow; open(figure: SpotFigure, said: string, children: ReactNode): ReactNode }) {
  const { record: c, recentRecord: now } = r;
  const small = isSmallSample({ wins: c.won, losses: c.lost });
  const vs = small ? null : vsNeeds(c);
  const cell = 'px-3 py-2 text-right tabular-nums';
  const none = <span className="text-zinc-500">-</span>;
  return (
    <tr className={`border-b border-zinc-900 ${small ? 'opacity-60' : ''}`} data-testid="spot-row" data-spot={r.spot} data-market={r.market ?? undefined} data-small={small || undefined} title={small ? SMALL_TITLE : undefined}>
      <td className={`py-2 pr-3 [overflow-wrap:anywhere] ${r.market == null ? 'font-medium text-zinc-100' : 'pl-6 text-zinc-400'}`}>{r.market == null ? r.spot : `↳ ${r.market}`}</td>
      <td className={cell}>
        {open('picks', 'picks', r.picks.length)}
        {r.pending > 0 && (
          <span className="ml-1 text-xs text-zinc-500" title={`${r.pending} without a result yet`}>
            ({r.pending}p)
          </span>
        )}
        {small && <SmallMark />}
      </td>
      <td className={cell}>{open('won', 'won', c.won)}</td>
      <td className={cell}>{open('lost', 'lost', c.lost)}</td>
      <td className={`${cell} ${vs?.tone === 'above' ? 'text-emerald-400' : vs?.tone === 'below' ? 'text-red-400' : ''}`}>{c.settled ? open('winRate', 'win rate', formatPercent(c.winRate)) : none}</td>
      <td className={cell}>{c.odds == null ? none : open('odds', 'average odds', formatOdds(c.odds, 2))}</td>
      <td className={cell}>{c.needs == null ? none : open('needs', 'needs', formatPercent(c.needs))}</td>
      <td className={`${cell} whitespace-nowrap`}>
        {now.settled
          ? open('recent', `last ${RECENT_DAYS} days`, (
              <>
                {now.won}–{now.lost} <span className="ml-1 text-zinc-400">{formatPercent(now.winRate)}</span>
              </>
            ))
          : none}
      </td>
      <td className={cell}>{r.wholes.length ? open('net', 'net', <Amounts of={netAmounts(netsOf(r.wholes))} small />) : none}</td>
      <td className={cell}>{r.ladders.length ? open('ladders', 'ladders died on it', r.ladders.length) : none}</td>
    </tr>
  );
}
