'use client';

// A banked shot split in halves (src/lib/splitShot.ts): the "1/2" mark on each part, and in the Bets log the line over
// them that says what the one shot was; "2 halves" while the two are drawn as one (BT-149).
import { formatMoney, formatOdds } from '@/lib/money';
import { partOf, splitOriginal } from '@/lib/splitShot';
import type { Bet } from '@/lib/types';
import { formatUnits } from '@/lib/units';
import { useApp } from './AppProvider';
import { useUnitsView } from './Money';

export function PartChip({ bets }: { bets: Bet[] }) {
  const { bets: all } = useApp();
  const p = partOf(bets, all);
  if (!p) return null;
  return (
    <span className="ml-1 inline-block whitespace-nowrap rounded border border-zinc-600 px-1 text-[10px] font-bold leading-4 text-zinc-300" title={`Part ${p.at} of ${p.of} of a banked shot that was split; each part is a bet of its own`} data-testid="part-chip">
      {p.at}/{p.of}
    </span>
  );
}

/** BT-149: in place of "1/2" and "2/2" while the two halves are drawn as one. */
export function HalvesChip() {
  return (
    <span className="ml-1 inline-block whitespace-nowrap rounded border border-zinc-600 px-1 text-[10px] font-bold leading-4 text-zinc-300" title="A banked shot split in two halves, the same so far: each is a bet of its own, and every amount here is one half's. A change goes on the first half, and they are two rows again" data-testid="halves-chip">
      2 halves
    </span>
  );
}

/** What the one shot was, before it was split: "Split shot: H$ 2.000,00 @ 1.70 → H$ 3.400,00" without its first words. */
export function useSplitWas(): (group: string) => string {
  const { bets: all } = useApp();
  const [unitsView] = useUnitsView();
  return (group) => {
    const o = splitOriginal(group, all);
    if (!o) return '';
    const amount = (n: number) => (unitsView && o.unitSize ? formatUnits(n / o.unitSize) : formatMoney(n, o.money));
    return `${amount(o.stake)} @ ${formatOdds(o.odds, 2)} → ${amount(o.paid)}`;
  };
}

export function SplitLine({ group, cols }: { group: string; cols: number }) {
  const was = useSplitWas()(group);
  if (!was) return null;
  return (
    <tr className="bg-zinc-900/60" data-testid="split-line">
      <td />
      <td colSpan={cols - 1} className="px-2 py-1 text-xs text-zinc-400" title="The bet as it was placed, before its banked amount was split">
        Split shot: {was}
      </td>
    </tr>
  );
}

/** BT-212: two identical bets logged with one save, drawn as one row while they stay the same. */
export function TwiceChip() {
  return (
    <span className="ml-1 inline-block whitespace-nowrap rounded border border-amber-400/60 bg-amber-400/10 px-1 text-[10px] font-bold leading-4 text-amber-200" title="2 identical bets, each one its own in every count and total; the amounts here are one bet's. A change goes on both; banking, rolling on, a cash-out and a delete ask whether it is both or one" data-testid="twice-chip">
      ×2
    </span>
  );
}
