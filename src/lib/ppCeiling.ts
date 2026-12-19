// BT-132: a PP batch over its cost ceiling: what to change so that it fits. Every number offered was drawn and priced
// first with the builder's own rules (even shots and Majors, games apart, minimum odds), so it really fits.

import { mostPPs, stakeRule, type PPBatch, type PPLeg, type PPTicket } from './pp';
import { effectiveScheme, evenGroups, generate, majorSplits, nearestCounts, type PPScheme, preview, roles, typicalShotOdds, without } from './ppBuilder';

type Pool = Pick<PPBatch, 'legs' | 'tiers' | 'stake' | 'size' | 'lowest' | 'ceiling'>;

/** A draw that fits: its seed and what it costs. */
export interface Fit {
  seed: number;
  total: number;
}

export interface CeilingHelp {
  /** The nearest lower number of PPs that fits with the legs in the pool. */
  fewer: (Fit & { count: number }) | null;
  /** Only when there is none: the nearest number of PPs and shots that would (shots to take out, or how many to add at `odds`). */
  withShots: { count: number; shots: number; total: number; out: PPLeg[]; add: number; odds: number } | null;
  /** Another draw of the same number of PPs that fits. */
  shuffle: Fit | null;
}

/** The first of `tries` draws, from the scheme's own seed on, that breaks no rule and fits the ceiling. */
function firstFit(pool: Pool, s: PPScheme, tries: number): Fit | null {
  if (pool.ceiling != null && s.count > mostPPs(stakeRule(pool), pool.ceiling)) return null;
  const eff = effectiveScheme(pool, s);
  for (let i = 0; i < tries; i++) {
    const x = { ...eff, seed: s.seed + i };
    const g = generate(pool, x);
    if (!g.even.ok) return null; // no seed changes that
    if (!g.tickets.length || g.underMin) continue;
    const pv = preview(pool, x, g);
    if (!pv.over) return { seed: x.seed, total: pv.totalStake };
  }
  return null;
}

/** The PPs and shots, both near what there is, that would fit: shots taken out of the pool, or typical ones added. */
function withOtherShots(pool: Pool, s: PPScheme, most: number): CeilingHelp['withShots'] {
  const role = roles(pool.tiers);
  const shots = pool.legs.filter((l) => role.get(l.tier)?.role === 'fixed');
  const have = shots.length;
  const { shotsPerPP: per } = effectiveScheme(pool, s);
  if (!have || !per) return null;
  const tier = shots[0]!.tier;
  const odds = typicalShotOdds(pool);
  const near: { count: number; n: number; far: number }[] = [];
  for (let count = Math.min(s.count - 1, most); count >= 1; count--) {
    if (majorSplits(pool, { ...s, count }).some((x) => x.per > 0 && x.split.shots > 0 && x.split.each == null)) continue;
    for (let n = Math.max(per, Math.ceil(have / 2)); n <= have * 2; n++) {
      if (n !== have && (count * per) % n === 0) near.push({ count, n, far: (s.count - count) / s.count + Math.abs(n - have) / have });
    }
  }
  near.sort((a, b) => a.far - b.far);
  const longest = [...shots].sort((a, b) => b.odds - a.odds);
  for (const { count, n } of near.slice(0, 25)) {
    const add = Math.max(0, n - have);
    const pools: PPLeg[][] = add
      ? [[...pool.legs, ...Array.from({ length: add }, (_, i): PPLeg => ({ id: `new-shot-${i}`, sport: '', game: '', market: '', selection: '', odds, tier, result: 'pending', actual: '', note: '', parts: [] }))]]
      : [pool.legs.filter((l) => !longest.slice(0, have - n).includes(l)), without(pool, s, tier, have - n).legs];
    for (const legs of pools) {
      const fit = firstFit({ ...pool, legs }, { ...s, count }, 3);
      if (fit) return { count, shots: n, total: fit.total, out: pool.legs.filter((l) => !legs.includes(l)), add, odds };
    }
  }
  return null;
}

/** What to change when the batch is over its ceiling. `s`: the scheme as typed. Draws a few dozen times: call it only when over. */
export function ceilingHelp(pool: Pool, s: PPScheme): CeilingHelp {
  const none: CeilingHelp = { fewer: null, withShots: null, shuffle: null };
  if (pool.ceiling == null || !pool.legs.length) return none;
  const most = mostPPs(stakeRule(pool), pool.ceiling);
  const { shotsPerPP } = effectiveScheme(pool, s);
  const tries = (count: number, draws: number) => Math.max(4, Math.min(24, Math.round(draws / count)));
  let fewer: CeilingHelp['fewer'] = null;
  for (let count = s.count; !fewer; ) {
    const next = nearestCounts(count, evenGroups(pool, { ...s, count }, shotsPerPP)).fewer;
    if (next == null) break;
    count = next;
    const fit = count <= most ? firstFit(pool, { ...s, count }, tries(count, 120)) : null;
    if (fit) fewer = { count, ...fit };
  }
  return { fewer, withShots: fewer ? null : withOtherShots(pool, s, most), shuffle: firstFit(pool, s, tries(s.count, 480)) };
}

/** The longest PP sets what all the others must pay: which it is, and the leg that makes it long (the longest for its tier). Null when every PP is at the same odds. */
export function longestPP(pool: Pick<PPBatch, 'legs' | 'tiers'>, tickets: PPTicket[]): { ticket: PPTicket; odds: number; leg: PPLeg } | null {
  const byId = new Map(pool.legs.map((l) => [l.id, l]));
  const legsOf = (t: PPTicket) => t.legIds.map((id) => byId.get(id)).filter((l): l is PPLeg => !!l);
  const all = tickets.map((ticket) => ({ ticket, odds: legsOf(ticket).reduce((p, l) => p * l.odds, 1) }));
  if (!all.length) return null;
  const top = all.reduce((a, x) => (x.odds > a.odds + 1e-9 ? x : a));
  if (all.every((x) => x.odds > top.odds - 1e-9)) return null;
  const typical = new Map(pool.tiers.map((t) => {
    const mine = pool.legs.filter((l) => l.tier === t.id);
    return [t.id, mine.reduce((a, l) => a + Math.log(l.odds), 0) / Math.max(1, mine.length)];
  }));
  const extra = (l: PPLeg) => Math.log(l.odds) - (typical.get(l.tier) ?? 0);
  return { ...top, leg: legsOf(top.ticket).reduce((a, l) => (extra(l) > extra(a) + 1e-9 ? l : a)) };
}
