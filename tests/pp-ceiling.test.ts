// BT-132: an optional ceiling on what a PP batch costs. Owner, 2026-12-18 (20 PPs had cost 12.51, he wants 10 at most):
// Micro's minimum is hard, so over the ceiling Generate waits; the other sizes' stakes come down together to fit.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TIERS, equalPayoutStakes, fitStakes, mostPPs, overCeiling, stakeRule, startingCeiling, suggestStake, validateBatch, type PPBatch, type PPLeg, type PPTicket, type StakeRule } from '@/lib/pp';
import { ceilingHelp, longestPP } from '@/lib/ppCeiling';
import { effectiveScheme, generate, preview, rng, startingScheme, type PPScheme } from '@/lib/ppBuilder';
import { buildExport, parseImport } from '@/lib/transfer';

const leg = (id: string, tier: string, odds: number, game = `${id} game`): PPLeg => ({ id, sport: '', game, market: '', selection: id, odds, tier, result: 'pending', actual: '', note: '', parts: [] });
const scheme = (over: Partial<PPScheme> = {}): PPScheme => ({ count: 20, target: 20, bandMin: 8, bandMax: 60, majorsPerPP: [1], shotsPerPP: 1, shotsPerPPAuto: false, plannedShots: null, shotCount: 0, avoidPairs: false, seed: 1, ...over });
const ticket = (number: number, legIds: string[], stake: number | null): PPTicket => ({ id: `t${number}`, number, legIds, placed: true, oddsOverride: null, stake });
const batchOf = (over: Partial<PPBatch> = {}): PPBatch => ({ id: 'b', name: 'b', placedDate: '2026-12-18', book: '', stake: 0.5, targetOdds: 20, money: 'real', scheme: null, notes: '', tiers: DEFAULT_TIERS, legs: [], tickets: [], createdAt: '', updatedAt: '', ...over });

const micro: StakeRule = { amount: 0.5, kind: 'minimum', hard: true, lowest: 0.5 };
const small: StakeRule = { amount: 1, kind: 'average', hard: false, lowest: 0.5 };
const custom: StakeRule = { amount: 1, kind: 'minimum', hard: false, lowest: 0.5 };
const cents = (n: number) => Math.round(n * 100);
const total = (xs: number[]) => xs.reduce((a, x) => a + cents(x), 0);
/** Every PP pays the same, within what rounding its stake to the cent can move. */
const payTheSame = (odds: number[], stakes: number[]) => {
  const low = Math.max(...odds.map((o, i) => (stakes[i]! - 0.00501) * o));
  const high = Math.min(...odds.map((o, i) => (stakes[i]! + 0.00501) * o));
  expect(low).toBeLessThanOrEqual(high);
};

describe('a hard minimum (Micro, and every batch until BT-133)', () => {
  const odds = [30, 20, 15, 24]; // 0.50 + 0.75 + 1.00 + 0.63 = 2.88
  it('under, exactly at and over the ceiling; the stakes are the same with and without one', () => {
    const plain = { stakes: equalPayoutStakes(odds, 0.5), total: 2.88, lowered: null };
    expect(fitStakes(odds, micro)).toEqual({ ...plain, over: 0 });
    expect(fitStakes(odds, micro, 3)).toEqual({ ...plain, over: 0 });
    expect(fitStakes(odds, micro, 2.88)).toEqual({ ...plain, over: 0 });
    expect(fitStakes(odds, micro, 2.87)).toEqual({ ...plain, over: 0.01 });
    expect(fitStakes(odds, micro, 1)).toEqual({ ...plain, over: 1.88 });
    expect(fitStakes([], micro, 1)).toEqual({ stakes: [], total: 0, over: 0, lowered: null });
  });
  it('every batch has it, whatever its minimum', () => {
    expect(stakeRule({ stake: 0.5 })).toEqual(micro);
    expect(stakeRule({ stake: 2 })).toMatchObject({ hard: true, lowest: 2 });
  });
  it('the most PPs a ceiling could ever pay for', () => {
    expect(mostPPs(micro, 10)).toBe(20);
    expect(mostPPs(micro, 9.99)).toBe(19);
    expect(mostPPs({ lowest: 0.1 }, 0.3)).toBe(3);
    expect(mostPPs(micro, 0.4)).toBe(0);
  });
});

describe('soft stakes (the other sizes, BT-133)', () => {
  it('with no ceiling, or one that fits, nothing is lowered', () => {
    const odds = [30, 20, 15, 24];
    expect(fitStakes(odds, custom).stakes).toEqual(equalPayoutStakes(odds, 1));
    expect(fitStakes(odds, custom, 100)).toMatchObject({ lowered: null, over: 0 });
    expect(total(fitStakes(odds, small).stakes)).toBe(400);
  });
  it('come down together, only as far as needed, every PP paying the same, never over by a cent', () => {
    const r = rng(3);
    for (let k = 0; k < 400; k++) {
      const odds = Array.from({ length: 2 + Math.floor(r() * 40) }, () => 15 + r() * (k % 2 ? 4 : 18));
      for (const rule of [small, custom]) {
        const full = fitStakes(odds, rule);
        const least = total(odds.map((o) => Math.max(0.5, Math.round((0.5 * Math.max(...odds) * 100) / o) / 100)));
        const ceiling = Math.floor(least + r() * (total(full.stakes) - least)) / 100;
        const fit = fitStakes(odds, rule, ceiling);
        if (total(full.stakes) <= cents(ceiling)) continue;
        expect(fit.over).toBe(0);
        expect(total(fit.stakes)).toBeLessThanOrEqual(cents(ceiling));
        // just enough: less than a cent per PP is left
        expect(cents(ceiling) - total(fit.stakes)).toBeLessThan(odds.length);
        expect(Math.min(...fit.stakes)).toBeGreaterThanOrEqual(0.5);
        payTheSame(odds, fit.stakes);
        const level = rule.kind === 'average' ? total(fit.stakes) / 100 / odds.length : Math.min(...fit.stakes);
        expect(Math.abs(fit.lowered!.to - level)).toBeLessThanOrEqual(0.00501);
        expect(fit.lowered!.to).toBeLessThanOrEqual(fit.lowered!.from);
      }
    }
  });
  it('wait when fitting would need a stake under the book’s lowest bet', () => {
    const odds = [30, 20, 15, 24]; // at 0.50 on the longest: 2.88
    expect(fitStakes(odds, small, 2.88)).toMatchObject({ over: 0, total: 2.88, stakes: [0.5, 0.75, 1, 0.63] });
    expect(fitStakes(odds, small, 2.8)).toMatchObject({ over: 0.08, total: 2.88, lowered: null });
    expect(fitStakes(odds, custom, 2.8)).toMatchObject({ over: 0.08, lowered: null });
  });
  it('the owner’s wording: 20 PPs at 1.00 on average down to 0.90 for a ceiling of 18', () => {
    const odds = Array.from({ length: 20 }, (_, i) => 18 + (i % 5));
    const fit = fitStakes(odds, small, 18);
    expect(fit.lowered!.from).toBe(1);
    expect(fit.lowered!.to).toBeCloseTo(0.9, 1);
    expect(fit.total).toBeLessThanOrEqual(18);
  });
});

// 20 PPs: each Major on 4, each shot on 2. The shots' odds are far apart, so the longest PP makes the others dear.
const pool = [leg('mm', 'mm', 2), ...[1.7, 1.8, 1.9, 2, 2.1].map((o, i) => leg(`m${i}`, 'major', o)), ...[4, 4.2, 4.4, 4.6, 4.8, 5, 5.2, 5.4, 5.6, 7].map((o, i) => leg(`s${i}`, 'shot', o))];
const at = (ceiling: number | null, legs = pool) => ({ legs, tiers: DEFAULT_TIERS, stake: 0.5, ceiling });
const cost = (legs: PPLeg[], s: PPScheme, ceiling: number | null = null) => {
  const b = at(ceiling, legs);
  const eff = effectiveScheme(b, s);
  const g = generate(b, eff);
  return { g, pv: preview(b, eff, g) };
};

describe('in the builder', () => {
  it('the preview compares the total stake with the ceiling and changes no stake', () => {
    const none = cost(pool, scheme()).pv;
    expect(none).toMatchObject({ over: 0, lowered: null });
    expect(none.totalStake).toBeGreaterThan(10);
    expect(cost(pool, scheme(), none.totalStake).pv.over).toBe(0);
    const over = cost(pool, scheme(), 10).pv;
    expect(over.over).toBeCloseTo(none.totalStake - 10, 9);
    expect(over.stakes).toEqual(none.stakes);
  });
  it('fewer PPs: the nearest number that really fits, shots and Majors still even', () => {
    for (const ceiling of [10, 8.5, 7]) {
      const { fewer } = ceilingHelp(at(ceiling), scheme());
      expect(fewer).not.toBeNull();
      expect(fewer!.count).toBeLessThan(20);
      const { g, pv } = cost(pool, scheme({ count: fewer!.count, seed: fewer!.seed }), ceiling);
      expect(g).toMatchObject({ even: { ok: true }, underMin: 0, noDraw: false });
      expect(g.tickets).toHaveLength(fewer!.count);
      expect(pv).toMatchObject({ over: 0, totalStake: fewer!.total });
      const uses = (tier: string) => new Set(pool.filter((l) => l.tier === tier).map((l) => g.tickets.filter((t) => t.legIds.includes(l.id)).length));
      expect(uses('major').size).toBe(1);
      expect(uses('shot').size).toBe(1);
    }
    expect(ceilingHelp(at(10), scheme()).fewer!.count).toBe(10); // 10 is the only lower number 5 Majors and 10 shots split over
    // with 5 shots 15 PPs would split too, but 15 at 0.50 is over: it walks on down
    const five = pool.filter((l) => l.tier !== 'shot' || Number(l.id.slice(1)) < 5);
    expect(ceilingHelp(at(7.2, five), scheme()).fewer!.count).toBe(10);
  });
  it('no lower number with these legs: the nearest PPs and shots that would fit, and which go out', () => {
    // 10 PPs is the fewest 10 shots can be on: 4.50 pays for 9 at most
    const help = ceilingHelp(at(4.5), scheme({ count: 10 }));
    expect(help.fewer).toBeNull();
    const o = help.withShots!;
    expect(o).toMatchObject({ count: 5, shots: 5, add: 0 });
    const left = pool.filter((l) => !o.out.includes(l));
    expect(left.filter((l) => l.tier === 'shot')).toHaveLength(o.shots);
    expect([1, 2, 3].some((seed) => cost(left, scheme({ count: o.count, seed }), 4.5).pv.over === 0)).toBe(true);
    // a ceiling nothing can meet offers nothing
    expect(ceilingHelp(at(0.4), scheme({ count: 10 }))).toEqual({ fewer: null, withShots: null, shuffle: null });
  });
  it('shuffle: offered only when another draw of the same PPs fits', () => {
    const totals = Array.from({ length: 24 }, (_, i) => cost(pool, scheme({ seed: i + 1 })).pv.totalStake);
    const cheapest = Math.min(...totals);
    expect(cheapest).toBeLessThan(Math.max(...totals));
    const s = scheme({ seed: totals.indexOf(Math.max(...totals)) + 1 });
    const seen = Array.from({ length: 24 }, (_, i) => cost(pool, { ...s, seed: s.seed + i }).pv.totalStake);
    const { shuffle } = ceilingHelp(at(Math.min(...seen)), s);
    expect(cost(pool, { ...s, seed: shuffle!.seed }).pv.totalStake).toBe(shuffle!.total);
    expect(shuffle!.total).toBe(Math.min(...seen));
    expect(ceilingHelp(at(Math.min(...seen) - 0.01), s).shuffle).toBeNull();
  });
  it('the longest PP and the leg that makes it long', () => {
    const { g, pv } = cost(pool, scheme());
    const long = longestPP(at(null), g.tickets)!;
    expect(long.odds).toBeCloseTo(pv.odds.max, 9);
    expect(long.ticket.legIds).toContain(long.leg.id);
    expect(long.leg.id).toBe('s9'); // the 7.00 among shots around 5
    expect(longestPP(at(null), [])).toBeNull();
    expect(longestPP(at(null), [ticket(1, ['mm', 's0'], null), ticket(2, ['s0', 'mm'], null)])).toBeNull();
  });
  it('a big batch over its ceiling is worked out fast enough to do live', () => {
    const big = [leg('mm', 'mm', 2), ...Array.from({ length: 10 }, (_, i) => leg(`m${i}`, 'major', 1.6 + i * 0.05)), ...Array.from({ length: 50 }, (_, i) => leg(`s${i}`, 'shot', 4 + (i % 10) * 0.3))];
    const t0 = performance.now();
    expect(ceilingHelp(at(40, big), scheme({ count: 100 })).fewer).toMatchObject({ count: 50 });
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe('the setting', () => {
  it('a new batch takes the last one’s choice, on or off', () => {
    const on = batchOf({ id: 'a', placedDate: '2026-12-10', ceiling: 10 });
    const off = batchOf({ id: 'c', placedDate: '2026-12-11' });
    expect(startingCeiling([])).toBeNull();
    expect(startingCeiling([on])).toBe(10);
    expect(startingCeiling([on, off])).toBeNull();
    expect(startingCeiling([off, { ...on, placedDate: '2026-12-11', createdAt: '2' }])).toBe(10);
    // it belongs to the batch, not to its scheme
    expect(startingScheme(on, { ceiling: 10 })).not.toHaveProperty('ceiling');
  });
  it('validation: none by default, above 0, to the cent', () => {
    const raw = { placedDate: '2026-12-18', stake: 0.5 };
    const of = (ceiling: unknown) => validateBatch({ ...raw, ceiling });
    for (const x of [undefined, null, '']) expect(of(x)).not.toHaveProperty('value.ceiling');
    expect(of(10.004)).toMatchObject({ ok: true, value: { ceiling: 10 } });
    for (const x of [0, -1, 'ten', 0.001]) expect(of(x)).toEqual({ ok: false, error: 'The cost ceiling must be a number above 0' });
  });
  it('survives export and import; a file from before has none', () => {
    const file = JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [batchOf({ id: 'a', ceiling: 10 }), batchOf({ id: 'b' })])));
    const back = parseImport(file);
    if (!back.ok) throw new Error(back.error);
    expect(back.batches.map((b) => b.ceiling)).toEqual([10, undefined]);
  });
  it('after generating: says by how much every PP, placed or not, is over; nothing without a ceiling', () => {
    const tickets = [ticket(1, ['mm'], 6), { ...ticket(2, ['mm'], 3.5), placed: false }, ticket(3, ['mm'], null)];
    expect(overCeiling(batchOf({ tickets, ceiling: 10 }))).toBeNull(); // 6 + 3.50 + the batch's 0.50
    expect(overCeiling(batchOf({ tickets, ceiling: 9 }))).toEqual({ total: 10, over: 1 });
    expect(overCeiling(batchOf({ tickets }))).toBeNull();
  });
  it('a PP added by hand still never goes under a hard minimum, ceiling or not', () => {
    const b = batchOf({ legs: pool, tickets: [ticket(1, ['mm', 's0'], 1)], ceiling: 1 }); // pays 8
    expect(suggestStake(4, b)).toBe(2);
    expect(suggestStake(40, b)).toBe(0.5);
  });
});
