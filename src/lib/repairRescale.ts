// One-time repair (2026-11-28): a "Rescale bets" click at 22:00:23 UTC wrote every hypothetical bet's stake and
// cash-out at about a third of what it was (and its unit size as 100). This works out the originals from what was
// written, so the Bets page can offer them back. Only bets still carrying that exact write time are touched: a bet
// edited since is left alone. Rules, in order:
// - a rollover bet after the first takes the previous leg's payout (as the chain did when it was placed);
// - a dutch is restored as a whole: its total ×3 snapped to a whole number (else 0,05), split by the dutch tool;
// - anything else: ×3 snapped to a whole number, else 0,05, when that is within the rounding the write did.
import { dutch } from './dutching';
import { chainLegs, legReturned } from './rollover';
import type { Bet } from './types';

export const RESCALE_WRITE_AT = '2026-11-28T22:00:23.863Z';

export interface RestoreItem {
  id: string;
  /** What the rescale left, which the server checks is still there before writing. */
  now: { stake: number; cashout: number | null };
  restored: { stake: number; cashout: number | null };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
/** Each written amount was rounded to cents after ÷3, so ×3 can be off by up to 0,015 (plus float slack). */
const TOL = 0.031;

function snap(x: number, tol: number): number {
  if (Math.abs(x - Math.round(x)) <= tol) return Math.round(x);
  const twentieth = Math.round(x * 20) / 20;
  if (Math.abs(x - twentieth) <= tol) return r2(twentieth);
  return r2(x);
}

/** The bets the rescale write hit (hypothetical, that write time) with their original amounts; [] when none. */
export function planRestore(bets: Bet[]): RestoreItem[] {
  const hit = bets.filter((b) => b.money === 'hypothetical' && b.updatedAt === RESCALE_WRITE_AT);
  if (!hit.length) return [];
  const hitIds = new Set(hit.map((b) => b.id));
  const fixed = new Map<string, { stake: number; cashout: number | null }>();
  const restored = (b: Bet): Bet => ({ ...b, ...(fixed.get(b.id) ?? {}) });

  const setLeg = (leg: Bet[], total: number) => {
    const cash = (b: Bet) => (b.cashout == null ? null : snap(b.cashout * 3, TOL));
    if (leg.length === 1) return void fixed.set(leg[0]!.id, { stake: total, cashout: cash(leg[0]!) });
    const d = dutch(total, leg.map((b) => b.odds));
    if ('error' in d) leg.forEach((b) => fixed.set(b.id, { stake: snap(b.stake * 3, TOL), cashout: cash(b) }));
    else leg.forEach((b, i) => fixed.set(b.id, { stake: d.stakes[i]!, cashout: cash(b) }));
  };

  // rollover legs after the first wait for their previous leg
  const byRoll = new Map<string, Bet[]>();
  for (const b of hit) if (b.rolloverId) byRoll.set(b.rolloverId, [...(byRoll.get(b.rolloverId) ?? []), b]);
  let waiting: { leg: Bet[]; prev: Bet[] }[] = [];
  const later = new Set<string>();
  for (const chain of byRoll.values()) {
    const legs = chainLegs(chain);
    legs.forEach((leg, k) => {
      if (k === 0) return;
      waiting.push({ leg, prev: legs[k - 1]! });
      leg.forEach((b) => later.add(b.id));
    });
  }
  // whole dutches (even when only one split rolls on) and single bets
  const groups = new Map<string, Bet[]>();
  for (const b of hit) if (!later.has(b.id)) groups.set(b.dutchId ?? b.id, [...(groups.get(b.dutchId ?? b.id) ?? []), b]);
  for (const g of groups.values()) setLeg(g, snap(g.reduce((s, b) => s + b.stake, 0) * 3, TOL * g.length));
  while (waiting.length) {
    const ready = waiting.filter(({ prev }) => prev.every((b) => fixed.has(b.id) || !hitIds.has(b.id)));
    if (!ready.length) {
      // never expected: fall back to ×3 rather than loop
      for (const { leg } of waiting) for (const b of leg) fixed.set(b.id, { stake: snap(b.stake * 3, TOL), cashout: b.cashout == null ? null : snap(b.cashout * 3, TOL) });
      break;
    }
    for (const { leg, prev } of ready) setLeg(leg, r2(legReturned(prev.map(restored))));
    waiting = waiting.filter((w) => !ready.includes(w));
  }

  return hit.map((b) => ({ id: b.id, now: { stake: b.stake, cashout: b.cashout }, restored: fixed.get(b.id)! }));
}
