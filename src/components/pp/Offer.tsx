'use client';

// BT-136: a result marked on a PP batch's leg, or on the bet logged from it, offered to the other side. Never done by
// itself: the bet may be at another line. It says what it would do from how both are now, and goes when there is nothing
// left to say (the result was undone, or is there already).

import { useEffect, useMemo } from 'react';
import { useApp } from '@/components/AppProvider';
import { betChanges, legFromBet } from '@/lib/ppBets';
import type { PPLeg } from '@/lib/pp';

const STAYS_MS = 20_000;

export function ResultOffer() {
  const { ppOffer: offer, acceptOffer, closeOffer, bets, batches } = useApp();
  const at = offer?.at;
  useEffect(() => {
    if (at == null) return;
    const t = setTimeout(closeOffer, STAYS_MS);
    return () => clearTimeout(t);
    // a new result starts the time again; closeOffer is new on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const say = useMemo(() => {
    if (!offer) return null;
    const legs: PPLeg[] = [];
    const on = new Set<string>();
    for (const r of offer.refs) {
      const batch = batches.find((b) => b.id === r.batch);
      const leg = batch?.legs.find((l) => l.id === r.leg);
      if (!batch || !leg) continue;
      if (offer.to === 'bets') {
        const { bets: touched } = betChanges(bets, r.batch, leg);
        if (!touched.length) continue;
        legs.push(leg);
        for (const b of touched) on.add(b.id);
      } else {
        const bet = bets.find((b) => b.id === r.bet);
        const next = bet && legFromBet(bet, r.batch, leg);
        if (!next) continue;
        if (!legs.some((l) => l.id === leg.id)) legs.push(next);
        on.add(batch.name);
      }
    }
    if (!legs.length) return null;
    const one = legs.length === 1 ? legs[0]! : null;
    const what = one ? `${one.selection || 'Leg'}: ${one.result === 'pending' ? 'part void' : one.result}` : `${legs.length} legs settled`;
    const it = one ? 'it' : 'them';
    const where = offer.to === 'bets' ? (on.size === 1 ? 'your bet' : `your ${on.size} bets`) : on.size === 1 ? 'the PP batch' : 'the PP batches';
    return { what, label: `Also mark ${it} on ${where}`, title: legs.map((l) => `${l.selection}: ${l.result === 'pending' ? 'part void' : l.result}`).join('\n') };
  }, [offer, bets, batches]);

  if (!say) return null;
  return (
    <div role="status" aria-label="Result offer" className="fixed bottom-[4.5rem] left-6 z-50 flex max-w-[calc(100vw-3rem)] items-center gap-3 rounded-md border border-sky-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-100 shadow-lg" data-testid="result-offer">
      <span className="min-w-0 truncate" title={say.title}>
        {say.what}
      </span>
      <button type="button" className="whitespace-nowrap font-semibold text-sky-300 hover:text-sky-200" onClick={acceptOffer}>
        {say.label}
      </button>
      <button type="button" className="text-zinc-400 hover:text-white" aria-label="Dismiss the offer" onClick={closeOffer}>
        ✕
      </button>
    </div>
  );
}
