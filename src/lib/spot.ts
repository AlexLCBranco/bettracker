// BT-333: the spot of a pick: the kind of situation it was ("opponent missing key players"), a short tag from his own list.
// It is always his pick: the app never makes one up and never sets one by itself. It is on each leg (a solo's too), and no
// total or money figure reads it. The word on screen is `SPOT`, in this one place.

import { normalize } from './normalize';
import type { Bet, Leg } from './types';

export const SPOT = 'Spot';
export const SPOTS = 'Spots';
export const SPOT_MAX = 60;

/** One line, as kept; '' = none. */
export const spotText = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, SPOT_MAX).trim() : '');

/** The spot as a leg (or a planned pick) carries it: only when there is one. */
export const spotMark = (v: unknown): { spot?: string } => {
  const spot = spotText(v);
  return spot ? { spot } : {};
};

/** Two spots are one when they read the same, whatever their capitals and accents. */
export const spotKey = (v: string | undefined) => normalize(spotText(v));

type Spotted = Pick<Leg, 'spot'>;

/** The one spot all these legs have; '' when they differ, or one has none. */
export function commonSpot(legs: Spotted[]): string {
  const first = legs[0]?.spot;
  return first && legs.every((l) => spotKey(l.spot) === spotKey(first)) ? first : '';
}
export const spotOfBets = (bets: { legs: Spotted[] }[]): string => (bets.every((b) => b.legs.length) ? commonSpot(bets.flatMap((b) => b.legs)) : '');

/** Every spot he has used, the most used first: how many picks have it (a dutch's shared leg on each split). */
export function spotCounts(bets: Pick<Bet, 'legs'>[], names: string[]): { spot: string; picks: number }[] {
  const count = new Map<string, number>();
  for (const l of bets.flatMap((b) => b.legs)) if (l.spot) count.set(spotKey(l.spot), (count.get(spotKey(l.spot)) ?? 0) + 1);
  return names.map((spot) => ({ spot, picks: count.get(spotKey(spot)) ?? 0 })).sort((a, b) => b.picks - a.picks || a.spot.localeCompare(b.spot));
}
