'use client';

// BT-344: "Cover from banked": the banked wins a cash-out below its stake can take its missing part from. The rules are src/lib/cover.ts.
import { useEffect } from 'react';
import { canUncover, coverAmount, coverOffers, coveredText, gaveText, missingOf, withOffer, type CoverOffer } from '@/lib/cover';
import { tidyText } from '@/lib/tidy';
import { betLabel } from '@/lib/dutch';
import { formatOdds } from '@/lib/money';
import type { Bet } from '@/lib/types';
import { useApp } from './AppProvider';
import type { MenuItem } from './RowMenu';

/** What a bet's row has of it: whether something can cover it, its menu items, and the line that says where the money went. */
export function useCover() {
  const { allBets, units, update, askCover, names } = useApp();
  const name = (b: Bet) => tidyText(b.betText || betLabel(b), names);
  return {
    can: (b: Bet) => coverOffers(b, allBets, units.unitSizes).length > 0,
    open: (b: Bet) => askCover(b.id),
    items: (b: Bet): MenuItem[] => [
      ...(coverOffers(b, allBets, units.unitSizes).length ? [{ label: 'Cover from banked…', icon: '⤵', onClick: () => askCover(b.id) }] : []),
      ...(canUncover(b, allBets) ? [{ label: 'Take the cover off', icon: '↺', onClick: () => void update(b.id, { cover: null }, { label: `Cover taken off: ${name(b)}` }).catch(() => undefined) }] : []),
    ],
    line: (b: Bet) => coveredText(b, allBets, name) || gaveText(b, allBets, name),
  };
}

export function CoverLine({ text }: { text: string }) {
  return text ? (
    <div className="text-[12px] leading-5 text-teal-300 [overflow-wrap:anywhere]" data-testid="cover-line">
      {text}
    </div>
  ) : null;
}

export function CoverWindow() {
  const { coverAsk, allBets } = useApp();
  const bet = coverAsk ? allBets.find((b) => b.id === coverAsk) : undefined;
  return bet ? <Window key={bet.id} bet={bet} /> : null;
}

function Window({ bet }: { bet: Bet }) {
  const { askCover, allBets, units, update, names, notify } = useApp();
  const offers = coverOffers(bet, allBets, units.unitSizes);
  const missing = missingOf(bet);
  const say = (b: Bet) => tidyText(b.betText || betLabel(b), names);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      askCover(null);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [askCover]);
  const take = (o: CoverOffer) => {
    askCover(null);
    const said = `Covered ${coverAmount(o.takes, bet)} from ${say(o.bet)}`;
    void update(bet.id, { cover: withOffer(bet, o) }, { label: said }).then(() => notify(said), () => undefined);
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-40" onMouseDown={(e) => e.target === e.currentTarget && askCover(null)}>
      <div role="dialog" aria-modal="true" aria-label="Cover from banked" className="card w-full max-w-lg space-y-3 p-5" data-testid="cover-window">
        <p className="text-base font-semibold text-zinc-100">Cover from banked</p>
        <p className="text-sm text-zinc-400 [overflow-wrap:anywhere]">
          {say(bet)} · missing {coverAmount(missing, bet)}
        </p>
        <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
          {offers.map((o, i) => (
            <li key={o.item.rolloverId}>
              <button type="button" autoFocus={i === 0} className="flex w-full items-center gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-zinc-800 focus-visible:bg-zinc-800" onClick={() => take(o)} data-testid="cover-offer">
                <span className="min-w-0 flex-1 text-zinc-200 [overflow-wrap:anywhere]">
                  {say(o.bet)}
                  {o.takes < missing && <span className="block text-xs text-zinc-500">covers {coverAmount(o.takes, bet)} of it</span>}
                </span>
                <span className="shrink-0 tabular-nums text-zinc-500">@ {formatOdds(o.item.odds, 2)}</span>
                <span className="shrink-0 font-semibold tabular-nums text-zinc-100">
                  {coverAmount(o.item.amount, o.bet)} → {coverAmount(o.after, o.bet)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex justify-end">
          <button type="button" className="btn" onClick={() => askCover(null)}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
