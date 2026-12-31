// BT-134: who pays for each PP of a batch: the bonus, or his own money. A PP is paid whole by one of them. Owner,
// 2026-12-18: "a pp using 0,50 bonus money with 20 odds would only return 9,5 so the math would have to work around
// that": a bonus PP's stake is what a win should bring in ÷ (odds − 1), his own is that ÷ odds, so every win is worth
// the same real money. The bonus pays for as much as it can; what is left of it is shown, never used up by force.

import type { BookBalance } from './bankroll';
import { fitStakes, mostPPs, onBonus, rulePays, stakeLevel, stakeRule, stakesPaying, ticketStake, ticketResult, ticketLegs, winsPer, type PPBatch, type StakeFit, type StakeRule } from './pp';

export interface Pay extends StakeFit {
  /** Per PP, as `stakes`: paid by the bonus? */
  onBonus: boolean[];
  bonusUsed: number;
  /** His own (or hypothetical) money: what the ceiling counts. An all-bonus batch's is 0. */
  own: number;
}

/** What says how a batch is paid. */
export type Paid = Pick<PPBatch, 'stake' | 'size' | 'lowest' | 'ceiling'> & Partial<Pick<PPBatch, 'money' | 'bonus'>>;

const round2 = (n: number) => Math.round(n * 100) / 100;
const cents = (n: number) => Math.round(n * 100);
const total = (xs: number[]) => xs.reduce((a, x) => a + cents(x), 0) / 100;

/**
 * The PPs whose stakes (whole cents) add up to the most within `cap`; between equal sums the longest ones (their odds
 * added up). `must`: PPs that can only be in it. Null when those alone are over.
 */
function fullest(stakes: number[], odds: number[], cap: number, must: boolean[]): boolean[] | null {
  const on = [...must];
  const room = cap - stakes.reduce((a, x, i) => a + (must[i] ? x : 0), 0);
  if (room < 0) return null;
  const free = stakes.map((_, i) => i).filter((i) => !must[i]);
  // best[c]: the highest sum of odds whose stakes make exactly c cents; -1: nothing makes c
  const best = new Float64Array(room + 1).fill(-1);
  best[0] = 0;
  const took = free.map((i) => {
    const t = new Uint8Array(room + 1);
    for (let c = room; c >= stakes[i]!; c--) {
      const before = best[c - stakes[i]!]!;
      if (before < 0 || before + odds[i]! <= best[c]! + 1e-9) continue;
      best[c] = before + odds[i]!;
      t[c] = 1;
    }
    return t;
  });
  let c = room;
  while (best[c]! < 0) c--;
  for (let k = free.length - 1; k >= 0; k--) {
    if (!took[k]![c]) continue;
    on[free[k]!] = true;
    c -= stakes[free[k]!]!;
  }
  return on;
}

/** Up to here every way to share the PPs is tried; above, the stakes are many enough to fill the bonus to a few cents. */
const TRY_ALL = 8;

function price(odds: number[], bonus: number, rule: StakeRule): Pay {
  const n = odds.length;
  const cap = cents(bonus);
  const per = (on: boolean[]) => odds.map((o, i) => winsPer(o, on[i]!));
  const pay = (on: boolean[], stakes: number[]): Pay => {
    const bonusUsed = total(stakes.filter((_, i) => on[i]));
    const all = total(stakes);
    return { stakes, total: all, over: 0, lowered: null, onBonus: on, bonusUsed, own: round2(all - bonusUsed) };
  };
  const byRule = (on: boolean[]) => pay(on, fitStakes(per(on), rule).stakes);
  const everyOne = byRule(odds.map(() => true));
  if (cents(everyOne.bonusUsed) <= cap) return everyOne;
  let best = byRule(odds.map(() => false));
  const sum = (p: Pay) => odds.reduce((a, o, i) => a + (p.onBonus[i] ? o : 0), 0);
  const consider = (on: boolean[]) => {
    const p = byRule(on);
    const more = cents(p.bonusUsed) - cents(best.bonusUsed);
    if (cents(p.bonusUsed) <= cap && (more > 0 || (more === 0 && sum(p) > sum(best) + 1e-9))) best = p;
  };
  if (n <= TRY_ALL) {
    for (let k = 1; k < 2 ** n; k++) consider(odds.map((_, i) => !!(k & (1 << i))));
    return best;
  }
  // what a win is worth depends a little on who is on the bonus: from all of them to none, each settled in a second round
  const low = rulePays(per(everyOne.onBonus), rule);
  const high = rulePays(odds, rule);
  for (let k = 0; k <= 4; k++) {
    let pays = low + ((high - low) * k) / 4;
    for (let round = 0; round < 2; round++) {
      const on = shareAt(odds, pays, cap, rule);
      if (!on) break;
      consider(on);
      pays = rulePays(per(on), rule);
    }
  }
  return best;
}

/** Who goes on the bonus when a win is worth `pays`. A PP too long for that at the lowest bet of his own can only be on it. */
const shareAt = (odds: number[], pays: number, cap: number, rule: StakeRule) =>
  fullest(
    stakesPaying(pays, odds.map((o) => o - 1), rule).map(cents),
    odds,
    cap,
    odds.map((o) => round2(pays / o) < rule.lowest),
  );

/**
 * Every PP's stake and who pays for it. No bonus: his own money, as before. All-bonus batches: every PP on it. Both: the
 * ceiling counts his own money only; over it, a soft size's stakes come down together as far as needed (BT-132).
 */
export function payBatch(odds: number[], batch: Paid): Pay {
  const rule = stakeRule(batch);
  const ceiling = batch.ceiling ?? null;
  if (!odds.length || batch.money === 'bonus' || batch.bonus == null) {
    const all = batch.money === 'bonus';
    const fit = fitStakes(odds.map((o) => winsPer(o, all)), rule, ceiling);
    return { ...fit, onBonus: odds.map(() => all), bonusUsed: all ? fit.total : 0, own: all ? 0 : fit.total };
  }
  const { bonus } = batch;
  const over = (p: Pay) => (ceiling == null ? 0 : Math.max(0, round2(p.own - ceiling)));
  const full = price(odds, bonus, rule);
  if (!over(full) || rule.hard) return { ...full, over: over(full) };
  const least = price(odds, bonus, { ...rule, amount: rule.lowest, kind: 'minimum' });
  if (over(least)) return { ...least, over: over(least) };
  let best = least;
  let lo = rule.lowest * Math.max(...least.onBonus.map((on, i) => winsPer(odds[i]!, on)));
  let hi = rulePays(odds.map((o, i) => winsPer(o, full.onBonus[i]!)), rule);
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const on = shareAt(odds, mid, cents(bonus), rule);
    const stakes = on && stakesPaying(mid, odds.map((o, k) => winsPer(o, on[k]!)), rule);
    const used = on ? total(stakes!.filter((_, k) => on[k])) : 0;
    const own = on ? round2(total(stakes!) - used) : Infinity;
    if (own > ceiling!) hi = mid;
    else {
      lo = mid;
      best = { stakes: stakes!, total: total(stakes!), over: 0, lowered: null, onBonus: on!, bonusUsed: used, own };
    }
  }
  return { ...best, lowered: { from: stakeLevel(full.stakes, rule), to: stakeLevel(best.stakes, rule) } };
}

/** The most PPs the batch's money could ever pay for, each at the least a PP may be staked; no limit on his money: Infinity. */
export function mostPaid(batch: Paid): number {
  if (batch.ceiling == null) return Infinity;
  const rule = stakeRule(batch);
  return mostPPs(rule, batch.ceiling) + (batch.money !== 'bonus' && batch.bonus != null ? mostPPs(rule, batch.bonus) : 0);
}

/** While placing: what is left of the bonus and what he has put in himself, after the PPs ticked so far (a void one gave its stake back). */
export function placedSoFar(batch: Pick<PPBatch, 'stake' | 'money' | 'tickets' | 'legs'> & Partial<Pick<PPBatch, 'bonus'>>): { bonus: number; left: number | null; own: number } {
  const placed = batch.tickets.filter((t) => t.placed);
  const bonus = total(placed.filter((t) => onBonus(t, batch) && ticketResult(ticketLegs(t, batch.legs)) !== 'void').map((t) => ticketStake(t, batch)));
  const own = total(placed.filter((t) => !onBonus(t, batch)).map((t) => ticketStake(t, batch)));
  return { bonus, left: batch.bonus == null ? null : round2(batch.bonus - bonus), own };
}

export interface BonusWarning {
  /** The bonus typed is this much more than there is at the book. */
  short: { have: number; by: number } | null;
  /** It expires before this day, when a leg of a PP on it is played. */
  expires: { date: string; amount: number; leg: string; day: string } | null;
}

/**
 * Never a block. `at`: the bonus balance at the batch's book; nothing is said without one, nor for a rehearsal in H$ (BT-354: only against the hypothetical bonus).
 * The batch's own placed PPs are already out of that balance, so they count back in. Only a combo's parts have a day.
 */
export function bonusWarning(batch: Pick<PPBatch, 'stake' | 'money' | 'tickets' | 'legs' | 'placedDate'> & Partial<Pick<PPBatch, 'bonus'>>, at: BookBalance | null): BonusWarning {
  const none: BonusWarning = { short: null, expires: null };
  if (!at || (batch.money === 'hypothetical') !== (at.money === 'hypothetical') || (batch.money !== 'bonus' && batch.bonus == null)) return none;
  const have = round2(at.balance + (batch.placedDate >= at.start ? placedSoFar(batch).bonus : 0));
  const short = batch.bonus != null && batch.bonus > have ? { have, by: round2(batch.bonus - have) } : null;
  const mine = batch.tickets.filter((t) => onBonus(t, batch));
  // no PPs yet: any leg may end on one
  const legs = batch.tickets.length ? batch.legs.filter((l) => mine.some((t) => t.legIds.includes(l.id) && !t.out?.includes(l.id))) : batch.legs;
  const days = legs.flatMap((l) => l.parts.filter((x) => x.date && !x.void).map((x) => ({ leg: x.selection || l.selection, day: x.date })));
  const last = days.reduce<(typeof days)[number] | null>((a, x) => (a && a.day >= x.day ? a : x), null);
  const soon = at.nextExpiry;
  return { short, expires: soon && last && soon.date < last.day ? { ...soon, ...last } : null };
}
