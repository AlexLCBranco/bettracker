// BT-171: a day's planned picks for the gauntlet whiteboard, one line each in the look of the day's rows (./Rows.tsx):
// one height, columns in line, a long text wraps and only its line grows. What it says is src/lib/plannedDay.ts.

import { TONE_RAIL } from '@/components/tone';
import type { PlannedLine } from '@/lib/plannedDay';
import { Pill } from './Cards';
import { A } from './Ladder';
import { ROW_HEIGHT } from './Rows';

/** The pick, its odds, what became of it, "Place", in CSS px. */
const COLUMNS = '300px 52px 84px 44px';

export function Planned({ picks }: { picks: PlannedLine[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-900 font-sans text-zinc-100" style={{ width: 'max-content' }} data-testid="planned-card">
      {picks.map((p) => (
        <div
          key={p.id}
          className={`grid items-center gap-x-3 border-t border-t-zinc-700 px-2.5 py-[3px] text-xs leading-[18px] tabular-nums [overflow-wrap:anywhere] ${TONE_RAIL[p.pill.tone]} ${p.state === 'not-placed' ? 'opacity-55' : ''}`}
          style={{ gridTemplateColumns: COLUMNS, minHeight: ROW_HEIGHT }}
          data-testid="planned-row"
          data-state={p.state}
        >
          <span className="text-[13px] font-semibold" data-col="bet">
            {p.url ? <A href={p.url} id="planned-bet">{p.text}</A> : p.text}
            {p.reason && <span className="block text-[11px] font-normal leading-4 text-zinc-300" data-testid="planned-why">{p.reason}</span>}
            {p.why && <span className="block text-[11px] font-normal leading-4 text-zinc-400">{p.why}</span>}
          </span>
          <span className="text-right text-zinc-400" data-col="odds">{p.odds}</span>
          <span data-col="state">
            <Pill pill={p.pill} small />
          </span>
          <span className="text-right" data-col="place">{p.place && <A href={p.place} id="planned-place">Place</A>}</span>
        </div>
      ))}
      {!picks.length && (
        <div className="flex items-center px-3 text-xs text-zinc-400" style={{ width: 340, minHeight: ROW_HEIGHT }} data-testid="planned-empty">
          No picks planned for this day
        </div>
      )}
    </div>
  );
}
