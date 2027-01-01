'use client';

// BT-359: "From the bet log…" on a PP board: the picks of a day's bets, settled or not, or of every pending bet, all ticked, put on
// the board as cards. It opens on the batch's own day. What is listed, and what a card has: src/lib/ppPending.ts.

import { useEffect, useEffectEvent, useMemo, useState } from 'react';
import { DateField } from '@/components/DateField';
import { FORM_WINDOW, FormBar } from '@/components/FormBar';
import { formatDate, parseDateInput } from '@/lib/dates';
import { formatOdds } from '@/lib/money';
import type { PendingPick } from '@/lib/ppPending';
import { RESULT_LABEL } from '@/lib/types';

/** `picksOf`: a day's picks, or with null those of every pending bet. */
export function FromPending({ day, picksOf, line, onAdd, onClose }: { day: string; picksOf(day: string | null): PendingPick[]; line: number; onAdd(picks: PendingPick[]): void; onClose(): void }) {
  const [typed, setTyped] = useState(() => formatDate(day));
  const [byDay, setByDay] = useState(true);
  const date = parseDateInput(typed);
  const picks = useMemo(() => (byDay && !date ? [] : picksOf(byDay ? date : null)), [byDay, date, picksOf]);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const onEscape = useEffectEvent(onClose);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, []);
  const canTick = (p: PendingPick) => !p.onBoard || p.settles.length > 0;
  const free = picks.filter(canTick);
  const ticked = free.filter((p) => !off.has(p.key));
  const adds = ticked.filter((p) => !p.onBoard).length;
  const settles = ticked.length - adds;
  const label = [adds && `Add ${adds} ${adds === 1 ? 'pick' : 'picks'}`, settles && `${adds ? 'set' : 'Set'} ${settles} ${settles === 1 ? 'result' : 'results'}`].filter(Boolean).join(', ');
  const tick = (key: string, on: boolean) =>
    setOff((was) => {
      const next = new Set(was);
      if (on) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div className={FORM_WINDOW} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="From the bet log" className="card w-full max-w-2xl space-y-3 p-5">
        <div>
          <h2 className="text-lg font-semibold">From the bet log</h2>
          <p className="text-xs text-zinc-500">
            Each ticked pick becomes a card in Mulling, or in Small picks when it is under {formatOdds(line, 2)}. Won, Lost and Void come with it, also for a card already on the board. Your bets stay as they are.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs" role="group" aria-label="Which bets">
          <button type="button" className={`chip ${byDay ? 'border-emerald-500 text-white' : ''}`} aria-pressed={byDay} onClick={() => setByDay(true)}>
            One day
          </button>
          <button type="button" className={`chip ${byDay ? '' : 'border-emerald-500 text-white'}`} aria-pressed={!byDay} onClick={() => setByDay(false)}>
            All pending
          </button>
          {byDay && (
            <span className="w-36">
              <DateField small value={typed} onChange={setTyped} aria-label="Day of the bets" />
            </span>
          )}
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
        <ul aria-label="Picks" className="divide-y divide-zinc-800 rounded-md border border-zinc-800">
          {picks.map((p) => (
            <li key={p.key} data-testid="pending-pick">
              <label className={`flex items-start gap-3 px-3 py-1.5 text-sm ${!canTick(p) ? 'text-zinc-500' : 'cursor-pointer text-zinc-200'}`}>
                <input type="checkbox" className="mt-1 accent-emerald-500" checked={canTick(p) && !off.has(p.key)} disabled={!canTick(p)} onChange={(e) => tick(p.key, e.target.checked)} aria-label={p.selection} />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {p.selection}
                  {p.held && <span className="ml-2 whitespace-nowrap text-xs font-semibold text-zinc-400">{p.held}</span>}
                  {p.onBoard && <span className="ml-2 text-xs">{canTick(p) ? 'on the board: sets its result' : 'already on the board'}</span>}
                  <span className="block text-xs text-zinc-500">{[p.date && formatDate(p.date), p.game].filter(Boolean).join(' · ')}</span>
                </span>
                {p.result !== 'pending' && <span className={`text-xs ${p.result === 'won' ? 'text-emerald-300' : p.result === 'lost' ? 'text-red-300' : 'text-zinc-400'}`}>{RESULT_LABEL[p.result]}</span>}
                {p.odds > 1 ? <b className="tabular-nums">{formatOdds(p.odds, 2)}</b> : <span className="text-xs text-zinc-500">no odds</span>}
              </label>
            </li>
          ))}
          {!picks.length && <li className="px-3 py-4 text-center text-sm text-zinc-500">{byDay ? (date ? 'No bets on that day.' : 'Type a day, like 31/12/2026.') : 'No pending bets in your log.'}</li>}
        </ul>
        <FormBar>
          <div className="flex items-center justify-end gap-2">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={!ticked.length} onClick={() => onAdd(ticked)}>
              {label || 'Add'}
            </button>
          </div>
        </FormBar>
      </div>
    </div>
  );
}
