// BT-134: a batch paid with a bonus, topped up with his own money. Owner, 2026-12-18: "a pp using 0,50 bonus money with 20
// odds would only return 9,5 so the math would have to work around that".
import { describe, expect, it } from 'vitest';
import { bankroll, balanceOf, bookBalance, type MoneyEntry } from '@/lib/bankroll';
import { batchSummary, DEFAULT_TIERS, equalPayoutStakes, isMixed, onBonus, overCeiling, payWith, pickMoney, startingCeiling, suggestStake, ticketMoney, ticketView, validateBatch, type PPBatch, type PPLeg, type PPTicket } from '@/lib/pp';
import { bonusWarning, mostPaid, payBatch, placedSoFar } from '@/lib/ppBonus';
import { effectiveScheme, generate, preview, rng, typicalShotOdds, type PPScheme } from '@/lib/ppBuilder';
import { stillToFind } from '@/lib/ppCeiling';
import { batchTableText } from '@/lib/ppCopy';
import { bonusOffers, type Offer } from '@/lib/ppOffers';
import { buildExport, parseImport } from '@/lib/transfer';

const leg = (id: string, tier: string, odds: number, over: Partial<PPLeg> = {}): PPLeg => ({ id, sport: '', game: `${id} game`, market: '', selection: id, odds, tier, result: 'pending', actual: '', note: '', parts: [], ...over });
const batchOf = (over: Partial<PPBatch> = {}): PPBatch => ({ id: 'b', name: 'b', placedDate: '2026-12-18', book: 'Bet365', stake: 0.5, targetOdds: 20, money: 'real', scheme: null, notes: '', tiers: DEFAULT_TIERS, legs: [], tickets: [], createdAt: '', updatedAt: '', ...over });
const ticket = (number: number, legIds: string[], stake: number, over: Partial<PPTicket> = {}): PPTicket => ({ id: `t${number}`, number, legIds, placed: true, oddsOverride: null, stake, ...over });
const cents = (n: number) => Math.round(n * 100);
const sum = (xs: number[]) => xs.reduce((a, x) => a + cents(x), 0);
/** Every win is worth the same, within what rounding each stake to the cent can move. */
const winTheSame = (odds: number[], p: { stakes: number[]; onBonus: boolean[] }, lowest = 0.5) => {
  const per = odds.map((o, i) => (p.onBonus[i] ? o - 1 : o));
  const free = per.map((o, i) => ({ o, x: p.stakes[i]! }));
  const low = Math.max(...free.filter((f) => f.x > lowest).map((f) => (f.x - 0.00501) * f.o), 0);
  const high = Math.min(...free.map((f) => (f.x + 0.00501) * f.o));
  expect(low).toBeLessThanOrEqual(high);
};

describe('one win is worth the same on either money', () => {
  const b = batchOf({ legs: [leg('a', 'mm', 20)], bonus: 10, ceiling: 5 });
  it('0.50 of bonus at 20.00 pays 9.50; for 10.00 it takes 0.53', () => {
    expect(ticketView(ticket(1, ['a'], 0.5, { bonus: true }), b)).toMatchObject({ potential: 9.5, money: 'bonus', bonus: true, stake: 0.5 });
    expect(ticketView(ticket(1, ['a'], 0.5), b)).toMatchObject({ potential: 10, money: 'real', bonus: false });
    const own = { ...ticket(1, ['a'], 0.5), placed: false };
    expect(payWith(own, b, true)).toMatchObject({ stake: 0.53, bonus: true });
    const back = payWith(payWith(own, b, true), b, false);
    expect(back.stake).toBe(0.5);
    expect(back).not.toHaveProperty('bonus');
    // placed: the stake is what the book has
    expect(payWith({ ...own, placed: true }, b, true)).toMatchObject({ stake: 0.5, bonus: true });
    // a new PP brings in what the others do
    const withOne = { ...b, tickets: [ticket(1, ['a'], 0.5)] };
    expect(suggestStake(20, withOne, true)).toBe(0.53);
    expect(suggestStake(20, withOne, false)).toBe(0.5);
  });
  it('in a mixed batch and on every PP of an all-bonus one, no stake under the lowest bet', () => {
    const r = rng(7);
    for (let k = 0; k < 150; k++) {
      const odds = Array.from({ length: 2 + Math.floor(r() * 25) }, () => 8 + r() * 30);
      for (const over of [{}, { size: 'small' as const, stake: 1, lowest: 0.5 }]) {
        const all = payBatch(odds, batchOf({ money: 'bonus', ...over }));
        winTheSame(odds, all);
        expect(all.onBonus.every(Boolean)).toBe(true);
        const mixed = payBatch(odds, batchOf({ bonus: 1 + Math.round(r() * 1000) / 100, ceiling: null, ...over }));
        winTheSame(odds, mixed);
        for (const p of [all, mixed]) expect(Math.min(...p.stakes)).toBeGreaterThanOrEqual(0.5);
        expect(sum([mixed.bonusUsed, mixed.own])).toBe(sum(mixed.stakes));
        expect(sum(mixed.stakes.filter((_, i) => mixed.onBonus[i]))).toBe(cents(mixed.bonusUsed));
      }
    }
  });
  it('no bonus: stakes as before', () => {
    const odds = [30, 20, 15, 24];
    expect(payBatch(odds, batchOf())).toMatchObject({ stakes: equalPayoutStakes(odds, 0.5), onBonus: [false, false, false, false], bonusUsed: 0, own: 2.88 });
  });
});

describe('who goes on the bonus', () => {
  it('uses as much of it as any choice can, on small sets; never more than there is', () => {
    const r = rng(11);
    for (let k = 0; k < 60; k++) {
      const n = 3 + Math.floor(r() * 5);
      const odds = Array.from({ length: n }, () => Math.round((10 + r() * 20) * 100) / 100);
      const bonus = Math.round(100 * (0.6 + r() * 0.6 * n)) / 100;
      const p = payBatch(odds, batchOf({ bonus, ceiling: null }));
      let best = 0;
      for (let m = 0; m < 2 ** n; m++) {
        const per = odds.map((o, i) => (m & (1 << i) ? o - 1 : o));
        const used = sum(equalPayoutStakes(per, 0.5).filter((_, i) => m & (1 << i)));
        if (used <= cents(bonus)) best = Math.max(best, used);
      }
      expect(cents(p.bonusUsed)).toBe(best);
    }
  });
  it('a bigger batch fills it to a few cents, and more PPs than the bonus pays for go on his own money', () => {
    const r = rng(2);
    const odds = Array.from({ length: 30 }, () => 15 + r() * 10);
    const p = payBatch(odds, batchOf({ bonus: 10, ceiling: null }));
    expect(p.bonusUsed).toBeLessThanOrEqual(10);
    expect(p.bonusUsed).toBeGreaterThan(9.9);
    expect(p.own).toBeGreaterThan(5);
  });
  it('between equal ways, the longest PPs', () => {
    // either of them takes 0.53 of the bonus
    const odds = [20, 20.04];
    const p = payBatch(odds, batchOf({ bonus: 0.6, ceiling: null }));
    expect(p.onBonus).toEqual([false, true]);
  });
  it('the ceiling is his own money only: over it Micro waits, the other sizes come down', () => {
    const odds = Array.from({ length: 12 }, () => 20);
    expect(payBatch(odds, batchOf({ bonus: 4, ceiling: 2 }))).toMatchObject({ own: 2.5, over: 0.5, bonusUsed: 3.71 });
    const soft = payBatch(odds, batchOf({ size: 'small', stake: 1, lowest: 0.5, bonus: 5, ceiling: 4 }));
    expect(soft.over).toBe(0);
    expect(soft.own).toBeLessThanOrEqual(4);
    expect(soft.lowered).not.toBeNull();
    winTheSame(odds, soft);
    expect(mostPaid(batchOf({ bonus: 4, ceiling: 2 }))).toBe(12);
    expect(mostPaid(batchOf({ bonus: 4, ceiling: null }))).toBe(Infinity);
  });
});

const scheme = (over: Partial<PPScheme> = {}): PPScheme => ({ count: 20, target: 20, bandMin: 8, bandMax: 60, majorsPerPP: [1], shotsPerPP: 1, shotsPerPPAuto: false, plannedShots: null, shotCount: 0, avoidPairs: false, seed: 1, ...over });
const pool = (over: Partial<PPBatch> = {}, shots = [4.6, 4.7, 4.8, 4.9, 5, 5, 5.1, 5.2, 5.3, 5.4]) =>
  batchOf({ legs: [leg('mm', 'mm', 2), ...[1.9, 1.95, 2, 2.05, 2.1].map((o, i) => leg(`m${i}`, 'major', o)), ...shots.map((o, i) => leg(`s${i}`, 'shot', o))], bonus: 10, ...over });

/** The offer taken, with the legs it still needs found at their typical odds: the builder has to accept it as it is. */
function holds(b: PPBatch, s: PPScheme, o: Offer) {
  const majors = b.legs.filter((l) => l.tier === 'major');
  const typical = Math.round(Math.exp(majors.reduce((a, l) => a + Math.log(l.odds), 0) / majors.length) * 100) / 100;
  const full = { ...b, legs: [...b.legs, ...stillToFind(o.majorsToFind, 'major', typical), ...stillToFind(o.shotsToFind, 'shot', typicalShotOdds(b))] };
  const x = effectiveScheme(full, { ...s, count: o.count, seed: o.seed });
  const g = generate(full, x);
  expect(g.even.ok).toBe(true);
  expect(g.underMin).toBeFalsy();
  expect(g.tickets).toHaveLength(o.count);
  for (const tier of ['shot', 'major']) {
    const used = new Map<string, number>();
    for (const l of full.legs.filter((z) => z.tier === tier)) used.set(l.id, g.tickets.filter((t) => t.legIds.includes(l.id)).length);
    expect(new Set(used.values()).size).toBe(1);
  }
  const pv = preview(full, x, g);
  expect(pv).toMatchObject({ totalStake: o.total, bonusUsed: o.bonusUsed, own: o.own, over: 0 });
  expect(Math.min(...pv.stakes)).toBeGreaterThanOrEqual(0.5);
  expect(Math.abs(o.win - pv.totalPotential / o.count)).toBeLessThan(0.01);
  expect(o.own).toBeLessThanOrEqual(b.ceiling ?? 0);
  expect(sum([o.bonusUsed, o.bonusLeft])).toBe(cents(b.bonus!));
}

describe('the offers', () => {
  const at = (own: number, over: Partial<PPBatch> = {}) => {
    const b = pool({ ceiling: own, ...over });
    const { list, missing, tooSmall } = bonusOffers(b, scheme());
    for (const o of list) holds(b, scheme(), o);
    return { list, missing, tooSmall };
  };
  it('10 of bonus and 0 of his own: only what the bonus alone pays for', () => {
    const { list } = at(0);
    expect(list.map((o) => o.kind)).toEqual(['bonus']);
    expect(list[0]).toMatchObject({ count: 15, own: 0, shots: 15, shotsToFind: 5, majors: 5, majorsToFind: 0 });
    expect(list[0]!.bonusLeft).toBeGreaterThan(0);
  });
  it('and 2: with a little of his own, 20 PPs', () => {
    const { list } = at(2);
    expect(list.map((o) => [o.kind, o.count])).toEqual([['bonus', 15], ['least', 20]]);
    expect(list[1]!.own).toBeGreaterThan(0);
    expect(list[1]!.bonusLeft).toBeLessThan(0.5);
    expect(list[1]).toMatchObject({ shots: 10, shotsToFind: 0 });
  });
  it('and 5: the one that uses most of it too', () => {
    const { list } = at(5);
    expect(list.map((o) => o.kind)).toEqual(['bonus', 'least', 'most']);
    expect(list.map((o) => o.count)).toEqual([15, 20, 25]);
  });
  it('the number of PPs, the seed and the planned shots he has now change nothing', () => {
    const b = pool({ ceiling: 2 });
    expect(bonusOffers(b, scheme({ count: 7, seed: 99, plannedShots: 3 }))).toEqual(bonusOffers(b, scheme()));
  });
  it('a size’s stakes are kept, and the other sizes are offered too', () => {
    const { list } = at(5, { size: 'small', stake: 1, lowest: 0.5 });
    expect(list.length).toBeGreaterThan(0);
    for (const o of list) expect(Math.abs(o.total / o.count - 1)).toBeLessThan(0.03);
  });
  it('nothing fits: what is missing, and adding that much makes it fit', () => {
    const b = pool({ bonus: 2, ceiling: 0 });
    const { list, missing, tooSmall } = bonusOffers(b, scheme());
    expect([list, tooSmall]).toEqual([[], false]);
    expect(missing).toMatchObject({ count: 10 }); // the fewest the 10 shots split over
    expect(missing!.add).toBeGreaterThan(0);
    const more = bonusOffers({ ...b, ceiling: missing!.add }, scheme()).list;
    expect(more[0]).toMatchObject({ count: 10, own: missing!.add });
  });
  it('a bonus under any PP’s stake, no legs, no bonus, all bonus', () => {
    expect(bonusOffers(pool({ bonus: 0.3, ceiling: 0 }), scheme())).toEqual({ list: [], missing: null, tooSmall: true });
    for (const over of [{ legs: [] }, { bonus: null }, { money: 'bonus' as const }]) expect(bonusOffers(pool(over), scheme())).toEqual({ list: [], missing: null, tooSmall: false });
  });
});

describe('counting it afterwards', () => {
  // 20.00 each: won, lost, void, pending
  const legs = (['won', 'lost', 'void', 'pending'] as const).map((result) => leg(result, 'mm', 20, { result }));
  const tickets = legs.flatMap((l, i) => [ticket(2 * i + 1, [l.id], 0.53, { bonus: true }), ticket(2 * i + 2, [l.id], 0.5)]);
  const both = batchOf({ legs, tickets, bonus: 10, ceiling: 2.5 });
  const entry = (money: 'real' | 'bonus' | 'hypothetical', amount: number, over: Partial<MoneyEntry> = {}): MoneyEntry => ({ id: money, money, direction: 'in', amount, book: 'Bet365', date: '2026-12-01', note: '', expiry: null, createdAt: '', updatedAt: '', ...over });
  const entries = [entry('real', 100), entry('bonus', 10), entry('hypothetical', 1000)];
  const balances = (b: PPBatch) => {
    const x = bankroll(entries, [], '2026-12-19', ticketMoney([b]));
    return (['real', 'bonus', 'hypothetical'] as const).map((m) => Math.round(balanceOf(x, m, 'Bet365')! * 100) / 100);
  };

  it('profit, returned and converted go PP by PP', () => {
    // bonus: +10.07 for the win, nothing for the loss and the void; his own: +9.50, −0.50, 0
    expect(batchSummary(both)).toMatchObject({ staked: 4.12, stakedBonus: 2.12, stakedOwn: 2, returned: 20.57, profit: 19.07, bonusWon: 10.07 });
    expect(batchSummary(both).converted).toBeCloseTo(10.07 / 1.06, 6);
  });
  it('the bonus PPs come out of the bonus balance, the others out of the real one', () => {
    // real 100 + 9.50 − 0.50 − 0.50 pending + 10.07 won on the bonus; bonus 10 − won, lost and pending stakes
    expect(balances(both)).toEqual([118.57, 8.41, 1000]);
    expect(balances({ ...both, tickets: tickets.map((t) => ({ ...t, placed: false })) })).toEqual([100, 10, 1000]);
  });
  it('a hypothetical batch touches no real or bonus balance', () => {
    const h = { ...both, money: 'hypothetical' as const };
    // 1000 + 9.50 − 0.50 − 0.50 pending + 10.07
    expect(balances(h)).toEqual([100, 10, 1018.57]);
    expect(batchSummary(h)).toMatchObject({ profit: 19.07, bonusWon: 10.07, stakedBonus: 2.12 });
    expect(ticketView(tickets[0]!, h)).toMatchObject({ money: 'hypothetical', bonus: true, potential: 10.07 });
  });
  it('over what he’d add: only his own PPs count', () => {
    expect(overCeiling(both)).toBeNull();
    expect(overCeiling({ ...both, ceiling: 1.5 })).toEqual({ total: 2, over: 0.5 });
  });
  it('while placing: bonus left and his so far; a void one gave its stake back', () => {
    expect(placedSoFar(both)).toEqual({ bonus: 1.59, left: 8.41, own: 2 });
    expect(placedSoFar({ ...both, tickets: tickets.map((t) => ({ ...t, placed: t.number <= 2 })) })).toEqual({ bonus: 0.53, left: 9.47, own: 0.5 });
  });
  it('batches from before, all-bonus ones included, read the same', () => {
    const old = { ...both, bonus: undefined, ceiling: null, tickets: tickets.map((t) => ({ id: t.id, number: t.number, legIds: t.legIds, placed: true, oddsOverride: null, stake: 0.5 })) };
    expect(batchSummary(old)).toMatchObject({ staked: 4, profit: 18, returned: 21, converted: null, stakedBonus: 0 });
    expect(isMixed(old)).toBe(false);
    const all: PPBatch = { ...old, money: 'bonus' as const };
    expect(batchSummary(all)).toMatchObject({ staked: 4, profit: 19, returned: 19, converted: 19 / 2, stakedOwn: 0 });
    expect(isMixed(all)).toBe(false);
    expect(all.tickets.every((t) => onBonus(t, all))).toBe(true);
    // real 100 + both wins; the bonus lost the stakes of the won, the lost and the pending ones
    expect(balances(all)).toEqual([119, 7, 1000]);
  });
  it('copied, a bonus PP’s stake is in B$', () => {
    expect(batchTableText(both)).toContain('B$');
    expect(batchTableText({ ...both, money: 'hypothetical' })).toContain('(bonus)');
  });
});

describe('warnings', () => {
  const entry = (amount: number, expiry: string | null): MoneyEntry => ({ id: 'e', money: 'bonus', direction: 'in', amount, book: 'Bet365', date: '2026-12-01', note: '', expiry, createdAt: '', updatedAt: '' });
  const at = (b: PPBatch, amount: number, expiry: string | null) => bonusWarning(b, bookBalance(bankroll([entry(amount, expiry)], [], '2026-12-18', ticketMoney([b])), 'bonus', 'Bet365'));
  const dated = leg('c', 'mm', 20, { parts: [{ id: 'p', game: 'g', market: '', selection: 'Arsenal', date: '2026-12-27', void: false } as never] });

  it('more than the balance; the PPs already placed count back in', () => {
    const b = batchOf({ bonus: 10, ceiling: 0, legs: [dated] });
    expect(at(b, 8, null).short).toEqual({ have: 8, by: 2 });
    expect(at(b, 10, null)).toEqual({ short: null, expires: null });
    expect(at({ ...b, tickets: [ticket(1, ['c'], 4, { bonus: true })] }, 10, null).short).toBeNull();
  });
  it('expires before a dated leg of a PP on it', () => {
    const b = batchOf({ bonus: 10, ceiling: 0, legs: [dated, leg('x', 'mm', 20)] });
    expect(at(b, 10, '2026-12-25').expires).toMatchObject({ date: '2026-12-25', amount: 10, leg: 'Arsenal', day: '2026-12-27' });
    expect(at(b, 10, '2026-12-27').expires).toBeNull();
    const tickets = [{ ...ticket(1, ['x'], 0.5, { bonus: true }), placed: false }, { ...ticket(2, ['c'], 0.5), placed: false }];
    expect(at({ ...b, tickets }, 10, '2026-12-25').expires).toBeNull();
  });
  it('none without a balance, in H$ or with no bonus', () => {
    expect(bonusWarning(batchOf({ bonus: 10 }), null)).toEqual({ short: null, expires: null });
    expect(at(batchOf({ bonus: 10, money: 'hypothetical' }), 1, null).short).toBeNull();
    expect(at(batchOf(), 1, null).short).toBeNull();
  });
});

describe('the fields', () => {
  const ok = (raw: Record<string, unknown>) => {
    const v = validateBatch({ name: 'x', placedDate: '2026-12-18', stake: 0.5, ...raw });
    if (!v.ok) throw new Error(v.error);
    return v.value;
  };
  it('a bonus means his own money is a number, 0 when not typed', () => {
    expect(ok({ bonus: 10 })).toMatchObject({ bonus: 10, ceiling: 0 });
    expect(ok({ bonus: 10, ceiling: 2.5, bonusNote: ' min odds 3 ' })).toMatchObject({ ceiling: 2.5, bonusNote: 'min odds 3' });
    expect(ok({})).not.toHaveProperty('bonus');
    expect(ok({ money: 'bonus', bonus: 10, ceiling: 5 })).not.toHaveProperty('bonus');
    for (const raw of [{ bonus: 0 }, { bonus: 'x' }, { bonus: 10, ceiling: -1 }, { ceiling: 0 }]) expect(validateBatch({ name: 'x', placedDate: '2026-12-18', stake: 0.5, ...raw }).ok).toBe(false);
  });
  it('money changed to Bonus: its bonus becomes what it may cost; his own money is never another batch’s ceiling', () => {
    expect(pickMoney(batchOf({ bonus: 10, ceiling: 2 }), 'bonus')).toEqual({ money: 'bonus', bonus: null, ceiling: 10 });
    expect(pickMoney(batchOf({ bonus: 10 }), 'hypothetical')).toEqual({ money: 'hypothetical' });
    expect(startingCeiling([batchOf({ placedDate: '2026-12-19', bonus: 10, ceiling: 2 }), batchOf({ ceiling: 12 })], 'micro')).toBe(12);
  });
  it('exported and imported', () => {
    const b = batchOf({ legs: [leg('a', 'mm', 20)], tickets: [ticket(1, ['a'], 0.53, { bonus: true }), ticket(2, ['a'], 0.5)], bonus: 10, ceiling: 2.5, bonusNote: 'one bet', createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z' });
    const parsed = parseImport(JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [b]))));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.batches[0]).toMatchObject({ bonus: 10, ceiling: 2.5, bonusNote: 'one bet', tickets: [{ bonus: true }, {}] });
    expect(parsed.batches[0]!.tickets[1]).not.toHaveProperty('bonus');
  });
});
