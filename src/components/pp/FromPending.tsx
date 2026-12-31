'use client';

// BT-359: "From pending bets…" on a PP board: the picks of the log's pending bets, all ticked, put on the board as cards. What is
// listed, and what a card has: src/lib/ppPending.ts.

import { useEffect, useEffectEvent, useState } from 'react';
import { FORM_WINDOW, FormBar } from '@/components/FormBar';
import { formatDate } from '@/lib/dates';
import { formatOdds } from '@/lib/money';
import type { PendingPick } from '@/lib/ppPending';

export function FromPending({ picks, line, onAdd, onClose }: { picks: PendingPick[]; line: number; onAdd(picks: PendingPick[]): void; onClose(): void }) {
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const onEscape = useEffectEvent(onClose);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  const free = picks.filter((p) => !p.onBoard);
  const ticked = free.filter((p) => !off.has(p.key));
  const tick = (key: string, on: boolean) =>
    setOff((was) => {
      const next = new Set(was);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="From pending bets" className="card w-full max-w-2xl space-y-3 p-5">
        <div>
          <h2 className="text-lg font-semibold">From pending bets</h2>
          <p className="text-xs text-zinc-500">
            Each ticked pick becomes a card in Mulling, or in Small picks when it is under {formatOdds(line, 2)}. Your bets stay as they are.
          </p>
        </div>
        {free.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <button type="button" autoFocus className="chip" onClick={() => setOff(new Set())}>
              All
            </button>
            <button type="button" className="chip" onClick={() => setOff(new Set(free.map((p) => p.key)))}>
              None
            </button>
          </div>
        )}
        <ul aria-label="Pending picks" className="divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {picks.map((p) => (
            <li key={p.key} data-testid="pending-pick">
              <label className={`flex items-start gap-3 px-3 py-1.5 text-sm ${p.onBoard ? 'text-zinc-500' : 'cursor-pointer text-zinc-200'}`}>
                <input type="checkbox" className="mt-1 accent-emerald-500" checked={!p.onBoard && !off.has(p.key)} disabled={p.onBoard} onChange={(e) => tick(p.key, e.target.checked)} aria-label={p.selection} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {p.selection}
                  {p.held && <span className="ml-2 whitespace-nowrap text-xs font-semibold text-zinc-400">{p.held}</span>}
                  {p.onBoard && <span className="ml-2 text-xs">already on the board</span>}
                  <span className="block text-xs text-zinc-500">{[p.date && formatDate(p.date), p.game].filter(Boolean).join(' · ')}</span>
                </span>
                {p.odds > 1 ? <b className="tabular-nums">{formatOdds(p.odds, 2)}</b> : <span className="text-xs text-zinc-500">no odds</span>}
              </label>
            </li>
          ))}
          {!picks.length && <li className="px-3 py-4 text-center text-sm text-zinc-500">No pending bets in your log.</li>}
        </ul>
        <FormBar>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={!ticked.length} onClick={() => onAdd(ticked)}>
              {ticked.length ? `Add ${ticked.length} ${ticked.length === 1 ? 'pick' : 'picks'}` : 'Add'}
            </button>
          </div>
        </FormBar>
      </div>
    </div>
  );
}
