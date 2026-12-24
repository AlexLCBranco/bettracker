'use client';

// BT-187: "Copy from a bet…" in the bet form of a ladder and in its "add a leg" box: the pending and the planned bets, to
// fill the fields with a copy of one. What a copy fills is src/lib/copyBet.ts.

import { useMemo, useState } from 'react';
import { copyRows, searchRows, type CopySource } from '@/lib/copyBet';
import { formatDate } from '@/lib/dates';
import { formatOdds } from '@/lib/money';
import { useApp } from './AppProvider';

/** Bets listed before typing in the search box narrows them. */
const SHOWN = 50;

/** Asked before a copy replaces something typed by hand. */
export const replaceTyped = () => window.confirm('Replace what you typed?');

/** `ladder`: the one the bet goes into. `onPick`: false keeps the list open (nothing was filled). */
export function CopyFromBet({ ladder, onPick }: { ladder?: string | null; onPick(from: CopySource): boolean }) {
  const { bets, plannedBets, names } = useApp();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const all = useMemo(() => (open ? copyRows(bets, plannedBets, names, ladder) : []), [open, bets, plannedBets, names, ladder]);
  const found = searchRows(all, search);
  const close = () => {
    setOpen(false);
    setSearch('');
  };
  const pick = (from: CopySource) => onPick(from) && close();
  return (
    <>
      <button type="button" className={`rounded border px-2 py-0.5 text-xs font-semibold text-indigo-200 ${open ? 'border-indigo-400 bg-indigo-600/40' : 'border-indigo-700 hover:bg-indigo-600/30'}`} aria-expanded={open} title="Fill this in with a copy of a pending or planned bet, to change as you like" onClick={() => (open ? close() : setOpen(true))} data-testid="copy-from-bet">
        Copy from a bet…
      </button>
      {open && (
        <div
          className="basis-full space-y-2"
          data-testid="copy-list"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              close();
            } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
              // never saves the form around it: takes the first one found
              e.preventDefault();
              e.stopPropagation();
              if (search.trim() && found[0]) pick(found[0].from);
            }
          }}
        >
          <input autoFocus type="search" className="field w-full" placeholder="Search your pending and planned bets" aria-label="Search bets to copy" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div role="group" aria-label="Bets to copy" className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
            {found.slice(0, SHOWN).map((r) => (
              <button key={r.key} type="button" className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-sm hover:bg-zinc-900" onClick={() => pick(r.from)} data-testid="copy-row">
                <span className={`w-14 shrink-0 text-xs font-semibold ${r.from.kind === 'planned' ? 'text-indigo-200' : 'text-zinc-400'}`}>{r.from.kind === 'planned' ? 'Planned' : 'Pending'}</span>
                <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">
                  {r.text} <span className="text-zinc-400">{r.odds == null ? 'no odds yet' : `@ ${formatOdds(r.odds, 2)}`}</span>
                  {r.game && <span className="block text-xs text-zinc-500">{r.game}</span>}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500">{r.date && formatDate(r.date)}</span>
              </button>
            ))}
            {!found.length && <p className="px-3 py-4 text-center text-sm text-zinc-500">{all.length ? 'No bet matches.' : 'No pending or planned bets.'}</p>}
          </div>
          {found.length > SHOWN && (
            <p className="text-xs text-zinc-500">
              The newest {SHOWN} of {found.length}. Search to find an older one.
            </p>
          )}
        </div>
      )}
    </>
  );
}
