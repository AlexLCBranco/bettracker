'use client';

// BT-251: "1 ladder death" beside a record: its ladders are in no win or loss of it. A click opens the ladder.

import { Fragment } from 'react';
import { endPieces, type LadderEnd } from '@/lib/ladderEnds';
import { useOpenLadder } from './useOpenLadder';

/** `lead`: what goes before the line when there is one (" · "). `stack`: each way they ended on a line of its own (BT-319, a calendar day's corner). No button: it stands inside buttons (a calendar day). */
export function LadderEnds({ ends, lead, stack = false, className = '' }: { ends: LadderEnd[] | undefined; lead?: string; stack?: boolean; className?: string }) {
  const open = useOpenLadder();
  if (!ends?.length) return null;
  return (
    <>
      {lead}
      <span className={className} data-testid="ladder-ends">
        {endPieces(ends).map((p, i) => (
          <Fragment key={p.end}>
            {i > 0 && !stack && ' · '}
            <span
              role="link"
              tabIndex={0}
              className={`${stack ? 'block w-fit' : ''} cursor-pointer whitespace-nowrap hover:underline ${p.end === 'dead' ? 'text-red-400' : 'text-zinc-400'}`}
              title="Ladders have their own record, on the Ladders page: not a win or a loss here. Click to open it."
              onClick={(e) => (e.preventDefault(), e.stopPropagation(), open(p.id))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                e.stopPropagation();
                open(p.id);
              }}
              data-end={p.end}
            >
              {p.text}
            </span>
          </Fragment>
        ))}
      </span>
    </>
  );
}
