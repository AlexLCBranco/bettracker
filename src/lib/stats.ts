import { countBets, type OtherCounts } from './dutch';
import type { DateRange } from './period';
import { bonusSpentOf, ownProfit, profit, realStake } from './money';
import { chainSummary, chainsOf, collapseRollovers } from './rollover';
import type { Bet } from './types';
import { asUnitBets, perUnit } from './units';

export interface Summary {
  netProfit: number;
  /** Net profit / settled stake, as a fraction; null with no settled stake. */
  roi: number | null;
  totalWagered: number;
  /** Bets, a dutch counted once. */
  betCount: number;
  /** wins / (wins + losses), a dutch counted once (see countBets); null when there are none. */
  winRate: number | null;
  wins: number;
  losses: number;
  /** Every open bet, a ladder too (see countBets). */
  pendingCount: number;
  /** The bets that are neither a win, a loss nor pending, per result (see countBets). */
  other: OtherCounts;
  /** What is riding on pending bets now (see ridingAmount): a shot at what it has grown to. */
  pendingAmount: number;
  settledStake: number;
  /** BT-33: bonus put on settled bets (a void's stake went back), the real money they won, and won / spent. */
  bonusSpent: number;
  bonusWon: number;
  bonusConverted: number | null;
  /** BT-33: bonus stakes of pending bets. */
  bonusPending: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What is riding on pending bets now (the Open tile): a plain bet its stake; a shot or ladder still playing the stakes
 * of its pending bets (the payouts its won legs rolled on), an open one the payout banked for its next bet. Unlike
 * wagered, a shot counts here at what it has grown to, not its first stake.
 */
export function ridingAmount(bets: Bet[]): number {
  let total = 0;
  for (const b of bets) if (!b.rolloverId && b.result === 'pending') total += realStake(b);
  for (const chain of chainsOf(bets).values()) {
    const s = chainSummary(chain, bets);
    if (s.outcome === 'pending') total += chain.filter((b) => b.result === 'pending').reduce((t, b) => t + realStake(b), 0);
    else if (s.outcome === 'open') total += realStake({ money: s.bankedMoney, stake: s.banked });
  }
  return round2(total);
}

/** `range`: the dates the bets were picked by, for the counts (`countBets`). */
export function summarize(bets: Bet[], range?: DateRange): Summary {
  let netProfit = 0;
  let settledStake = 0;
  let totalWagered = 0;
  let bonusSpent = 0;
  let bonusWon = 0;
  let bonusPending = 0;
  // BT-29: a rollover shot is one money item (first stake in, final payout out)
  // BT-33: a bonus stake is not real money: never wagered, never in ROI; its winnings are real profit
  for (const b of collapseRollovers(bets)) {
    const stake = realStake(b);
    totalWagered += stake;
    if (b.result === 'pending') {
      if (b.money === 'bonus') bonusPending += b.stake;
      continue;
    }
    settledStake += stake;
    netProfit += profit(b);
    if (b.money === 'bonus') {
      bonusSpent += bonusSpentOf(b);
      // what the bonus made, wherever it went since (BT-138), as the Bankroll page says
      bonusWon += ownProfit(b);
    }
  }
  const { count, pending: pendingCount, wins, losses, other } = countBets(bets, range);
  return {
    netProfit: round2(netProfit),
    roi: settledStake > 0 ? netProfit / settledStake : null,
    totalWagered: round2(totalWagered),
    betCount: count,
    winRate: wins + losses > 0 ? wins / (wins + losses) : null,
    wins,
    losses,
    pendingCount,
    other,
    pendingAmount: ridingAmount(bets),
    settledStake: round2(settledStake),
    bonusSpent: round2(bonusSpent),
    bonusWon: round2(bonusWon),
    bonusConverted: bonusSpent > 0 ? bonusWon / bonusSpent : null,
    bonusPending: round2(bonusPending),
  };
}

const AMOUNTS = ['netProfit', 'totalWagered', 'pendingAmount', 'settledStake', 'bonusSpent', 'bonusWon', 'bonusPending'] as const;

/** BT-190: the same with its amounts in units; the counts are the money's own. Null when the bets cannot be counted in units. */
export function summarizeUnits(bets: Bet[], range?: DateRange): Summary | null {
  const u = asUnitBets(bets);
  if (!u) return null;
  const s = perUnit(summarize(u.bets, range), u.per, AMOUNTS);
  const { betCount, winRate, wins, losses, pendingCount, other } = u.bets === bets ? s : summarize(bets, range);
  return { ...s, betCount, winRate, wins, losses, pendingCount, other };
}

/** "54.5%", or "-" when there is nothing to divide. Never NaN. */
export function formatPercent(fraction: number | null, signed = false): string {
  if (fraction == null || !Number.isFinite(fraction)) return '-';
  const pct = (fraction * 100).toFixed(1);
  return `${signed && fraction > 0 ? '+' : ''}${pct}%`;
}

/** Cumulative profit by game date (settled bets only), one point per date, oldest first. */
export function cumulativeProfit(bets: Bet[]): { date: string; profit: number; cumulative: number }[] {
  const byDate = new Map<string, number>();
  for (const b of collapseRollovers(bets)) {
    if (b.result === 'pending') continue;
    const d = b.gameDate || b.placedDate;
    byDate.set(d, (byDate.get(d) ?? 0) + profit(b));
  }
  let running = 0;
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, p]) => {
      running += p;
      return { date, profit: round2(p), cumulative: round2(running) };
    });
}

export interface Drawdown {
  /** How far below the peak, as a positive amount. */
  amount: number;
  /** The peak's date, or null when the peak is the start (0, before the first settled day). */
  from: string | null;
  /** The lowest point's date. */
  to: string;
}

/**
 * BT-72: the worst drop from a peak of the cumulative profit (null when it never fell below a peak), and how far the
 * last point is under its peak now (0 at a new high). The curve starts at 0, so a first losing day is a drop.
 */
export function drawdown(points: { date: string; cumulative: number }[]): { max: Drawdown | null; current: number } {
  let peak = 0;
  let peakDate: string | null = null;
  let max: Drawdown | null = null;
  for (const p of points) {
    if (p.cumulative >= peak) {
      peak = p.cumulative;
      peakDate = p.date;
      continue;
    }
    const amount = round2(peak - p.cumulative);
    if (!max || amount > max.amount) max = { amount, from: peakDate, to: p.date };
  }
  const last = points.at(-1);
  return { max, current: last ? round2(Math.max(0, peak - last.cumulative)) : 0 };
}
