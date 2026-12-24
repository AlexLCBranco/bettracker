'use client';

// BT-195: the wins banked on a calendar day (src/lib/bankedDays.ts): the line with their odds, and the list behind it.

import { Fragment } from 'react';
import { useApp } from './AppProvider';
import { bankedOdds, bankedPieces, waitingTotals, type BankedWin } from '@/lib/bankedDays';
import { nameOf } from '@/lib/cards';
import { dutchName } from '@/lib/dutchName';
import type { Money } from '@/lib/types';

interface LineProps {
  wins: BankedWin[];
  /** A week or a month: count, average, lowest and highest, however few. */
  sum?: boolean;
  /** The day panel: every win's odds, however many. */
  all?: boolean;
  className?: string;
  testId: string;
  onPoint?(on: boolean): void;
}

/** "3 banked · 1.40 1.50 1.60", running text (a low cell has it on the record's own line): it wraps between its pieces, never inside one. */
export function BankedLine({ wins, sum, all, className = '', testId, onPoint }: LineProps) {
  if (!wins.length) return null;
  const o = bankedOdds(wins)!;
  const pieces = all ? [`${o.count} banked ·`, ...o.odds, ...(o.count > 1 ? [`· avg ${o.avg}`] : [])] : bankedPieces(wins, sum);
  return (
    <span className={`tabular-nums text-sky-300 ${className}`} onMouseEnter={onPoint && (() => onPoint(true))} onMouseLeave={onPoint && (() => onPoint(false))} data-testid={testId}>
      {pieces.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="whitespace-nowrap">{p}</span>
        </Fragment>
      ))}
    </span>
  );
}

const FATE_TONE: Record<BankedWin['fates'][number], string> = { 'still riding': 'text-sky-300', 'won later': 'text-emerald-400', 'lost later': 'text-red-400', 'came back even': 'text-zinc-400' };

/** Each banked win: what it was, its odds, what became of it and the money still waiting. */
export function BankedList({ wins, fmt }: { wins: BankedWin[]; fmt(n: number, signed?: boolean, money?: Money): string }) {
  const { names, dutchNotes } = useApp();
  const title = ({ bets }: BankedWin) => (bets.length > 1 ? dutchName(dutchNotes[bets[0]!.dutchId ?? ''], bets, names) : nameOf(bets[0]!, names));
  // no sign: it is money waiting, not profit
  const amounts = (w: BankedWin[]) => waitingTotals(w).map((t) => fmt(t.amount, false, t.money)).join(' + ');
  const total = amounts(wins);
  return (
    <div className="tabular-nums">
      {wins.map((w) => (
        <div key={w.key} className="flex items-baseline gap-2 border-t border-zinc-800 py-0.5" data-testid="banked-win">
          <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">
            {title(w)}
            {w.leg > 1 && <span className="whitespace-nowrap text-zinc-500"> · leg {w.leg}</span>}
          </span>
          <span className="shrink-0 font-semibold text-zinc-100">{w.odds.toFixed(2)}</span>
          <span className="w-20 shrink-0 text-right">
            {w.fates.map((f) => (
              <span key={f} className={`block ${FATE_TONE[f]}`}>
                {f}
              </span>
            ))}
          </span>
        </div>
      ))}
      {total && (
        <div className="flex justify-between gap-2 border-t border-zinc-700 pt-1 text-sky-300" data-testid="banked-waiting">
          <span>Waiting for a next bet</span>
          <span className="whitespace-nowrap font-semibold">{total}</span>
        </div>
      )}
    </div>
  );
}
