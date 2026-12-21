'use client';

import { goalBars, goalBarText, rungBar, type LegMark } from '@/lib/ladderBars';
import { formatMoney } from '@/lib/money';
import type { Bet } from '@/lib/types';

const MARK: Record<LegMark, string> = { won: 'bg-emerald-500', lost: 'bg-red-500', void: 'bg-zinc-500', open: 'bg-zinc-800' };
const FILL = { playing: 'bg-indigo-400', reached: 'bg-emerald-500', lost: 'bg-red-500/60', ended: 'bg-zinc-500' };
/** More rungs than this are one plain bar: the gaps would be all there is to see. */
const MAX_PIECES = 20;

/** A rung's legs: one piece each, coloured as it settles. */
export function RungBar({ bet }: { bet: Bet }) {
  const { marks, done } = rungBar(bet);
  return <MarkBar marks={marks} label="Rung progress" text={`${done} of ${marks.length} ${marks.length === 1 ? 'leg' : 'legs'} done`} testId="rung-bar" />;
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

/** The whole ladder toward its goal: solid = secured, pale = where the rung being played takes it. Nothing without a goal. */
export function GoalBars({ chain }: { chain: Bet[] }) {
  return goalBars(chain).map((b) => {
    const text = goalBarText(b, formatMoney);
    const pieces = b.kind === 'rungs' && b.goal <= MAX_PIECES ? b.goal : 1;
    return (
      <div key={b.kind} className="my-1 flex max-w-md items-center gap-2" data-testid="goal-bar" data-kind={b.kind} data-state={b.state}>
        <div className="flex h-2 flex-1 gap-0.5" role="progressbar" aria-label={b.kind === 'rungs' ? 'Ladder progress in rungs' : 'Ladder progress in money'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.percent} aria-valuetext={text} title={b.state === 'playing' && b.next > b.done ? `${Math.floor(b.next * 100 + 1e-9)}% if this rung wins` : undefined}>
          {Array.from({ length: pieces }, (_, i) => {
            const width = (x: number) => `${Math.max(0, Math.min(1, x * pieces - i)) * 100}%`;
            return (
              <span key={i} className="relative flex-1 overflow-hidden rounded-full bg-zinc-800">
                {b.state === 'playing' && <span className="absolute inset-y-0 left-0 bg-indigo-400/30" style={{ width: width(b.next) }} />}
                <span className={`absolute inset-y-0 left-0 ${FILL[b.state]}`} style={{ width: width(b.done) }} />
              </span>
            );
          })}
        </div>
        <span className="shrink-0 text-[11px] leading-4 tabular-nums text-zinc-300">{text}</span>
      </div>
    );
  });
}
