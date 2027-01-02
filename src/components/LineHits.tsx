'use client';

// BT-96: the Analytics box "Missed by 1 / Exactly on the line", with a list behind each count. BT-220: under them, how far from
// the line the overs ended, round numbers apart from the others.

import Link from 'next/link';
import { useMemo } from 'react';
import { OnlyTag } from './OnlySituation';
import { CopyPicture } from './CopyPicture';
import { SmallMark } from './SmallSample';
import { useView } from './useView';
import { SMALL_SAMPLE } from '@/lib/analytics';
import { formatDate } from '@/lib/dates';
import { groupHref } from '@/lib/groupFilter';
import { DISTANCE_ROWS, DISTANCES, lineReport, type Distance, type DistanceRow, type LineLeg, type LineReport } from '@/lib/lineHits';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';

type Cell = `${DistanceRow}:${Distance}`;
type List = 'missed' | 'exactly' | 'missing' | 'hook' | Cell;

const HOOK = 'Lost on the hook of a round number';
const LIST_LABEL: Partial<Record<List, string>> = { missed: 'Missed by 1', exactly: 'Exactly on the line', missing: 'Missing a final number', hook: HOOK };
const ROW_LABEL: Record<DistanceRow, string> = { round: 'Needed a round number', other: 'Needed another number', all: 'All' };
const ROW_TITLE: Record<DistanceRow, string> = { round: 'Multiples of 5: 20, 25, 30…', other: 'Every other number: 21, 23…', all: 'Every over line with a final number' };
const DISTANCE_LABEL: Record<Distance, string> = { short2: '2 short', short1: '1 short', exact: 'Exactly', over1: '1 over', over2: '2 over', further: 'Further' };
const FEW = `Small sample: fewer than ${SMALL_SAMPLE} counted legs, too few to read as a finding`;

/** The bets a count opens, and what the list is called. */
function listOf(r: LineReport, open: List): { label: string; rows: LineLeg[] } {
  const plain = { missed: r.missedBy1, exactly: r.exactly, missing: r.missing, hook: r.hook };
  if (open in plain) return { label: LIST_LABEL[open]!, rows: plain[open as keyof typeof plain] };
  const [row, at] = open.split(':') as [DistanceRow, Distance];
  return { label: `${row === 'all' ? 'All over lines' : ROW_LABEL[row]}: ${DISTANCE_LABEL[at].toLowerCase()}`, rows: r.distances[row][at] };
}

export function LineHits({ bets }: { bets: Bet[] }) {
  const r = useMemo(() => lineReport(bets), [bets]);
  const [open, setOpen] = useView<List | null>('line-hits', null);
  const share = (n: number) => (r.counted ? formatPercent(n / r.counted) : '-');
  const toggle = (l: List) => setOpen(open === l ? null : l);
  const list = open && listOf(r, open);

  return (
    <section className="card p-5" data-testid="line-hits">
      <CopyPicture what="On the line" />
      <h2 className="font-semibold">
        On the line
        <OnlyTag />
      </h2>
      <p className="mb-4 text-sm text-zinc-400">
        Line bets (&quot;30+&quot;, &quot;over 24.5&quot;, &quot;under 9.5&quot;) by their final number. Counted per leg: each combination leg and each dutch split on its own, a leg a dutch&apos;s splits share once.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Count label="Missed by 1" sub="lost, 1 short of the line" n={r.missedBy1.length} share={share(r.missedBy1.length)} tone="text-red-400" pressed={open === 'missed'} onClick={() => toggle('missed')} testId="line-missed" />
        <Count label="Exactly on the line" sub="won with exactly the number needed" n={r.exactly.length} share={share(r.exactly.length)} tone="text-emerald-400" pressed={open === 'exactly'} onClick={() => toggle('exactly')} testId="line-exactly" />
      </div>
      {DISTANCES.some((d) => r.distances.all[d].length > 0) && (
        <div className="mt-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="How far from the line" data-testid="line-distances">
              <thead>
                <tr className="border-b border-zinc-800 text-left text-xs text-zinc-400">
                  <th className="py-2 pr-3 font-medium" title="Over lines only: an under's short runs the other way">
                    Over lines
                  </th>
                  {DISTANCES.map((d) => (
                    <th key={d} className="px-1 py-2 text-right font-medium" title={d === 'further' ? '3 or more away from the line, short or over' : undefined}>
                      {DISTANCE_LABEL[d]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DISTANCE_ROWS.map((k) => (
                  <DistanceLine key={k} row={k} cells={r.distances[k]} open={open} toggle={toggle} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-zinc-400" title='Lost "over" half-point lines that ended on the round number just under them ("over 20.5", had 20): a 20+ line woulda won'>
            {HOOK}:{' '}
            <button className="font-semibold tabular-nums text-zinc-100 underline decoration-zinc-600 hover:decoration-zinc-300" aria-pressed={open === 'hook'} onClick={() => toggle('hook')} data-testid="line-hook">
              {r.hook.length}
            </button>
          </p>
        </div>
      )}
      <p className="mt-3 text-xs text-zinc-500" data-testid="line-counted">
        Counted on {r.counted} of {r.total} bets
        {r.missing.length > 0 && (
          <>
            {' · '}
            <button className="underline hover:text-white" aria-pressed={open === 'missing'} onClick={() => toggle('missing')} data-testid="line-missing">
              {r.missing.length} missing a final number
            </button>
          </>
        )}
      </p>
      {list && (
        <div className="mt-3" data-testid="line-list">
          <h3 className="mb-1 text-sm font-medium text-zinc-300">{list.label}</h3>
          {list.rows.length === 0 ? (
            <p className="text-sm text-zinc-500">None.</p>
          ) : (
            <ul className="divide-y divide-zinc-900 text-sm" aria-label={list.label}>
              {list.rows.map(({ bet, leg }) => (
                <li key={`${bet.id}|${leg.id}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2" data-testid="line-item">
                  <span className="tabular-nums text-zinc-500">{formatDate(bet.gameDate || bet.placedDate)}</span>
                  <Link href={groupHref([{ kind: 'bet', key: bet.id }])} className="text-zinc-200 hover:underline">
                    {leg.selection || bet.betText}
                  </Link>
                  {bet.type === 'combination' && <span className="text-xs text-zinc-500">leg of {bet.betText || `${bet.legs.length} legs`}</span>}
                  <span className="ml-auto tabular-nums text-zinc-400">{leg.actual ? `final ${leg.actual}` : 'no final number'}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function DistanceLine({ row, cells, open, toggle }: { row: DistanceRow; cells: Record<Distance, LineLeg[]>; open: List | null; toggle(l: List): void }) {
  const total = DISTANCES.reduce((n, d) => n + cells[d].length, 0);
  // BT-65: too few to read as a finding
  const small = total < SMALL_SAMPLE;
  return (
    <tr className={`border-b border-zinc-900 ${small ? 'opacity-60' : ''}`} title={small ? FEW : undefined} data-testid="line-distance-row" data-row={row} data-small={small ? 'true' : undefined}>
      <th scope="row" className="py-1.5 pr-3 text-left font-normal text-zinc-200" title={ROW_TITLE[row]}>
        {ROW_LABEL[row]}
        {small && <SmallMark title={FEW} />}
      </th>
      {DISTANCES.map((d) => {
        const n = cells[d].length;
        const cell: Cell = `${row}:${d}`;
        return (
          <td key={d} className="py-1 pl-1 text-right">
            <button
              className={`whitespace-nowrap rounded border px-1.5 py-0.5 tabular-nums hover:border-zinc-600 ${open === cell ? 'border-emerald-600' : 'border-transparent'}`}
              aria-pressed={open === cell}
              aria-label={`${ROW_LABEL[row]}, ${DISTANCE_LABEL[d].toLowerCase()}: ${n}`}
              onClick={() => toggle(cell)}
              data-testid={`line-${row}-${d}`}
            >
              {n}
              <span className="ml-1.5 text-xs text-zinc-500">{total ? formatPercent(n / total) : '-'}</span>
            </button>
          </td>
        );
      })}
    </tr>
  );
}

function Count({ label, sub, n, share, tone, pressed, onClick, testId }: { label: string; sub: string; n: number; share: string; tone: string; pressed: boolean; onClick(): void; testId: string }) {
  return (
    <button className={`rounded-lg border p-4 text-left hover:border-zinc-600 ${pressed ? 'border-emerald-600' : 'border-zinc-800'}`} aria-pressed={pressed} onClick={onClick} data-testid={testId} title="Show these bets">
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">
        <span className={n ? tone : ''} data-testid={`${testId}-value`}>{n}</span>
        <span className="ml-2 text-sm font-normal text-zinc-500" data-testid={`${testId}-share`}>{share}</span>
      </div>
      <div className="mt-0.5 text-xs text-zinc-500">{sub}</div>
    </button>
  );
}
