// BT-333: a spot set on bets already made, and renamed or joined everywhere. What a spot is: ./spot.

import { legKey } from './actuals';
import { withPlanned } from './ladderPlan';
import { spotKey, spotMark, spotText } from './spot';
import type { Bet, BetInput, Leg, PlannedPick } from './types';

const withSpot = <T extends { spot?: string }>(l: T, spot: string): T => {
  const { spot: _was, ...rest } = l;
  void _was;
  return { ...rest, ...spotMark(spot) } as T;
};

export interface SpotChange {
  id: string;
  patch: Partial<BetInput>;
}

/** This spot on every pick of these bets ('' takes it off), or on the picks `on` names: only the bets that change. */
export function spotChanges(bets: Bet[], spot: string, on: (l: Leg) => boolean = () => true): SpotChange[] {
  const to = spotText(spot);
  return bets.flatMap((b) => (b.legs.some((l) => on(l) && (l.spot ?? '') !== to) ? [{ id: b.id, patch: { legs: b.legs.map((l) => (on(l) ? withSpot(l, to) : l)) } }] : []));
}

/** The same picks on every split of a dutch: one spot for one pick. */
export const samePicks = (legs: Leg[]): ((l: Leg) => boolean) => {
  const keys = new Set(legs.map(legKey));
  return (l) => keys.has(legKey(l));
};

const renamedPicks = (picks: PlannedPick[] | undefined, from: string, to: string) =>
  picks?.some((p) => p.spot && spotKey(p.spot) === from && p.spot !== to) ? picks.map((p) => (p.spot && spotKey(p.spot) === from ? withSpot(p, to) : p)) : null;

/** A spot renamed on every pick that has it, a ladder's planned picks too. To one he has already: the two are one from then on. */
export function renameSpot(bets: Bet[], from: string, to: string): SpotChange[] {
  const [key, name] = [spotKey(from), spotText(to)];
  if (!key || !name) return [];
  return bets.flatMap((b) => {
    const legs = spotChanges([b], name, (l) => !!l.spot && spotKey(l.spot) === key)[0]?.patch.legs;
    const planned = renamedPicks(b.ladder?.planned, key, name);
    return legs || planned ? [{ id: b.id, patch: { ...(legs ? { legs } : {}), ...(planned ? { ladder: withPlanned(b.ladder!, planned) } : {}) } }] : [];
  });
}

/** The picks of the plan with it renamed: only those that change. */
export const renamePlanned = <T extends PlannedPick>(picks: T[], from: string, to: string): T[] =>
  spotText(to) ? picks.filter((p) => p.spot && spotKey(p.spot) === spotKey(from) && p.spot !== spotText(to)).map((p) => withSpot(p, to)) : [];
