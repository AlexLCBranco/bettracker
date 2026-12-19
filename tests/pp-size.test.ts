// BT-133: batch sizes. Owner, 2026-12-18: Micro is the lowest bet the book takes and the only hard floor; Small, Medium and
// Big are the AVERAGE stake ("the average is very important so one pp win feels the same"); Custom is the typed minimum.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TIERS, equalPayoutStakes, fitStakes, moveBook, pickSize, raisedAverage, stakeRule, startingCeiling, startingSize, suggestStake, typeStake, validateBatch, type PPBatch, type PPLeg, type PPTicket } from '@/lib/pp';
import { effectiveScheme, generate, preview, rng, type PPScheme } from '@/lib/ppBuilder';
import { lowestAt, PP_SIZES, readLowestBets, sizeAmount, sizeLabel, sizeOf, stakeLabel, withLowest, type PPSize } from '@/lib/ppSize';
import { replaceLeg } from '@/lib/ppReplace';
import { buildExport, parseImport } from '@/lib/transfer';

const leg = (id: string, tier: string, odds: number): PPLeg => ({ id, sport: '', game: `${id} game`, market: '', selection: id, odds, tier, result: 'pending', actual: '', note: '', parts: [] });
const ticket = (number: number, legIds: string[], stake: number | null): PPTicket => ({ id: `t${number}`, number, legIds, placed: true, oddsOverride: null, stake });
const batchOf = (over: Partial<PPBatch> = {}): PPBatch => ({ id: 'b', name: 'b', placedDate: '2026-12-18', book: '', stake: 0.5, targetOdds: 20, money: 'real', scheme: null, notes: '', tiers: DEFAULT_TIERS, legs: [], tickets: [], createdAt: '', updatedAt: '', ...over });
const cents = (n: number) => Math.round(n * 100);
const total = (xs: number[]) => xs.reduce((a, x) => a + cents(x), 0);
const payTheSame = (odds: number[], stakes: number[]) => {
  const low = Math.max(...odds.map((o, i) => (stakes[i]! - 0.00501) * o));
  const high = Math.min(...odds.map((o, i) => (stakes[i]! + 0.00501) * o));
  expect(low).toBeLessThanOrEqual(high);
};
const AVERAGES: [PPSize, number][] = [['small', 1], ['medium', 2], ['big', 5]];

describe('the sizes', () => {
  it('names and amounts; a lowest bet above a size changes only Micro', () => {
    expect(PP_SIZES.map((x) => x.name)).toEqual(['Micro', 'Small', 'Medium', 'Big', 'Custom']);
    expect(PP_SIZES.map((x) => sizeAmount(x.id, 0.5))).toEqual([0.5, 1, 2, 5, null]);
    expect(PP_SIZES.map((x) => sizeAmount(x.id, 3))).toEqual([3, 1, 2, 5, null]);
    expect(PP_SIZES.map((x) => stakeLabel(x.id).split(' ')[0])).toEqual(['Minimum', 'Average', 'Average', 'Average', 'Minimum']);
  });
  it('only Micro’s floor is hard; the others never go under the book’s lowest bet', () => {
    expect(stakeRule({ stake: 1, size: 'micro', lowest: 1 })).toEqual({ amount: 1, kind: 'minimum', hard: true, lowest: 1 });
    expect(stakeRule({ stake: 1, size: 'small', lowest: 0.8 })).toEqual({ amount: 1, kind: 'average', hard: false, lowest: 0.8 });
    expect(stakeRule({ stake: 1, size: 'custom', lowest: 0.8 })).toEqual({ amount: 1, kind: 'minimum', hard: false, lowest: 0.8 });
    expect(stakeRule({ stake: 0.3, size: 'custom', lowest: 0.5 })).toMatchObject({ amount: 0.3, lowest: 0.3 });
  });
  it('batches from before: exactly 0.50 is Micro, anything else Custom, also at a size’s amount', () => {
    expect([0.5, 1, 2, 5, 0.51].map((stake) => sizeOf({ stake }))).toEqual(['micro', 'custom', 'custom', 'custom', 'custom']);
    expect(sizeLabel({ stake: 0.5 })).toBe('Micro');
    expect(sizeLabel({ stake: 1 })).toBe('');
    expect(stakeRule({ stake: 1 })).toEqual({ amount: 1, kind: 'minimum', hard: false, lowest: 0.5 });
    expect(sizeOf({ stake: 0.5, size: 'custom' })).toBe('custom');
  });
});

describe('the lowest bet of a book', () => {
  it('0.50 with no book or a book without its own; matched however the name is typed', () => {
    const all = withLowest(withLowest({}, ' Bet 365 ', 1), 'Betano', 0.804);
    expect(lowestAt(all, '')).toBe(0.5);
    expect(lowestAt(all, 'Novibet')).toBe(0.5);
    expect(lowestAt(all, 'constructor')).toBe(0.5);
    expect(['bet365', 'BET 365', 'Bet365 '].map((b) => lowestAt(all, b))).toEqual([1, 1, 1]);
    expect(lowestAt(all, 'BETANO')).toBe(0.8);
    expect(lowestAt(withLowest(all, 'bet365', 2), 'Bet 365')).toBe(2);
    expect(withLowest(all, 'BET365', 0.5)).toEqual({ betano: 0.8 });
    expect(withLowest(all, ' ', 2)).toBe(all);
    expect(withLowest(all, 'x', 0)).toBe(all);
  });
  it('a stored map is cleaned', () => {
    expect(readLowestBets({ 'Bet 365': 1, a: 0, b: '2', c: -1, d: 0.5, '': 3 })).toEqual({ bet365: 1 });
    expect(readLowestBets(null)).toEqual({});
    expect(readLowestBets([1])).toEqual({});
  });
});

describe('Small, Medium and Big: the average', () => {
  it.each(AVERAGES)('%s costs PPs × %d within rounding and pays the same on every PP, odds close or very spread', (size, amount) => {
    const r = rng(7);
    for (const spread of [2, 12]) {
      for (let k = 0; k < 100; k++) {
        const odds = Array.from({ length: 20 }, () => 17 + r() * spread);
        const { stakes, lowered } = fitStakes(odds, stakeRule({ stake: amount, size, lowest: 0.5 }));
        expect(Math.abs(total(stakes) - 20 * cents(amount))).toBeLessThanOrEqual(10); // half a cent a PP at the very most
        expect(lowered).toBeNull();
        expect(raisedAverage(stakeRule({ stake: amount, size }), stakes)).toBeNull();
        expect(Math.min(...stakes)).toBeLessThan(amount);
        payTheSame(odds, stakes);
      }
    }
  });
  it('the longest PP held at the book’s lowest bet: it gets that, the others rise with it, and by how much', () => {
    const odds = [60, 20, 15, 24];
    const rule = stakeRule({ stake: 1, size: 'small', lowest: 0.5 });
    const { stakes } = fitStakes(odds, rule);
    expect(stakes).toEqual(equalPayoutStakes(odds, 0.5)); // 0.50 1.50 2.00 1.25
    expect(raisedAverage(rule, stakes)).toBe(1.31);
    // a book whose lowest is above the size's amount
    const dear = stakeRule({ stake: 1, size: 'small', lowest: 2 });
    expect(Math.min(...fitStakes([20, 22, 25], dear).stakes)).toBe(2);
    expect(raisedAverage(dear, fitStakes([20, 22, 25], dear).stakes)).toBeGreaterThan(2);
    expect(raisedAverage(stakeRule({ stake: 0.5 }), [0.5, 2])).toBeNull();
  });
  it('in the builder: the size only changes the stakes, and a ceiling brings a soft one down', () => {
    const legs = [leg('mm', 'mm', 2), ...[1.7, 1.8, 1.9, 2, 2.1].map((o, i) => leg(`m${i}`, 'major', o)), ...[4, 4.2, 4.4, 4.6, 4.8, 5, 5.2, 5.4, 5.6, 7].map((o, i) => leg(`s${i}`, 'shot', o))];
    const s: PPScheme = { count: 20, target: 20, bandMin: 8, bandMax: 60, majorsPerPP: [1], shotsPerPP: 1, shotsPerPPAuto: false, plannedShots: null, shotCount: 0, avoidPairs: false, seed: 1 };
    const at = (over: Partial<PPBatch>) => {
      const b = batchOf({ legs, ...over });
      const eff = effectiveScheme(b, s);
      const g = generate(b, eff);
      return { g, pv: preview(b, eff, g) };
    };
    const micro = at({ stake: 0.5, size: 'micro' });
    const small = at({ stake: 1, size: 'small' });
    expect(small.g.tickets.map((t) => t.legIds)).toEqual(micro.g.tickets.map((t) => t.legIds));
    expect(Math.abs(cents(small.pv.totalStake) - 2000)).toBeLessThanOrEqual(10);
    expect(micro.pv.totalStake).toBeGreaterThan(10);
    const held = at({ stake: 0.5, size: 'micro', ceiling: 10 }).pv;
    expect(held).toMatchObject({ lowered: null, stakes: micro.pv.stakes });
    expect(held.over).toBeGreaterThan(0);
    const fit = at({ stake: 1, size: 'small', ceiling: 18 }).pv;
    expect(fit.over).toBe(0);
    expect(fit.totalStake).toBeLessThanOrEqual(18);
    expect(fit.lowered).toEqual({ from: 1, to: 0.9 });
  });
});

describe('a PP added or swapped later pays what the others pay, also under the size’s amount', () => {
  const legs = [leg('mm', 'mm', 2), leg('a', 'shot', 10), leg('z', 'shot', 16)];
  it('added by hand', () => {
    const b = batchOf({ stake: 1, size: 'small', lowest: 0.5, legs, tickets: [ticket(1, ['mm', 'a'], 1)] }); // pays 20
    expect(suggestStake(32, b)).toBe(0.63);
    expect(suggestStake(16, b)).toBe(1.25);
    expect(suggestStake(80, b)).toBe(0.5); // never under the book's lowest bet
    expect(suggestStake(40, { ...b, size: 'custom' })).toBe(0.5);
    expect(suggestStake(40, { ...b, size: 'micro' })).toBe(1);
    expect(suggestStake(40, { ...b, tickets: [], lowest: 2 })).toBe(2);
  });
  it('with a swapped leg', () => {
    const b = batchOf({ stake: 1, size: 'small', lowest: 0.5, legs, tickets: [ticket(1, ['mm', 'a'], 1), { ...ticket(2, ['a'], 2), placed: false }] });
    const after = replaceLeg(b, { legId: 'a', main: 'z', typed: [], prices: { z: 40 }, lines: { t1: { choice: 'keep' }, t2: { choice: 'swap' } } });
    expect(after.lines.map((l) => l.error)).toEqual(['', '']);
    expect(after.tickets[1]).toMatchObject({ legIds: ['z'], stake: 0.5 }); // 20 ÷ 40, half the size's amount
    expect(after.tickets[0]!.stake).toBe(1);
  });
});

describe('choosing', () => {
  const micro = batchOf({ id: 'm', placedDate: '2026-12-10', ceiling: 10 });
  const big = batchOf({ id: 'g', placedDate: '2026-12-11', stake: 5, size: 'big', ceiling: 80 });
  const custom = batchOf({ id: 'c', placedDate: '2026-12-12', stake: 1.2, size: 'custom' });
  it('Micro to begin with, then the last batch’s size; a Custom one’s amount too', () => {
    expect(startingSize([])).toEqual({ size: 'micro', typed: null });
    expect(startingSize([micro, big])).toEqual({ size: 'big', typed: null });
    expect(startingSize([micro, big, custom])).toEqual({ size: 'custom', typed: 1.2 });
  });
  it('the ceiling is remembered per size; a size used for the first time has none', () => {
    const all = [micro, big, custom];
    expect((['micro', 'small', 'big', 'custom'] as const).map((s) => startingCeiling(all, s))).toEqual([10, null, 80, null]);
  });
  it('in Edit: a size puts its amount and its ceiling, an amount typed over it makes it Custom, and no PP’s stake changes', () => {
    const b = batchOf({ book: 'Betano', ceiling: 10, legs: [leg('a', 'shot', 4)], tickets: [ticket(1, ['a'], 0.7), ticket(2, ['a'], null)] });
    const kept = [0.7, 0.5];
    const asBig = pickSize(b, 'big', { betano: 1 }, [b, micro, big]);
    expect(asBig).toMatchObject({ size: 'big', stake: 5, lowest: 1, ceiling: 80 });
    expect(asBig.tickets!.map((t) => t.stake)).toEqual(kept);
    expect(pickSize(b, 'small', {}, [b, micro])).toMatchObject({ size: 'small', stake: 1, lowest: 0.5, ceiling: null });
    expect(pickSize({ ...b, stake: 5, size: 'big' }, 'micro', { betano: 1 }, [])).toMatchObject({ size: 'micro', stake: 1, lowest: 1 });
    expect(pickSize({ ...b, stake: 5, size: 'big' }, 'custom', {}, [])).toMatchObject({ size: 'custom', stake: 5 });
    const typed = typeStake({ ...b, size: 'small', stake: 0.5 }, 1.3);
    expect(typed).toMatchObject({ size: 'custom', stake: 1.3 });
    expect(typed).not.toHaveProperty('ceiling');
    expect(typed.tickets!.map((t) => t.stake)).toEqual(kept);
  });
  it('another book in Edit: Micro follows its lowest bet until there are PPs', () => {
    const lows = { betano: 1 };
    expect(moveBook(batchOf(), 'Betano', lows)).toEqual({ book: 'Betano', lowest: 1, stake: 1 });
    expect(moveBook(batchOf({ size: 'small', stake: 1 }), 'Betano', lows)).toEqual({ book: 'Betano', lowest: 1 });
    expect(moveBook(batchOf({ tickets: [ticket(1, ['a'], null)] }), 'Betano', lows)).toEqual({ book: 'Betano' });
  });
});

describe('saved, exported and imported', () => {
  it('validation', () => {
    const raw = { placedDate: '2026-12-18', stake: 1 };
    const none = validateBatch(raw);
    expect(none).not.toHaveProperty('value.size');
    expect(none).not.toHaveProperty('value.lowest');
    expect(validateBatch({ ...raw, size: 'small', lowest: 0.8 })).toMatchObject({ ok: true, value: { size: 'small', lowest: 0.8, stake: 1 } });
    expect(validateBatch({ ...raw, size: 'huge' })).toEqual({ ok: false, error: 'Unknown batch size' });
    expect(validateBatch({ ...raw, lowest: 0 })).toEqual({ ok: false, error: "The book's lowest bet must be a number above 0" });
    expect(validateBatch({ ...raw, size: 'small', stake: 0 })).toEqual({ ok: false, error: 'Average stake per PP must be a number above 0' });
  });
  it('the size and the books’ lowest bets survive; a file from before has neither', () => {
    const file = JSON.parse(JSON.stringify(buildExport([], '0.0.0', undefined, [], [batchOf({ id: 'a', size: 'small', stake: 1, lowest: 0.8 }), batchOf({ id: 'b' })], [], [], [], [], { betano: 0.8 })));
    const back = parseImport(file);
    if (!back.ok) throw new Error(back.error);
    expect(back.batches.map((b) => [b.size, b.lowest])).toEqual([['small', 0.8], [undefined, undefined]]);
    expect(back.lowestBets).toEqual({ betano: 0.8 });
    delete file.lowestBets;
    expect(parseImport(file)).toMatchObject({ ok: true, lowestBets: {} });
  });
});
