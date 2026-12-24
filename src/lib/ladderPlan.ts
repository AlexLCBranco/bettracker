// Picks planned for a ladder: what comes next, not placed yet. They are part of the ladder's own data (a copy on every
// rung, like its goal) and count nowhere: no odds, money, bar or total reads them. Placing one takes it off the list.

import { isValidISODate } from './dates';
import { chainSummary, chainTotalOdds, isLadder, ladderOf, ridesOn } from './rollover';
import { PICK_RESULTS, type Bet, type Ladder, type Money, type PickResult, type PlannedPick } from './types';

export const MAX_PLANNED = 30;

/** Planned picks as stored or sent by a client; what does not read is left out. */
export function readPlanned(raw: unknown): PlannedPick[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_PLANNED).flatMap((x: unknown) => {
    const r = (x ?? {}) as Record<string, unknown>;
    const selection = typeof r.selection === 'string' ? r.selection.trim().slice(0, 200) : '';
    if (!selection || typeof r.id !== 'string' || !r.id) return [];
    return [{ id: r.id, selection, odds: typeof r.odds === 'number' && Number.isFinite(r.odds) && r.odds > 1 ? r.odds : null, date: typeof r.date === 'string' && isValidISODate(r.date) ? r.date : '', ...(PICK_RESULTS.includes(r.result as PickResult) ? { result: r.result as PickResult } : {}) }];
  });
}

/** The ladder with these picks planned; the field is left out when there are none. */
export function withPlanned(l: Ladder, planned: PlannedPick[]): Ladder {
  const { planned: _was, ...rest } = l;
  void _was;
  return planned.length ? { ...rest, planned } : rest;
}

/** Planned picks by game day, those without one last. */
export const byGameDay = <T extends PlannedPick>(picks: T[]): T[] => [...picks].sort((a, b) => (a.date === b.date ? 0 : !a.date ? 1 : !b.date ? -1 : a.date < b.date ? -1 : 1));

/** A ladder's planned picks by game day. */
export const plannedOf = (chain: Bet[]): PlannedPick[] => byGameDay(ladderOf(chain).planned ?? []);

/** BT-141: the picks "Place all" places, and the ones it leaves planned: a leg needs its odds. */
export function splitPlan(picks: PlannedPick[]): { ready: PlannedPick[]; waiting: PlannedPick[] } {
  return { ready: picks.filter((p) => p.odds != null), waiting: picks.filter((p) => p.odds == null) };
}

/** The picks still to play, which can start a new ladder; one with a result stays with the ladder it is about. */
export const toPlay = (picks: PlannedPick[]): PlannedPick[] => picks.filter((p) => !p.result);

/** What "Place all" did: "Placed 2. Still planned: X, no odds yet". */
export const placedText = (placed: number, waiting: PlannedPick[]) => `Placed ${placed}.${waiting.length ? ` Still planned: ${waiting.map((p) => p.selection).join(' and ')}, no odds yet` : ''}`;

/** What the ladder comes to if everything on it and every planned pick wins; null unless they all have odds. */
export function planOutlook(chain: Bet[], all: Bet[] = chain): { odds: number; amount: number; money: Money } | null {
  const picks = plannedOf(chain);
  if (!isLadder(chain) || !picks.length || picks.some((p) => p.odds == null)) return null;
  const s = chainSummary(chain, all);
  if (s.outcome !== 'pending' && s.outcome !== 'open') return null;
  const end = ridesOn(s.rungs.at(-1)!);
  // a bonus stake given back is not a payout to multiply
  if (end.money === 'bonus') return null;
  const times = picks.reduce((p, x) => p * x.odds!, 1);
  return { odds: chainTotalOdds(chain, all) * times, amount: Math.round((end.amount + s.waits) * times * 100) / 100, money: end.money };
}
