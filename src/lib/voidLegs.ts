// A void leg leaves its combination (a ladder's rung too): the book takes its price off the total and the bet goes on
// with the other legs. `odds` becomes that reduced price, "estimated" until the book's own is typed over it, and
// `fullOdds` keeps what the bet was placed at, so a leg taken back gives the exact total back.

import type { Bet, Leg } from './types';

type Priced = Pick<Leg, 'odds' | 'result'>;
type PricedBet = Pick<Bet, 'type' | 'odds' | 'result' | 'fullOdds'> & { legs: Priced[] };

const round2 = (n: number) => Math.round(n * 100) / 100;
export const isVoid = (l: Pick<Leg, 'result'>) => l.result === 'void';

/** The legs' odds multiplied; null when one has none. */
const product = (legs: Priced[]): number | null => legs.reduce<number | null>((p, l) => (p == null || l.odds == null ? null : p * l.odds), 1);

/** The total without its void legs; null when their prices are not known. Every leg void: the full total (nothing is played). */
export function reducedOdds(full: number, legs: Priced[]): number | null {
  const live = legs.filter((l) => !isVoid(l));
  if (!live.length || live.length === legs.length) return full;
  const left = product(live);
  const all = product(legs);
  const off = product(legs.filter(isVoid));
  // the legs multiplied: exact, not the rounded total divided
  if (left != null && all != null && round2(all) === full) return round2(left);
  const cut = off == null ? null : round2(full / off);
  // a same-game price can be lower than its legs': then the legs left say it
  return cut != null && cut > 1 ? cut : left != null ? round2(left) : null;
}

/** The total a bet with void legs was placed at, when it was not kept (marked void before `fullOdds`): its odds, unless they read as already reduced. */
function guessFull(b: PricedBet): number {
  const all = product(b.legs);
  const left = product(b.legs.filter((l) => !isVoid(l)));
  const off = product(b.legs.filter(isVoid));
  if (off == null) return b.odds;
  const reduced = all != null && left != null && Math.abs(b.odds - left) < Math.abs(b.odds - all);
  return reduced ? round2(b.odds * off) : b.odds;
}

/** The odds it was placed at, every leg in. */
export const placedOdds = (b: PricedBet): number => b.fullOdds ?? (b.type === 'combination' && b.legs.some(isVoid) ? guessFull(b) : b.odds);

/** The full odds of a new bet typed at `odds` with these legs, some void already; null = none is, or a void one has no price. */
export function fullFrom(odds: number, legs: Priced[]): number | null {
  const voids = legs.filter(isVoid);
  if (!voids.length) return null;
  if (voids.length === legs.length) return odds;
  const off = product(voids);
  return off == null ? null : round2(odds * off);
}

/**
 * What a bet's odds become when its legs do; {} = they stay, null = a void leg's price is not known, so neither is the
 * total: the owner types it.
 */
export function voidPricing(b: PricedBet, legs: Priced[]): { odds?: number; fullOdds?: number | null } | null {
  if (b.type !== 'combination') return {};
  const was = b.legs.map(isVoid);
  const now = legs.map(isVoid);
  if (!now.some(Boolean)) return b.fullOdds != null ? { odds: b.fullOdds, fullOdds: null } : {};
  const same = was.length === now.length && was.every((v, i) => v === now[i]);
  // a price kept or typed stays; a bet settled before the full odds were kept is never repriced
  if (same && (b.fullOdds != null || b.result !== 'pending')) return {};
  const legacy = b.fullOdds == null && was.some(Boolean);
  const full = b.fullOdds ?? (legacy ? guessFull(b) : b.odds);
  // already reduced by hand: his price stays
  if (same && full !== b.odds) return {};
  const typed = b.fullOdds != null && was.some(Boolean) && b.odds !== reducedOdds(full, b.legs) && !was.some((v, i) => v && !now[i]);
  const odds = typed ? reducedOdds(b.odds, legs.filter((_, i) => !was[i])) : reducedOdds(full, legs);
  if (odds == null) return null;
  return { odds: now.every(Boolean) ? full : odds, fullOdds: full };
}

/** Its odds are the app's: a void leg's price taken off, the book's own not typed over it. */
export const isEstimated = (b: PricedBet): boolean => b.fullOdds != null && b.legs.some(isVoid) && !b.legs.every(isVoid) && b.odds === reducedOdds(b.fullOdds, b.legs);

/** An edit in the form: the full odds that go with the odds and legs saved. */
export function editedFullOdds(before: PricedBet, odds: number, legs: Priced[]): number | null {
  const voids = legs.filter(isVoid);
  if (!voids.length) return null;
  const key = (ls: Priced[]) => ls.map((l) => `${l.odds}${isVoid(l)}`).join('|');
  if (before.fullOdds != null && key(before.legs) === key(legs)) return before.fullOdds;
  const off = product(voids);
  return odds === before.odds && !before.legs.some(isVoid) ? null : off == null ? (before.fullOdds ?? null) : round2(odds * off);
}
