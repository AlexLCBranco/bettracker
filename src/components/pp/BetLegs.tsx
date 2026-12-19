'use client';

// BT-136: betting a batch's legs for real: "Bet this" on a leg or a PP, tick boxes for several, and the mark of the bets
// already logged from a leg. Each opens the app's own bet form filled in (src/lib/ppBets.ts); nothing is saved here.

import { useState } from 'react';
import { useApp } from '@/components/AppProvider';
import { MONEY_TEXT } from '@/components/moneyStyle';
import { betLabel } from '@/lib/dutch';
import { formatMoney, formatOdds } from '@/lib/money';
import type { PPBatch, PPLeg } from '@/lib/pp';
import { betFromLegs, legPicks, type LegBet, type Pick1 } from '@/lib/ppBets';
import { RESULT_LABEL } from '@/lib/types';

/** Opens the bet form filled from the picks (`legs`: the batch's, or one PP's as it has them). */
export function useBetLegs(batch: PPBatch) {
  const { openNew } = useApp();
  return (legs: PPLeg[], picks: Pick1[], onSaved?: () => void) => {
    const filled = betFromLegs(batch, legs, picks);
    if (filled) openNew(filled.prefill, undefined, undefined, { source: filled.source, onSaved });
  };
}

export function BetThis({ batch, legs, what }: { batch: PPBatch; legs: PPLeg[]; what: string }) {
  const bet = useBetLegs(batch);
  const picks = legs.flatMap(legPicks);
  if (!picks.length) return null;
  return (
    <button
      type="button"
      className="whitespace-nowrap rounded border border-sky-800 px-1.5 py-0.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-600/30"
      title={`Log ${what} as a real bet: opens the bet form filled in`}
      aria-label={`Bet this: ${what}`}
      onClick={(e) => {
        e.stopPropagation();
        bet(legs, picks);
      }}
      data-testid="bet-this"
    >
      Bet this
    </button>
  );
}

/** What is ticked, and the button that bets it. Stays in view while scrolling the legs. */
export function PickBar({ batch, legs, picks, onClear }: { batch: PPBatch; legs: PPLeg[]; picks: Pick1[]; onClear(): void }) {
  const bet = useBetLegs(batch);
  const filled = betFromLegs(batch, legs, picks);
  if (!filled) return null;
  return (
    <div className="sticky top-16 z-20 flex w-fit flex-wrap items-center gap-3 rounded-md border border-sky-700 bg-zinc-900 px-3 py-1.5 text-sm shadow-lg" data-testid="pick-bar">
      <span className="tabular-nums text-zinc-200">
        {filled.legs} {filled.legs === 1 ? 'leg' : 'legs'} · {formatOdds(filled.odds, 2)}
        {filled.estimated && <span className="text-amber-300"> estimated</span>}
      </span>
      <button type="button" className="btn btn-primary py-0.5 text-xs" onClick={() => bet(legs, picks, onClear)}>
        {filled.legs === 1 ? 'Bet this' : 'Bet these'}
      </button>
      <button type="button" className="text-xs text-zinc-400 hover:text-white" onClick={onClear}>
        Clear
      </button>
    </div>
  );
}

/** The bets logged from a leg: one with its stake and odds, several as a count that lists them. Each opens its bet. */
export function BetMark({ on }: { on: LegBet[] }) {
  const { openEdit } = useApp();
  const [open, setOpen] = useState(false);
  if (!on.length) return null;
  const cls = 'rounded bg-emerald-500/15 px-1 text-[11px] font-semibold leading-4 text-emerald-300 hover:bg-emerald-500/30';
  const one = ({ bet, parts }: LegBet) => (
    <button
      key={bet.id}
      type="button"
      className={cls}
      title={`Your bet: ${betLabel(bet)}${parts.length ? ` (from this combo: ${parts.join(', ')})` : ''} · ${RESULT_LABEL[bet.result]} · click to open it`}
      onClick={(e) => {
        e.stopPropagation();
        openEdit(bet);
      }}
      data-testid="leg-bet"
    >
      Bet <span className={MONEY_TEXT[bet.money]}>{formatMoney(bet.stake, bet.money)}</span> @ {formatOdds(bet.odds, 2)}
    </button>
  );
  if (on.length === 1) return one(on[0]!);
  return (
    <>
      <button
        type="button"
        className={cls}
        aria-expanded={open}
        title="The bets logged from this leg"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        data-testid="leg-bets"
      >
        {on.length} bets
      </button>
      {open && on.map(one)}
    </>
  );
}

/** A tick box for a leg or a combo's part; `some`: a combo with only some of its parts ticked. */
export function PickBox({ on, some = false, label, onChange }: { on: boolean; some?: boolean; label: string; onChange(on: boolean): void }) {
  return (
    <input
      type="checkbox"
      className="cursor-pointer accent-sky-500"
      checked={on}
      ref={(el) => {
        if (el) el.indeterminate = some && !on;
      }}
      aria-label={label}
      title="Tick to bet it, alone or with other legs"
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}
