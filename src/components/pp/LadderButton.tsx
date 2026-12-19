'use client';

// BT-137: "Start ladder" on a won PP (the app's bet form, with the Ladder tick and what the PP paid), replaced by the
// "Ladder" mark once there is one.

import { useApp } from '@/components/AppProvider';
import { useOpenLadder } from '@/components/useOpenLadder';
import { formatMoney, profitMoney } from '@/lib/money';
import { ladderFromPP } from '@/lib/ladderStart';
import type { PPBatch, TicketView } from '@/lib/pp';

export function LadderButton({ batch, view, ladderId }: { batch: PPBatch; view: TicketView; ladderId?: string }) {
  const { openNew, units } = useApp();
  const openLadder = useOpenLadder();
  const pp = `PP ${view.ticket.number}`;
  if (ladderId)
    return (
      <button
        type="button"
        className="rounded bg-indigo-500/15 px-1 text-[11px] font-semibold leading-4 text-indigo-200 hover:bg-indigo-500/30"
        title={`The ladder started from ${pp}: click to open it`}
        aria-label={`Open the ladder from ${pp}`}
        onClick={() => openLadder(ladderId)}
        data-testid="pp-ladder"
      >
        Ladder
      </button>
    );
  return (
    <button
      type="button"
      className="whitespace-nowrap rounded border border-indigo-700 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-600/30"
      title={`Start a ladder with the ${formatMoney(view.potential, profitMoney(batch.money))} ${pp} paid: opens the bet form filled in`}
      aria-label={`Start ladder from ${pp}`}
      onClick={() => {
        const from = ladderFromPP(view, batch, units.unitSizes.hypothetical);
        if (from) openNew(from.prefill, undefined, { goalRungs: null, goalAmount: null }, { source: from.source });
      }}
      data-testid="pp-start-ladder"
    >
      Start ladder
    </button>
  );
}
