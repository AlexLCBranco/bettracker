'use client';

// BT-217: under the Overtime line: one line each for injuries, coaching decisions, undeniable bullshit and blowouts. The
// figures are src/lib/labelSummary.ts; a click on a count opens its bets (BT-214's popup).

import { useMemo } from 'react';
import { behindLabel, LABEL_LINE, LABEL_LINES, labelSummary, type LabelLine } from '@/lib/labelSummary';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import { BetsPopup } from './BetsPopup';
import { OnlyTag } from './OnlySituation';
import { useView } from './useView';

const figureName = (line: LabelLine) => `label|${line}`;

/** `bets`: on the page's scale (units or money), as `net` is; `money`: the same bets as they are saved. */
export function LabelLines({ bets, money, net, fmt }: { bets: Bet[]; money: Bet[]; net: number; fmt(n: number, signed?: boolean): string }) {
  const { dutchNotes, names } = useApp();
  const lines = useMemo(() => LABEL_LINES.map((line) => ({ line, s: labelSummary(line, bets, dutchNotes) })), [bets, dutchNotes]);
  const [picked, setPicked] = useView<LabelLine | null>('label-figure', null);
  const behind = useMemo(() => (picked ? behindLabel(picked, money, dutchNotes, names) : null), [picked, money, dutchNotes, names]);
  return (
    <>
      {lines.map(({ line, s }) => (
        <p key={line} data-testid="label-line" data-line={line}>
          <span className="font-semibold text-zinc-200">{LABEL_LINE[line].name}</span>
          <OnlyTag />{' '}
          {s.bets ? (
            <>
              ·{' '}
              <button type="button" className="tabular-nums underline decoration-zinc-600 underline-offset-2 hover:text-white" title="Show the bets behind it" aria-haspopup="dialog" aria-expanded={picked === line} data-figure={figureName(line)} onClick={() => setPicked(picked === line ? null : line)}>
                {s.bets} {s.bets === 1 ? 'bet' : 'bets'}
              </button>
              {s.lost > 0 && <> · lost <span className="tabular-nums text-red-400">{s.lost}</span></>}
              {s.won > 0 && <> · won <span className="tabular-nums text-emerald-400">{s.won}</span></>}
              {s.pending > 0 && <> · pending <span className="tabular-nums">{s.pending}</span></>}
              {s.parts.map((p) => (
                <span key={p.text}>
                  {' '}
                  · {p.text} <span className="tabular-nums text-zinc-200">{p.bets}</span>
                </span>
              ))}{' '}
              · {s.cost > 0 ? 'made' : 'cost'} <span className={`tabular-nums ${s.cost > 0 ? 'text-emerald-400' : s.cost < 0 ? 'text-red-400' : ''}`} data-testid="label-cost">{fmt(s.cost, true)}</span> · net {fmt(net, true)}, without them{' '}
              <span className="tabular-nums" data-testid="label-net-without">{fmt(net - s.cost, true)}</span>
            </>
          ) : (
            <span className="text-zinc-500">{LABEL_LINE[line].none}</span>
          )}
        </p>
      ))}
      {picked && behind && <BetsPopup key={picked} figure={figureName(picked)} of={behind} close={() => setPicked(null)} />}
    </>
  );
}
