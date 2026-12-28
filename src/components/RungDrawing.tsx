// BT-280: a ladder's rung drawn from src/lib/rungDraw.ts: a pick with its odds, a combination's box, a dutch's "and/or" lines.
// Every size is in em, so whatever sets the type (src/components/LadderClimb.tsx) sizes all of it.

import { Fragment } from 'react';
import type { DrawnLine, NamePiece, RungDraw } from '@/lib/rungDraw';

/** BT-248: a rung's name, a pick that won in green and one that lost in red. */
export const Name = ({ pieces }: { pieces: NamePiece[] }) =>
  pieces.map((p, i) => (
    <span key={i} className={p.tone === 'won' ? 'text-emerald-400' : p.tone === 'lost' ? 'text-red-400' : undefined} data-tone={p.tone ?? undefined}>
      {p.text}
    </span>
  ));

const ODDS = 'whitespace-nowrap text-right tabular-nums text-zinc-300';

const Line = ({ line, plus = false }: { line: DrawnLine; plus?: boolean }) => (
  <>
    <span data-testid="rung-line">
      {plus && '+ '}
      <Name pieces={line.pieces} />
    </span>
    <span className={ODDS}>{line.odds}</span>
  </>
);

export function RungDrawing({ draw }: { draw: RungDraw }) {
  if (draw.kind === 'solo') {
    const [pick] = draw.lines;
    return (
      <span className="block text-center font-medium text-zinc-100" data-testid="rung-drawing" data-kind="solo">
        <Name pieces={pick!.pieces} />
        {pick!.odds && <span className={`ml-[0.6em] ${ODDS}`}>{pick!.odds}</span>}
      </span>
    );
  }
  const combo = draw.kind === 'combination';
  return (
    <span className={`mx-auto grid w-fit max-w-full grid-cols-[auto_auto] items-baseline gap-x-[0.9em] text-left font-medium text-zinc-100 ${combo ? 'rounded border border-zinc-500 bg-zinc-950/50 px-[0.6em] py-[0.25em]' : ''}`} data-testid="rung-drawing" data-kind={draw.kind}>
      {draw.lines.map((l, i) => (
        <Fragment key={i}>
          {!combo && i > 0 && <span className="col-span-2 text-center text-[max(9px,0.75em)] leading-[1.1] text-zinc-400">and/or</span>}
          <Line line={l} />
        </Fragment>
      ))}
      {draw.singles.map((l, i) => (
        <Line key={i} line={l} plus />
      ))}
      {combo && <span className="col-span-2 my-[0.2em] border-t border-zinc-600" />}
      <b>{combo ? 'Combined' : 'Dutch odds'}</b>
      <b className={`${ODDS} text-white`}>{draw.total}</b>
    </span>
  );
}
