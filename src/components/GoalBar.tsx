// One goal bar of a ladder, drawn from a bar and its words. Plain (no app state, no money code): the betkit's ladder
// (src/betkit/Ladder.tsx, BT-147) draws it too.

import type { GoalBar } from '@/lib/ladderBars';

const FILL = { playing: 'bg-indigo-400', reached: 'bg-emerald-500', lost: 'bg-red-500/60', ended: 'bg-zinc-500' };
/** More rungs than this are one plain bar: the gaps would be all there is to see. */
const MAX_PIECES = 20;

/** Solid = secured, pale = where the rung being played takes it. */
export function GoalBarLine({ bar: b, text }: { bar: GoalBar; text: string }) {
  const pieces = b.kind === 'rungs' && b.goal <= MAX_PIECES ? b.goal : 1;
  return (
    <div className="my-1 flex max-w-md items-center gap-2" data-testid="goal-bar" data-kind={b.kind} data-state={b.state}>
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
}
