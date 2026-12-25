'use client';

// BT-96: the Analytics box "Missed by 1 / Exactly on the line", with a list behind each count.

import Link from 'next/link';
import { useMemo } from 'react';
import { OnlyTag } from './OnlySituation';
import { useView } from './useView';
import { formatDate } from '@/lib/dates';
import { groupHref } from '@/lib/groupFilter';
import { lineReport, type LineLeg } from '@/lib/lineHits';
import { formatPercent } from '@/lib/stats';
import type { Bet } from '@/lib/types';

type List = 'missed' | 'exactly' | 'missing';

const LIST_LABEL: Record<List, string> = { missed: 'Missed by 1', exactly: 'Exactly on the line', missing: 'Missing a final number' };

export function LineHits({ bets }: { bets: Bet[] }) {
  const r = useMemo(() => lineReport(bets), [bets]);
  const [open, setOpen] = useView<List | null>('line-hits', null);
  const share = (n: number) => (r.counted ? formatPercent(n / r.counted) : '-');
  const toggle = (l: List) => setOpen(open === l ? null : l);
  const rows: Record<List, LineLeg[]> = { missed: r.missedBy1, exactly: r.exactly, missing: r.missing };

  return (
    <section className="card p-5" data-testid="line-hits">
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
      {open && (
        <div className="mt-3" data-testid="line-list">
          <h3 className="mb-1 text-sm font-medium text-zinc-300">{LIST_LABEL[open]}</h3>
          {rows[open].length === 0 ? (
            <p className="text-sm text-zinc-500">None.</p>
          ) : (
            <ul className="divide-y divide-zinc-900 text-sm" aria-label={LIST_LABEL[open]}>
              {rows[open].map(({ bet, leg }) => (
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
