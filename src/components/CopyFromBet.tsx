'use client';

// BT-187: "Copy from a bet…" in the bet form of a ladder and in its "add a leg" box: the logged and the planned bets, to
// fill the fields with a copy of one. What a copy fills is src/lib/copyBet.ts. BT-198: settled bets and dutches too, and
// "Copy from a dutch…" in the Betting Tool, with the dutches only.

import { useMemo, useState } from 'react';
import { betsOfSource, copyRows, copyState, searchRows, topRows, type CopySource } from '@/lib/copyBet';
import { formatDate } from '@/lib/dates';
import { endedText } from '@/lib/ladderFrom';
import { formatOdds } from '@/lib/money';
import { useApp } from './AppProvider';

/** Bets of each kind (still to play, settled) listed before typing in the search box narrows them. */
const SHOWN = 50;

/** Asked before a copy replaces something typed by hand. */
export const replaceTyped = () => window.confirm('Replace what you typed?');

/** `ladder`: the one the bet goes into. `dutches`: only those; `noDutches`: none of them. `onPick`: false keeps the list open (nothing was filled). */
export function CopyFromBet({ ladder, dutches, noDutches, onPick }: { ladder?: string | null; dutches?: boolean; noDutches?: boolean; onPick(from: CopySource): boolean }) {
  const { bets, plannedBets, names, dutchNotes } = useApp();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const all = useMemo(() => (open ? copyRows(bets, plannedBets, names, ladder, dutchNotes).filter((r) => (r.from.kind === 'dutch' ? !noDutches : !dutches)) : []), [open, bets, plannedBets, names, ladder, dutchNotes, dutches, noDutches]);
  const found = searchRows(all, search);
  const shown = topRows(found, SHOWN);
  const close = () => {
    setOpen(false);
    setSearch('');
  };
  const pick = (from: CopySource) => onPick(from) && close();
  return (
    <>
      <button type="button" className={`rounded border px-2 py-0.5 text-xs font-semibold text-indigo-200 ${open ? 'border-indigo-400 bg-indigo-600/40' : 'border-indigo-700 hover:bg-indigo-600/30'}`} aria-expanded={open} title={dutches ? 'Fill this in with a copy of a dutch you logged, to change as you like' : 'Fill this in with a copy of a logged or planned bet, to change as you like'} onClick={() => (open ? close() : setOpen(true))} data-testid="copy-from-bet">
        {dutches ? 'Copy from a dutch…' : 'Copy from a bet…'}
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
              if (search.trim() && shown[0]) pick(shown[0].from);
            }
          }}
        >
          <input autoFocus type="search" className="field w-full" placeholder={dutches ? 'Search your dutches' : noDutches ? 'Search your bets and planned bets' : 'Search your bets, dutches and planned bets'} aria-label="Search bets to copy" value={search} onChange={(e) => setSearch(e.target.value)} />
          <div role="group" aria-label="Bets to copy" className="max-h-64 divide-y divide-zinc-800 overflow-y-auto rounded-md border border-zinc-800">
            {shown.map((r) => (
              <button key={r.key} type="button" className="flex w-full items-baseline gap-3 px-3 py-1.5 text-left text-sm hover:bg-zinc-900" onClick={() => pick(r.from)} data-testid="copy-row">
                <span className={`w-14 shrink-0 text-xs font-semibold ${r.from.kind === 'planned' ? 'text-indigo-200' : r.settled ? 'text-zinc-500' : 'text-zinc-300'}`}>{copyState(r)}</span>
                <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">
                  {r.from.kind === 'dutch' && <span className="mr-1.5 rounded bg-sky-500/20 px-1 text-xs font-semibold text-sky-300">Dutch</span>}
                  {r.text} <span className="text-zinc-400">{r.odds == null ? 'no odds yet' : `@ ${formatOdds(r.odds, 2)}`}</span>
                  {r.settled && <span className="text-xs text-zinc-500"> · {endedText(betsOfSource(r.from))}</span>}
                  {r.game && <span className="block text-xs text-zinc-500">{r.game}</span>}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-zinc-500">{r.date && formatDate(r.date)}</span>
              </button>
            ))}
            {!found.length && <p className="px-3 py-4 text-center text-sm text-zinc-500">{all.length ? 'No bet matches.' : dutches ? 'No dutches to copy.' : 'No bets to copy.'}</p>}
          </div>
          {found.length > shown.length && (
            <p className="text-xs text-zinc-500">
              {shown.length} of {found.length} shown. Search to find an older one.
            </p>
          )}
        </div>
      )}
    </>
  );
}
