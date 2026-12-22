'use client';

// BT-142: the planned bets as rows of the bet table (same columns), on their own tab (BT-164), and the form that adds one.
import { useState, type ReactNode } from 'react';
import { formatDate, todayISO } from '@/lib/dates';
import { pickForm } from '@/lib/planForm';
import { plannedShown } from '@/lib/plannedBets';
import { useApp } from './AppProvider';
import { PlanForm, PlannedDay, plannedOdds } from './LadderPlan';
import { SkipAsk } from './Skipped';
import { skipPick } from '@/lib/skipForm';
import type { PlannedBet } from '@/lib/types';

/** Table rows, null when there is nothing to show, and whether any is a planned bet. `list`: the Planned tab (the form opens on every tab). */
export function usePlannedRows(list: boolean, text: string, cols: number): { rows: ReactNode; any: boolean } {
  const { plannedBets, savePlannedBet, removePlannedBet, planOpen, setPlanOpen, openNew, saveSkippedBet, undoGroup, notify, defaults, units } = useApp();
  const [editing, setEditing] = useState<string | null>(null);
  // BT-146: the one being skipped, waiting for its why
  const [skipping, setSkipping] = useState<string | null>(null);
  const skip = (p: PlannedBet, why: string) => {
    const v = skipPick(p, why, { book: defaults.book, sport: defaults.sport, money: defaults.money ?? 'real' }, units.unitSizes);
    if (!v.ok) return notify(v.error, 'error');
    setSkipping(null);
    void undoGroup(`Skipped: ${p.selection}`, undefined, async () => {
      removePlannedBet(p);
      saveSkippedBet(v.value);
    });
  };
  const shown = list ? plannedShown(plannedBets, text) : [];
  if (!planOpen && !shown.length) return { rows: null, any: false };
  const cell = 'border-y border-dashed border-zinc-700 px-2 py-1.5';
  const rows = (
    <>
      {planOpen && (
        <tr>
          <td />
          <td colSpan={cols - 1} className="px-2 py-2">
            <PlanForm stay startDay={formatDate(todayISO())} onSave={(p) => savePlannedBet({ ...p, createdAt: new Date().toISOString() })} onClose={() => setPlanOpen(false)} />
          </td>
        </tr>
      )}
      {shown.map((p) =>
        editing === p.id ? (
          <tr key={p.id}>
            <td />
            <td colSpan={cols - 1} className="px-2 py-2">
              <PlanForm
                pick={p}
                onSave={(next) => {
                  savePlannedBet({ ...p, ...next }, p);
                  setEditing(null);
                }}
                onClose={() => setEditing(null)}
              />
            </td>
          </tr>
        ) : (
          <tr key={p.id} className="align-top" data-testid="planned-bet">
            {/* as wide as a bet row's edge, so the columns are where the other tabs have them */}
            <td className={`${cell} border-l-[3px] border-l-zinc-700`} />
            <td className={cell}>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">Planned</span>
                <button type="button" className="min-w-0 text-left text-zinc-200 [overflow-wrap:anywhere] hover:underline" title="Change it" onClick={() => setEditing(p.id)}>
                  {p.selection}
                </button>
                <span className="text-xs">
                  <PlannedDay date={p.date} />
                </span>
              </span>
              {skipping === p.id && <SkipAsk onSkip={(why) => skip(p, why)} onClose={() => setSkipping(null)} />}
            </td>
            <td className={cell} />
            <td className={`${cell} text-right tabular-nums text-zinc-400`}>
              {/* "no odds yet" is wider than the column: it runs into the empty stake */}
              <span className={p.odds == null ? '-ml-10 whitespace-nowrap text-xs' : 'whitespace-nowrap'}>{plannedOdds(p)}</span>
            </td>
            <td className={cell} />
            <td className={cell} />
            <td className={`${cell} border-r text-right text-xs`}>
              <button type="button" className="rounded px-1.5 font-semibold text-indigo-200 hover:bg-indigo-600/30" title="Open the bet form with it; saving the bet takes it off the plan" onClick={() => openNew(pickForm([p]), undefined, undefined, undefined, p)}>
                Place
              </button>
              <button type="button" className="ml-1 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="You are not placing it: write down why" aria-label={`Skip ${p.selection}`} onClick={() => setSkipping(p.id)}>
                Skip
              </button>
              <button type="button" className="ml-1 rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Take it off the plan" aria-label={`Remove planned ${p.selection}`} onClick={() => removePlannedBet(p)}>
                ✕
              </button>
            </td>
          </tr>
        ),
      )}
      <tr aria-hidden>
        <td colSpan={cols} className="h-2.5 p-0" />
      </tr>
    </>
  );
  return { rows, any: shown.length > 0 };
}
