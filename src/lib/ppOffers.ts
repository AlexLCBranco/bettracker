// BT-134: which batches a bonus (and a little of his own money) pays for. Every batch offered was drawn and priced first
// with the builder's own rules: even shots and Majors, games apart, no PP under the minimum odds, no stake under the
// book's lowest bet. The size's stakes are kept as they are, never lowered to fit more PPs in.

import { stakeRule, type PPBatch, type PPLeg } from './pp';
import type { Paid } from './ppBonus';
import { effectiveScheme, generate, majorSplits, preview, propose, roles, split, suggestedShots, typicalShotOdds, type PPScheme } from './ppBuilder';
import { stillToFind } from './ppCeiling';

type Pool = Pick<PPBatch, 'legs' | 'tiers'> & Paid;

export interface Offer {
  /** bonus: the most PPs the bonus alone pays for; least: the least of his own that uses it up; most: the most PPs within what he'd add. */
  kind: 'bonus' | 'least' | 'most';
  count: number;
  /** The draw that fits; with legs still to find it was drawn with typical ones in their place. */
  seed: number;
  shots: number;
  shotsToFind: number;
  majors: number;
  majorsToFind: number;
  total: number;
  bonusUsed: number;
  bonusLeft: number;
  own: number;
  /** What one win brings in. */
  win: number;
}

export interface Offers {
  list: Offer[];
  /** Nothing fits, but this smallest batch would with `add` more of his own; `pays`: the PPs his money pays for at those stakes. */
  missing: { count: number; add: number; pays: number } | null;
  /** The bonus is under what any one PP costs. */
  tooSmall: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export const MOST_PPS = 150;
/** Draws per number of PPs: small ones are quick, and luck counts for more in them. */
const triesFor = (count: number) => (count <= 40 ? 8 : 3);
/** So many numbers of PPs in a row with some PP always under the minimum odds: no other will do better. */
const GIVE_UP = 3;

/** The pool made to split evenly over `count` PPs: legs are only ever added (to find), never taken out. Null when that cannot be. */
function poolFor(pool: Pool, s: PPScheme, findMajors: boolean) {
  let legs: PPLeg[] = pool.legs;
  let majorsToFind = 0;
  for (const x of majorSplits(pool, s)) {
    if (x.per <= 0 || !x.split.shots || x.split.each != null) continue;
    if (!findMajors || !x.split.more) return null;
    const mine = pool.legs.filter((l) => l.tier === x.tier.id);
    const typical = Math.exp(mine.reduce((a, l) => a + Math.log(l.odds), 0) / mine.length);
    const add = x.split.more.shots - x.split.shots;
    legs = [...legs, ...stillToFind(add, x.tier.id, round2(typical))];
    majorsToFind += add;
  }
  const role = roles(pool.tiers);
  const tier = pool.tiers.find((t) => role.get(t.id)?.role === 'fixed');
  const have = tier ? pool.legs.filter((l) => l.tier === tier.id).length : 0;
  const { shotsPerPP: per } = effectiveScheme({ legs, tiers: pool.tiers }, s);
  let shots = 0;
  if (tier && per > 0) {
    shots = have || suggestedShots(s.count, per);
    const sp = split(s.count, per, shots);
    if (sp.each == null) {
      if (!sp.more) return null;
      shots = sp.more.shots;
    }
    legs = [...legs, ...stillToFind(shots - have, tier.id, typicalShotOdds(pool))];
  }
  const majors = legs.filter((l) => role.get(l.tier)?.role === 'share').length;
  return { legs, shots, shotsToFind: Math.max(0, shots - have), majors, majorsToFind };
}

type Draw = Omit<Offer, 'kind'>;

/** A few draws of `count` PPs, each priced with as much of the bonus as fits and no limit on his own money. None: no PP may be under the minimum odds; null: the legs do not split over so many. */
function draws(pool: Pool, s: PPScheme, count: number, findMajors: boolean): Draw[] | null {
  const p = poolFor(pool, { ...s, count }, findMajors);
  if (!p) return null;
  const mine = { ...pool, legs: p.legs, ceiling: null };
  const eff = effectiveScheme(mine, { ...s, count });
  // the average PP under the minimum: some PP always is
  if (propose(mine, eff).average < s.bandMin * 0.995) return [];
  const out: Draw[] = [];
  for (let seed = 1; seed <= triesFor(count); seed++) {
    const x = { ...eff, seed };
    const g = generate(mine, x);
    if (!g.even.ok) return null;
    if (!g.tickets.length || g.underMin) continue;
    const pv = preview(mine, x, g);
    out.push({
      count,
      seed,
      shots: p.shots,
      shotsToFind: p.shotsToFind,
      majors: p.majors,
      majorsToFind: p.majorsToFind,
      total: pv.totalStake,
      bonusUsed: pv.bonusUsed,
      bonusLeft: round2(pool.bonus! - pv.bonusUsed),
      own: pv.own,
      win: round2(pv.totalPotential / count),
    });
  }
  return out;
}

/** The ways to use `pool.bonus`, adding up to `pool.ceiling` of his own. `s.count`, the seed and the shots planned do not matter: the offers choose them. */
export function bonusOffers(pool: Pool, s: PPScheme): Offers {
  const none: Offers = { list: [], missing: null, tooSmall: false };
  if (pool.bonus == null || pool.money === 'bonus' || !pool.legs.length) return none;
  const { bonus } = pool;
  const add = pool.ceiling ?? 0;
  const rule = stakeRule(pool);
  // a PP costs at least this on average (rounding to the cent can take half a cent off)
  const unit = Math.max(rule.lowest, rule.amount - 0.005);
  const within = (money: number) => Math.min(MOST_PPS, Math.floor(money / unit + 1e-9));
  const cheapest = (xs: Draw[]) => xs.reduce<Draw | null>((a, x) => (a && a.own <= x.own ? a : x), null);

  // his Majors as they are first; only when no batch works with them, more to find
  let failed = 0;
  const draw = (count: number, findMajors: boolean): Draw[] => {
    if (failed >= GIVE_UP) return [];
    const all = draws(pool, s, count, findMajors);
    if (all) failed = all.length ? 0 : failed + 1;
    return all ?? [];
  };
  for (const findMajors of [false, true]) {
    const seen = new Map<number, Draw[]>();
    const at = (count: number) => {
      if (!seen.has(count)) seen.set(count, draw(count, findMajors));
      return seen.get(count)!;
    };
    /** The highest number of PPs, from what `money` could pay for at the very most down, with a draw that fits. */
    const highest = (money: number, fits: (x: Draw) => boolean): Draw | null => {
      for (let count = within(money); count >= 1; count--) {
        const all = at(count);
        const hit = cheapest(all.filter(fits));
        if (hit) return hit;
        // far over: skip the numbers of PPs that would be too
        const least = Math.min(...all.map((x) => x.total));
        if (Number.isFinite(least) && least > money * 1.1) count = Math.min(count, Math.ceil((count * money * 1.05) / least) + 1);
      }
      return null;
    };
    const some = (x: Draw) => x.own > 0 && x.own <= add && x.bonusUsed > 0;
    const alone = highest(bonus, (x) => x.own === 0);
    const most = add > 0 ? highest(bonus + add, some) : null;
    let least: Draw | null = null;
    if (most) for (let count = (alone?.count ?? 0) + 1; count <= most.count && !least; count++) least = cheapest(at(count).filter(some));
    const list: Offer[] = [];
    if (alone) list.push({ ...alone, kind: 'bonus' });
    if (least) list.push({ ...least, kind: 'least' });
    if (most && most.count !== least?.count) list.push({ ...most, kind: 'most' });
    if (list.length) return { list, missing: null, tooSmall: false };
  }
  for (let count = 1; count <= MOST_PPS; count++) {
    const next = cheapest(draw(count, false));
    if (next?.bonusUsed === 0) return { ...none, tooSmall: true };
    if (next) return { ...none, missing: { count, add: round2(next.own - add), pays: Math.min(count - 1, Math.floor((count * (bonus + add)) / next.total)) } };
  }
  return none;
}
