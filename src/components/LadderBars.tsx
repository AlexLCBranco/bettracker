'use client';

import { barText, dutchBar, goalBars, goalBarText, rungBar, type LegMark } from '@/lib/ladderBars';
import { formatMoney } from '@/lib/money';
import type { Bet } from '@/lib/types';
import { GoalBarLine } from './GoalBar';

const MARK: Record<LegMark, string> = { won: 'bg-emerald-500', lost: 'bg-red-500', void: 'bg-zinc-500', open: 'bg-zinc-800' };

/** A rung's legs: one piece each, coloured as it settles. Given a dutch's `splits` (BT-197), the dutch is one of them. Nothing for a single leg (BT-270). */
export function RungBar({ bet, splits }: { bet: Bet; splits?: Bet[] }) {
  const bar = splits ? dutchBar(splits) : rungBar(bet);
  const text = barText(bar);
  return text && <div data-rung-more><MarkBar marks={bar.marks} label="Rung progress" text={text} testId="rung-bar" /></div>;
}

/** One piece per mark, with the words next to it. */
export function MarkBar({ marks, label, text, testId }: { marks: LegMark[]; label: string; text: string; testId: string }) {
  const done = marks.filter((m) => m !== 'open').length;
  return (
    <div className="mt-1 flex max-w-xs items-center gap-2" data-testid={testId}>
      <div className="flex h-1.5 flex-1 gap-0.5" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={marks.length} aria-valuenow={done} aria-valuetext={text}>
        {marks.map((m, i) => (
          <span key={i} className={`flex-1 rounded-full ${MARK[m]}`} data-mark={m} />
        ))}
      </div>
      <span className="shrink-0 text-[11px] leading-4 tabular-nums text-zinc-400">{text}</span>
    </div>
  );
}

/** The whole ladder toward its goal, one bar per goal. Nothing without a goal. */
export function GoalBars({ chain }: { chain: Bet[] }) {
  return goalBars(chain).map((b) => <GoalBarLine key={b.kind} bar={b} text={goalBarText(b, formatMoney)} />);
}
