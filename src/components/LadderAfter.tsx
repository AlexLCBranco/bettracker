'use client';

import { useState } from 'react';
import { afterText, ladderAfter } from '@/lib/ladderAfter';
import { plannedOf } from '@/lib/ladderPlan';
import { formatMoney } from '@/lib/money';
import { PICK_RESULTS, type Bet, type PickResult, type PlannedPick } from '@/lib/types';
import { useApp } from './AppProvider';
import { MarkBar } from './LadderBars';
import { PlanForm, PlannedDay, PlannedOdds, PlannedWhy } from './LadderPlan';
import type { Rollover } from './useRollover';

const RESULT: Record<PickResult, { label: string; on: string }> = {
  won: { label: 'Won', on: 'bg-emerald-500/20 text-emerald-300' },
  lost: { label: 'Lost', on: 'bg-red-500/20 text-red-300' },
  void: { label: 'Void', on: 'bg-zinc-600/40 text-zinc-100' },
};

/**
 * A ladder that is over: the picks that would have come next, settled one by one to see where it would have gone
 * (src/lib/ladderAfter.ts). They count nowhere; the ones still to play can start a new ladder.
 */
export function LadderAfter({ chain, rollover }: { chain: Bet[]; rollover: Rollover }) {
  const { bets } = useApp();
  // the pick being typed: 'new', or the id of the one being changed
  const [typing, setTyping] = useState<string | null>(null);
  const after = ladderAfter(chain, bets);
  // money that was taken: only when picks were left on it
  if (!after || (!after.lost && !after.steps.length && !typing)) return null;
  const picks = plannedOf(chain);
  const put = (p: PlannedPick, label: string) => rollover.setPlanned(chain, picks.some((x) => x.id === p.id) ? picks.map((x) => (x.id === p.id ? p : x)) : [...picks, p], label);
  const mark = (p: PlannedPick, r: PickResult) => {
    const { result, ...rest } = p;
    put(result === r ? rest : { ...rest, result: r }, result === r ? `Result cleared: ${p.selection}` : `Woulda ${r === 'void' ? 'been void' : r}: ${p.selection}`);
  };
  const startable = picks.filter((p) => !p.result && p.odds != null).length;
  const n = after.steps.length;
  const reached = after.steps.filter((x) => x.state === 'won' || x.state === 'void').length;
  return (
    <div className="mt-1.5 space-y-1 border-l-2 border-dashed border-indigo-400/40 pl-2 text-xs" data-testid="ladder-after" onClick={(e) => e.stopPropagation()}>
      {(n > 0 || typing) && (
        <div className="font-semibold text-indigo-200" title="Never placed: it counts in no total">
          {after.lost ? 'If it had kept going' : 'If you had let it ride'}
        </div>
      )}
      {after.steps.map(({ pick: p, rung, amount, state }) =>
        typing === p.id ? (
          <PlanForm
            key={p.id}
            pick={p}
            onSave={(next) => {
              put(next, `Pick changed: ${next.selection}`);
              setTyping(null);
            }}
            onClose={() => setTyping(null)}
          />
        ) : (
          <div key={p.id} className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded border border-dashed border-zinc-700 px-2 py-1 ${state === 'after' ? 'opacity-60' : ''}`} data-testid="planned-pick" data-state={state}>
            <span className="text-[10px] font-bold uppercase tracking-wide text-zinc-400">Rung {rung}</span>
            <button type="button" className="min-w-0 text-left text-zinc-200 [overflow-wrap:anywhere] hover:underline" title="Change it" onClick={() => setTyping(p.id)}>
              {p.selection}
            </button>
            <span className="tabular-nums text-zinc-400"><PlannedOdds p={p} /></span>
            <PlannedDay date={p.date} settled={!!p.result} />
            {state === 'lost' ? (
              <span className="text-red-400">→ ✕</span>
            ) : (
              amount != null && (
                <span className={`tabular-nums ${state === 'open' ? 'text-zinc-400' : 'text-indigo-200'}`} title={state === 'open' ? 'What the ladder would hold if it wins' : 'What the ladder would hold'} data-testid="after-amount">
                  → {formatMoney(amount, after.money)}
                </span>
              )
            )}
            <span className="ml-auto flex flex-wrap items-center gap-1">
              {PICK_RESULTS.map((r) => (
                <button key={r} type="button" className={`rounded px-1.5 font-semibold ${p.result === r ? RESULT[r].on : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'}`} aria-pressed={p.result === r} aria-label={`${p.selection}: ${RESULT[r].label}`} title={p.result === r ? 'Clear its result' : `This pick ${r === 'void' ? 'was void' : r}`} onClick={() => mark(p, r)}>
                  {RESULT[r].label}
                </button>
              ))}
              {!p.result && (
                <button type="button" className="rounded px-1.5 font-semibold text-indigo-200 hover:bg-indigo-600/30" title="Start a new ladder with this pick; the others still to play go with it" onClick={() => rollover.startFromPlan(chain, [p])}>
                  Start new ladder
                </button>
              )}
              <button type="button" className="rounded px-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white" title="Take it off" aria-label={`Remove ${p.selection}`} onClick={() => rollover.setPlanned(chain, picks.filter((x) => x.id !== p.id), `Taken off: ${p.selection}`)}>
                ✕
              </button>
            </span>
            <PlannedWhy p={p} />
          </div>
        ),
      )}
      {n > 0 && <MarkBar marks={after.steps.map((x) => (x.state === 'after' ? 'open' : x.state))} label="Rungs it would have climbed" text={`${reached} more ${reached === 1 ? 'rung' : 'rungs'} climbed`} testId="after-bar" />}
      {(n > 0 || typing) && (
        <div className={after.died ? 'text-red-300' : 'text-zinc-300'} data-testid="after-text">
          {afterText(after, formatMoney)}
        </div>
      )}
      {typing === 'new' ? (
        <PlanForm onSave={(p) => put(p, `Would have come next: ${p.selection}`)} onClose={() => setTyping(null)} stay add="Add" />
      ) : (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="rounded border border-dashed border-zinc-700 px-1.5 text-[11px] leading-5 text-zinc-300 hover:border-zinc-500 hover:text-white" title="Add the picks you would have put on next and see where the ladder would have gone; it counts in no total" onClick={() => setTyping('new')} data-testid="after-add">
            {n ? '+ Next pick' : '+ What if it had kept going?'}
          </button>
          {startable > 1 && (
            <button type="button" className="ml-auto rounded border border-indigo-500/50 px-1.5 font-semibold leading-5 text-indigo-200 hover:bg-indigo-600/30" title="Start a new ladder with every pick still to play on its first rung" onClick={() => rollover.placeAll(chain)} data-testid="place-all">
              Start new ladder with all
            </button>
          )}
        </div>
      )}
    </div>
  );
}
