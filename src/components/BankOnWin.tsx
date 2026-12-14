'use client';

// BT-87: the "banks on win" mark on a pending bet set to bank itself when it wins; a click turns it off.
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';

export function BankOnWinMark({ bet }: { bet: Bet }) {
  const { update } = useApp();
  return (
    <button
      type="button"
      className="ml-1.5 inline-block whitespace-nowrap rounded border border-teal-400/40 px-1 align-[1px] text-[10px] font-semibold leading-4 text-teal-300 hover:bg-teal-400/15"
      title="Banks on win: when this bet wins it goes to Banked by itself, ready for its next leg. Click to turn it off"
      aria-label="Banks on win: turn it off"
      data-testid="bank-on-win"
      onClick={(e) => {
        e.stopPropagation();
        void update(bet.id, { bankOnWin: false }, { label: 'Bank on win turned off' }).catch(() => undefined);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      ⤴ banks on win
    </button>
  );
}

/** The tick on the new-bet form and next to quick add. Off (and greyed) for a bet it cannot apply to. */
export function BankOnWinTick({ on, allowed, onChange, compact }: { on: boolean; allowed: boolean; onChange(on: boolean): void; compact?: boolean }) {
  return (
    <label
      className={`flex w-fit shrink-0 items-center gap-1.5 ${compact ? 'text-xs' : 'text-sm'} ${allowed ? 'text-zinc-300' : 'text-zinc-600'}`}
      title={allowed ? 'When this bet wins it is banked by itself (Banked), ready for its next leg' : 'Only for a bet under shot odds (1.80), not bonus money, a ladder or a dutch split'}
    >
      <input type="checkbox" checked={on && allowed} disabled={!allowed} onChange={(e) => onChange(e.target.checked)} aria-label="Bank it if it wins" />
      {compact ? 'Bank if it wins' : 'Bank it if it wins'}
    </label>
  );
}
