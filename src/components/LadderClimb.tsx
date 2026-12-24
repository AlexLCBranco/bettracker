'use client';

// BT-213: "The climb": one ladder's money, rung after rung, toward its goal. Drawn from src/lib/ladderClimb.ts.

import { rungNames } from '@/lib/dutchName';
import { climbText, ladderClimb, type ClimbStep } from '@/lib/ladderClimb';
import type { LadderItem } from '@/lib/ladderLog';
import { formatMoney } from '@/lib/money';
import type { Money } from '@/lib/types';
import { useApp } from './AppProvider';

/** More steps than this have no room for an amount each: only the last one has it, the others say it on hover. */
const LABELLED = 5;

const LINE: Record<ClimbStep['kind'], string> = { start: 'stroke-indigo-400', done: 'stroke-indigo-400', playing: 'stroke-indigo-300', lost: 'stroke-red-500' };

/** An amount in a sentence: never split over two lines. */
const unbroken = (n: number, m: Money) => formatMoney(n, m).replace(/ /g, '\u00a0');

function stepTitle(s: ClimbStep): string {
  const amount = formatMoney(s.amount, s.money);
  const what = { start: `Start: ${amount}`, done: `Rung ${s.rung}: ${amount} after it`, playing: `Rung ${s.rung}, being played: pays ${amount}`, lost: `Rung ${s.rung}: lost` }[s.kind];
  return s.added ? `${what} · ${formatMoney(s.added, s.money)} added` : what;
}

export function LadderClimb({ item }: { item: LadderItem }) {
  const { dutchNotes, names } = useApp();
  const { steps, goal, top } = ladderClimb(item);
  const n = steps.length;
  const part = (amount: number) => (top > 0 ? (amount / top) * 100 : 0);
  const added = steps.filter((s) => s.added);
  return (
    <section className="card p-4" aria-label="The climb" data-testid="ladder-climb" data-ladder={item.id}>
      <h2 className="font-semibold">The climb</h2>
      <p className="text-xs text-zinc-400 [overflow-wrap:anywhere]" data-testid="climb-name">
        {rungNames(item.summary.bets, dutchNotes, names).join(' → ')}
      </p>
      {goal && (
        <p className="mt-3 flex items-center justify-end gap-2 text-xs tabular-nums text-zinc-300" data-testid="climb-goal">
          <span aria-hidden className="w-5 border-t border-dashed border-emerald-400" />
          Goal {formatMoney(goal.amount, goal.money)}
        </p>
      )}
      {/* the room over the plot is for the amount on the highest step */}
      <div className={added.length ? 'pt-9' : 'pt-5'}>
        <div className="relative h-44 border-b border-zinc-700">
          <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${n} 100`} preserveAspectRatio="none" fill="none" strokeWidth={2}>
            {steps.map((s, i) => {
              const y = 100 - part(s.amount);
              const from = i ? 100 - part(steps[i - 1]!.amount) : y;
              return (
                <g key={s.rung}>
                  {(s.kind === 'start' || s.kind === 'done') && <rect x={i} y={y} width={1} height={100 - y} className="fill-indigo-400/15" />}
                  <path d={`M${i} ${from}V${y}H${i + 1}`} vectorEffect="non-scaling-stroke" strokeDasharray={s.kind === 'playing' ? '2 4' : undefined} className={LINE[s.kind]} />
                </g>
              );
            })}
            {goal && <path d={`M0 ${100 - part(goal.amount)}H${n}`} vectorEffect="non-scaling-stroke" strokeWidth={1} strokeDasharray="6 4" className="stroke-emerald-400" data-testid="climb-goal-line" />}
          </svg>
          <ol className="absolute inset-0 flex">
            {steps.map((s, i) => {
              const last = i === n - 1;
              const align = i === 0 ? 'left-0' : last ? 'right-0' : 'left-1/2 -translate-x-1/2';
              return (
                <li key={s.rung} className="relative flex-1 hover:bg-white/5" title={stepTitle(s)} data-testid="climb-step" data-kind={s.kind} data-amount={s.amount}>
                  <span className="sr-only">{stepTitle(s)}</span>
                  <span aria-hidden className={`absolute mb-1 whitespace-nowrap text-center text-[11px] leading-4 tabular-nums text-zinc-200 ${align}`} style={{ bottom: `${part(s.amount)}%` }}>
                    {s.added > 0 && (
                      <span className="block text-indigo-200" data-testid="climb-added">
                        {n <= LABELLED || last ? `+${formatMoney(s.added, s.money)}` : '+'}
                      </span>
                    )}
                    {(n <= LABELLED || last) && <span className={s.kind === 'lost' ? 'text-red-400' : ''}>{s.kind === 'lost' ? 'Lost' : formatMoney(s.amount, s.money)}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
        <div aria-hidden className="flex text-center text-[11px] leading-5 text-zinc-500">
          {steps.map((s) => (
            <span key={s.rung} className="min-w-0 flex-1">
              {s.rung ? (n <= LABELLED ? `Rung ${s.rung}` : s.rung) : n <= 2 * LABELLED ? 'Start' : ''}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-zinc-200" data-testid="climb-text">
        {climbText(item, unbroken)}
      </p>
      {added.length > 0 && (
        <p className="mt-1 text-xs text-zinc-400" data-testid="climb-added-text">
          Added on the way: {added.map((s) => `${formatMoney(s.added, s.money)} at rung ${s.rung}`).join(' · ')}
        </p>
      )}
    </section>
  );
}
