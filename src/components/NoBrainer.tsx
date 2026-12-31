'use client';

import { useApp } from './AppProvider';
import { groupNoBrainer, markBet, markLeg } from '@/lib/noBrainer';
import { pickMarks } from '@/lib/pickMarks';
import type { Bet, Leg } from '@/lib/types';
import { MarkChips } from './MarkChip';

// BT-44: the "no brainer" mark, a yellow chip (owner, 2026-11-27; labels are red). BT-222: the chip is all of it, the row has no fill of its own.

export const isNoBrainer = (bets: Pick<Bet, 'noBrainer'>[]) => bets.some((b) => b.noBrainer);

export function NoBrainerChip() {
  return (
    <span className="ml-1.5 inline-block whitespace-nowrap rounded bg-yellow-400/25 px-1 align-[1px] text-[10px] font-bold uppercase leading-4 tracking-wide text-yellow-200" title="No brainer" data-testid="no-brainer-chip">
      No brainer
    </span>
  );
}

/** BT-339: the chip, and beside it what other no brainers there are on the same thing. `bets`: the row's, or one leg of it. */
export function NoBrainerMarks({ bets, leg }: { bets?: Bet[]; leg?: Leg }) {
  const { bets: all, nba, sameNames } = useApp();
  return (
    <>
      <NoBrainerChip />
      <MarkChips marks={pickMarks(all, nba.teams, sameNames).of(leg ? [{ legs: [leg] }] : (bets ?? []))} />
    </>
  );
}

/** A row's bets: a ladder's or rollover's go by every one of them, a dutch's by any. */
const isOn = (bets: Bet[]) => groupNoBrainer(bets, bets.length > 0 && bets.every((b) => b.rolloverId));

/** Turns the mark on or off for a row's bets (a dutch or a ladder: all its bets; a combination: all its legs), as one undo step. */
export function useToggleNoBrainer() {
  const { update, undoGroup } = useApp();
  return (bets: Bet[]) => {
    const on = !isOn(bets);
    return undoGroup(on ? 'Marked no brainer' : 'No brainer removed', undefined, () => Promise.all(bets.map((b) => update(b.id, markBet(b, on), {}).catch(() => undefined))));
  };
}

/** The row's one-click toggle, next to "+ label / result". */
export function NoBrainerButton({ bets }: { bets: Bet[] }) {
  const toggle = useToggleNoBrainer();
  return <NBButton on={isOn(bets)} what="no brainer" onClick={() => void toggle(bets)} />;
}

/** One leg's mark on or off: its bet is a no brainer once every leg is. */
export function useToggleLegNoBrainer() {
  const { update } = useApp();
  return (bet: Bet, index: number) => {
    const on = !!bet.legs[index]?.noBrainer;
    void update(bet.id, markLeg(bet, index, !on), { label: on ? 'No brainer removed from a leg' : 'Leg marked no brainer' }).catch(() => undefined);
  };
}

/** One leg's toggle. */
export function LegNoBrainerButton({ bet, index }: { bet: Bet; index: number }) {
  const toggle = useToggleLegNoBrainer();
  const on = !!bet.legs[index]?.noBrainer;
  return <NBButton on={on} what={`leg ${index + 1} no brainer`} onClick={() => toggle(bet, index)} />;
}

function NBButton({ on, what, onClick }: { on: boolean; what: string; onClick(): void }) {
  return (
    <button
      className={`whitespace-nowrap rounded px-0.5 py-0.5 text-[11px] hover:bg-zinc-800 ${on ? 'text-yellow-300 hover:text-white' : 'text-zinc-500 hover:text-white'}`}
      title={on ? 'Remove the no brainer mark' : 'Mark as a no brainer'}
      aria-label={`${on ? 'Remove' : 'Mark'} ${what}`}
      aria-pressed={on}
      data-testid="toggle-no-brainer"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      NB
    </button>
  );
}
