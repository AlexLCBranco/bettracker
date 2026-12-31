// BT-348: a rollover's name or games on a day's panel: this day's first, the other days' after them, muted, each with its day.

import { Fragment } from 'react';
import type { DayPart } from '@/lib/dayPanel';

/** `sep`: between two pieces; `before`: before a piece's day. */
export function DayWords({ parts, sep, before }: { parts: DayPart[]; sep: string; before: string }) {
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p.day ? (
        <span className="font-normal text-zinc-500" data-testid="other-day">
          {i > 0 && sep}
          {p.text}
          <span className="whitespace-nowrap">{`${before}${p.day}`}</span>
        </span>
      ) : (
        `${i > 0 ? sep : ''}${p.text}`
      )}
    </Fragment>
  ));
}

/** "Brighton G + Brunson 6 4q pts · 18 Dec". */
export const DayTitle = ({ parts }: { parts: DayPart[] }) => <DayWords parts={parts} sep=" + " before=" · " />;
/** "Tottenham x Brighton · Knicks @ Wizards, 18 Dec". */
export const DayGames = ({ parts }: { parts: DayPart[] }) => <DayWords parts={parts} sep=" · " before=", " />;
