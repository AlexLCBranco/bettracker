import { Fragment } from 'react';
import { formatDayHeader } from '@/lib/dates';
import type { SettlePart } from '@/lib/settleWhen';

/** BT-211: the line over the Open tab's table: how many bets settle today and when the next ones do. A part goes to its day. */
export function SettleWhen({ parts, onDay }: { parts: SettlePart[]; onDay(date: string): void }) {
  return (
    <p className="px-2 text-sm text-zinc-300" data-testid="settle-when">
      {parts.length === 0 && 'Nothing to settle.'}
      {parts.map(({ text, day }, i) => (
        <Fragment key={text}>
          {i > 0 && <span className="text-zinc-500"> · </span>}
          {day ? (
            <button className="tabular-nums hover:text-white hover:underline" title={`Go to ${formatDayHeader(day)}`} onClick={() => onDay(day)}>
              {text}
            </button>
          ) : (
            <span className="tabular-nums">{text}</span>
          )}
        </Fragment>
      ))}
    </p>
  );
}
