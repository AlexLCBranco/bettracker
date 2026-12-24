// BT-195: the wins banked on each day, for good. A banked win stays on the day its game was played whatever its shot does
// later (a next bet, won, lost); the money still waiting is `bankedItems`', said beside the win it came from. It is in no
// record and no net. A ladder is never one. The odds are the shot's at that moment, a dutch counting as one win.
//
// A shot closed by hand is told apart: closing takes the last bet's `banked` mark off, so that win is not banked. An
// earlier leg's money did ride on the next one, so it counts.

import { dutchSummary } from './dutch';
import { ownProfit } from './money';
import { bankedItems, bankedTotals, chainLegs, chainsOf, chainSummary, isLadder, type BankedItem, type ChainOutcome } from './rollover';
import type { Bet } from './types';

/** What became of the shot since. */
export type BankedFate = 'still riding' | 'won later' | 'lost later' | 'came back even';

export interface BankedWin {
  key: string;
  /** The day its game was played. */
  date: string;
  /** The shot's odds after this win, at 2 decimals (as shown). */
  odds: number;
  /** The leg of the shot that won: 1 = the first. */
  leg: number;
  /** What won: one bet, or every split of the dutch. */
  bets: Bet[];
  /** One; more when both sides of a dutch were banked and went different ways. */
  fates: BankedFate[];
  /** The money still waiting for its next bet (stake included, never profit), on the shot's newest win. */
  waiting: BankedItem[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const FATE: Record<ChainOutcome, BankedFate> = { open: 'still riding', pending: 'still riding', won: 'won later', lost: 'lost later', even: 'came back even' };
const dayOf = (b: Bet) => b.gameDate || b.placedDate;

/** Every banked win of the bets, in the order the wins were placed. */
export function bankedWinsByDay(bets: Bet[]): Map<string, BankedWin[]> {
  const items = new Map(bankedItems(bets).map((it) => [it.rolloverId, it]));
  const wins = new Map<string, BankedWin>();
  for (const [id, chain] of chainsOf(bets)) {
    if (isLadder(chain)) continue;
    const legs = chainLegs(chain);
    const fate = FATE[chainSummary(chain, bets).outcome];
    let newest: BankedWin | null = null;
    legs.forEach((leg, i) => {
      const paid = leg.filter((b) => b.result !== 'pending' && ownProfit(b) > 0);
      if (!paid.length || Math.round(leg.reduce((t, b) => t + (b.result === 'pending' ? 0 : ownProfit(b)), 0) * 100) <= 0) return;
      // the money rode on: it says so, or a later leg was placed with it (a cash-out not banked ended the shot)
      const rode = leg.some((b) => b.banked) || (i < legs.length - 1 && paid.every((b) => b.result !== 'cash-out'));
      if (!rode) return;
      // the shot as it stood after this leg
      const then = chainSummary([...legs.slice(0, i).flat(), ...leg.map((b) => ({ ...b, banked: true }))], bets);
      if (then.outcome !== 'open') return;
      const fromDutch = i === 0 && leg.length === 1 && leg[0]!.dutchId;
      const date = paid.map(dayOf).sort().at(-1)!;
      const key = fromDutch ? `dutch:${fromDutch}` : `${id}:${i}`;
      const same = wins.get(key);
      if (same) {
        // both sides of a dutch banked: one win, at the dutch's own odds
        same.odds = round2(dutchSummary(same.bets).combinedOdds);
        if (date > same.date) same.date = date;
        if (!same.fates.includes(fate)) same.fates.push(fate);
        newest = same;
        return;
      }
      newest = { key, date, odds: round2(then.odds), leg: i + 1, bets: fromDutch ? bets.filter((b) => b.dutchId === fromDutch) : leg, fates: [fate], waiting: [] };
      wins.set(key, newest);
    });
    const it = items.get(id);
    if (it && newest) (newest as BankedWin).waiting.push(it);
  }
  const placed = (w: BankedWin) => w.bets.map((b) => b.createdAt).sort()[0]!;
  const out = new Map<string, BankedWin[]>();
  for (const w of [...wins.values()].sort((a, b) => placed(a).localeCompare(placed(b)))) out.set(w.date, [...(out.get(w.date) ?? []), w]);
  return out;
}

/** The money of these wins still waiting for a next bet, per kind of money. */
export const waitingTotals = (wins: BankedWin[]) => bankedTotals(wins.flatMap((w) => w.waiting));

export interface BankedOdds {
  count: number;
  /** Each win's odds, as shown. */
  odds: string[];
  /** The plain average, the lowest and the highest. */
  avg: string;
  low: string;
  high: string;
}

/** The odds of some banked wins; null with none. */
export function bankedOdds(wins: Pick<BankedWin, 'odds'>[]): BankedOdds | null {
  if (!wins.length) return null;
  const all = wins.map((w) => w.odds);
  const two = (n: number) => round2(n).toFixed(2);
  return { count: all.length, odds: all.map(two), avg: two(all.reduce((s, n) => s + n, 0) / all.length), low: two(Math.min(...all)), high: two(Math.max(...all)) };
}

/** How many wins a day still lists one by one. */
export const LISTED = 4;

/** "avg 1.55" and "1.30 to 1.72"; one figure when they are all the same. */
const averaged = (o: BankedOdds) => (o.low === o.high ? [o.count === 1 ? o.low : `avg ${o.avg}`] : [`avg ${o.avg}`, `${o.low} to ${o.high}`]);

/**
 * The line as pieces that never break inside: a day's "3 banked · 1.40 1.50 1.60", or from 5 wins (and always for a week or
 * a month, `sum`) "7 banked · avg 1.55 · 1.30 to 1.72".
 */
export function bankedPieces(wins: Pick<BankedWin, 'odds'>[], sum = false): string[] {
  const o = bankedOdds(wins);
  if (!o) return [];
  const parts = !sum && o.count <= LISTED ? o.odds : averaged(o).flatMap((p, i) => (i ? ['·', p] : [p]));
  // a "·" stays with the piece before it
  return [`${o.count} banked`, '·', ...parts].reduce<string[]>((out, p) => (p === '·' ? [...out.slice(0, -1), `${out.at(-1)} ·`] : [...out, p]), []);
}
