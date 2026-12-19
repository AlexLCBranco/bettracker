// BT-137: a ladder started from a won PP: the filled form, the link its rungs keep, and the "From the PP" figure.
import { describe, expect, it } from 'vitest';
import { readSource, type PPWinSource } from '@/lib/betSource';
import { bankroll, type MoneyEntry } from '@/lib/bankroll';
import { formToBet, newForm } from '@/lib/form';
import { ladderFromPP, ladderOrigin, laddersFrom, ladderSource, ppPaid, stakeNote } from '@/lib/ladderStart';
import { ticketMoney, ticketView, validateBatch, type PPBatch } from '@/lib/pp';
import { openBetsFrom, ppLegsOf } from '@/lib/ppBets';
import { detachPlan, ladderReport } from '@/lib/rollover';
import { summarize } from '@/lib/stats';
import type { Bet } from '@/lib/types';
import { bet } from './helpers';

/** PP 7: 0.50 at 2000 pays 1,000; PP 8 is a bonus PP (pays 999.50); PP 9 is not placed. */
function batchOf(over: Record<string, unknown> = {}, result = 'won'): PPBatch {
  const v = validateBatch({
    name: 'Batch 18/12', placedDate: '2026-11-20', book: 'Bet365', stake: 0.5, money: 'real',
    legs: [{ id: 'a', selection: 'A', odds: 40, tier: 'mm', result }, { id: 'b', selection: 'B', odds: 50, tier: 'shot', result: 'won' }],
    tickets: [
      { id: 't7', number: 7, legIds: ['a', 'b'], placed: true, stake: 0.5 },
      { id: 't8', number: 8, legIds: ['a', 'b'], placed: true, stake: 0.5, bonus: true },
      { id: 't9', number: 9, legIds: ['a', 'b'], placed: false, stake: 0.5 },
    ],
    ...over,
  });
  if (!v.ok) throw new Error(v.error);
  return { ...v.value, id: 'b1', createdAt: 'x', updatedAt: 'x' };
}
const viewOf = (b: PPBatch, id = 't7') => ticketView(b.tickets.find((t) => t.id === id)!, b);
const from = (ticket = 't7', over: Partial<PPWinSource> = {}): PPWinSource => ({ kind: 'pp-win', batch: 'b1', ticket, ...over });
const rung = (i: number, over: Partial<Bet>): Bet =>
  bet({ id: `r${i}`, rolloverId: 'L', ladder: { goalRungs: null, goalAmount: null, taken: false }, source: from(), createdAt: `2026-11-20T12:00:0${i}.000Z`, ...over });
const taken = { goalRungs: null, goalAmount: null, taken: true };
const open = (stake: number) => [rung(1, { stake, odds: 2, result: 'pending' })];
const lost = (stake: number) => [rung(1, { stake, odds: 2, result: 'lost' })];
const won4 = (stake: number) => [rung(1, { stake, odds: 2, result: 'won' }), rung(2, { stake: stake * 2, odds: 2, result: 'won', ladder: taken })];

describe('the filled form', () => {
  it('a real PP: what it paid, its book, real money; nothing about the bet itself', () => {
    const b = batchOf();
    expect(ladderFromPP(viewOf(b), b)).toEqual({ prefill: { stake: '1000', money: 'real', book: 'Bet365' }, source: from() });
  });

  it('a bonus PP: its winnings without the stake, as real money', () => {
    const b = batchOf();
    expect(ladderFromPP(viewOf(b, 't8'), b)!.prefill).toEqual({ stake: '999.5', money: 'real', book: 'Bet365' });
    const all = batchOf({ money: 'bonus' });
    expect(ladderFromPP(viewOf(all), all)!.prefill).toMatchObject({ stake: '999.5', money: 'real' });
  });

  it('a hypothetical PP: a hypothetical ladder, with the unit size it started at', () => {
    const b = batchOf({ money: 'hypothetical' });
    expect(ladderFromPP(viewOf(b), b, 100)).toEqual({ prefill: { stake: '1000', money: 'hypothetical', book: 'Bet365' }, source: from('t7', { unit: 100 }) });
    expect(ladderFromPP(viewOf(b), b)!.source).toEqual(from());
  });

  it('a payout with cents goes in and is saved exactly', () => {
    const b = batchOf({ legs: [{ id: 'a', selection: 'A', odds: 1.37, tier: 'mm', result: 'won' }, { id: 'b', selection: 'B', odds: 13.31, tier: 'shot', result: 'won' }] });
    const f = ladderFromPP(viewOf(b), b)!;
    const v = formToBet({ ...newForm({ book: 'Other', sport: '', situation: 'pregame', type: 'solo', money: 'hypothetical' }, '2026-12-19'), odds: '2', ...f.prefill });
    expect(v).toMatchObject({ ok: true, value: { stake: viewOf(b).potential, money: 'real', book: 'Bet365' } });
  });

  it('no ladder from a pending, lost, void or unplaced PP', () => {
    for (const r of ['pending', 'lost']) expect(ppPaid(viewOf(batchOf({}, r)))).toBeNull();
    const v = batchOf({ legs: [{ id: 'a', selection: 'A', odds: 40, tier: 'mm', result: 'void' }, { id: 'b', selection: 'B', odds: 50, tier: 'shot', result: 'void' }] });
    expect(ladderFromPP(viewOf(v), v)).toBeNull();
    expect(ladderFromPP(viewOf(batchOf(), 't9'), batchOf())).toBeNull();
    expect(ppPaid(viewOf(batchOf()))).toBe(1000);
  });

  it('says when the stake has his own money in it, or part of the payout is kept', () => {
    expect(stakeNote(1000, 'real', 1000, 'real')).toMatchObject({ own: false });
    expect(stakeNote(600, 'real', 1000, 'real')).toMatchObject({ own: false, text: expect.stringMatching(/600,00 rides.*400,00 kept/) });
    expect(stakeNote(1200, 'real', 1000, 'real')).toMatchObject({ own: true, text: expect.stringMatching(/200,00 .*your own money/) });
    expect(stakeNote(1000, 'hypothetical', 1000, 'real')).toMatchObject({ own: true });
    expect(stakeNote(null, 'real', 1000, 'real')).toBeNull();
  });
});

describe('"From the PP"', () => {
  const total = (chain: Bet[], b = batchOf()) => ladderOrigin(chain, [b])!.total;
  it('all of it laddered: open, lost and taken', () => {
    expect(ladderOrigin(open(1000), [batchOf()])).toMatchObject({ name: 'PP 7, Batch 18/12', warning: null, counts: true, total: null, money: 'real' });
    expect(total([rung(1, { stake: 1000, odds: 2, result: 'won' })])).toBeNull(); // a won rung still rides
    expect(total(lost(1000))).toBe(-0.5);
    expect(total(won4(1000))).toBe(3999.5);
  });

  it('part of the payout, and more than it', () => {
    expect(total(lost(600))).toBe(399.5);
    expect(total(lost(1200))).toBe(-200.5);
  });

  it('a bonus PP cost nothing: its profit is its winnings', () => {
    const on8 = (chain: Bet[]) => chain.map((b) => ({ ...b, source: from('t8') }));
    expect(total(on8(lost(999.5)))).toBe(0);
    expect(total(on8(lost(500)))).toBe(499.5);
  });

  it('a hypothetical ladder shown at another unit size: the PP’s side follows it', () => {
    const b = batchOf({ money: 'hypothetical' });
    const chain = lost(1500).map((x) => ({ ...x, money: 'hypothetical' as const, unitSize: 150, source: from('t7', { unit: 100 }) }));
    expect(total(chain, b)).toBe(-0.75);
  });

  it('hidden, with a warning, while the PP is not won or not placed; back once it is', () => {
    expect(ladderOrigin(lost(1000), [batchOf({}, 'pending')])).toMatchObject({ warning: 'PP 7 is back to pending', counts: false, total: null });
    expect(ladderOrigin(lost(1000), [batchOf({}, 'lost')])).toMatchObject({ warning: 'PP 7 is now lost', total: null });
    expect(ladderOrigin(lost(1000).map((x) => ({ ...x, source: from('t9') })), [batchOf()])).toMatchObject({ warning: 'PP 9 is not ticked as placed', total: null });
  });

  it('hidden when the ladder is in other money', () => {
    expect(ladderOrigin(lost(1000).map((x) => ({ ...x, money: 'hypothetical' as const })), [batchOf()])).toMatchObject({ warning: null, counts: false, total: null });
  });

  it('gone with the PP or its batch', () => {
    const b = batchOf();
    expect(ladderOrigin(lost(1000), [])).toBeNull();
    expect(ladderOrigin(lost(1000), [{ ...b, tickets: b.tickets.slice(1) }])).toBeNull();
  });
});

describe('the link', () => {
  it('is read from any rung, so it holds when the first one goes; a rung taken out leaves it', () => {
    const chain = won4(1000);
    expect(ladderSource(chain.slice(1))).toEqual(from());
    expect([...laddersFrom(chain.slice(1), 'b1')]).toEqual([['t7', 'L']]);
    expect(laddersFrom(chain, 'other').size).toBe(0);
    expect(detachPlan(chain, chain[0]!)[0]!.patch).toEqual({ rolloverId: null, banked: false, ladder: null, source: null });
    expect('source' in detachPlan([rung(1, { source: undefined })], rung(1, { source: undefined }))[0]!.patch).toBe(false);
    // a plain bet with the link is no ladder: the PP's button is back
    expect(laddersFrom([{ ...chain[0]!, rolloverId: null, ladder: null }], 'b1').size).toBe(0);
  });

  it('is never taken for a bet logged from legs', () => {
    const b = batchOf();
    expect(ppLegsOf(open(1000)[0]!, b)).toEqual([]);
    expect(openBetsFrom(open(1000), { kind: 'pp-legs', batch: 'b1', count: 1, refs: [{ leg: 'a', at: 0, text: 'Lakers' }] }, [{ game: '', selection: 'Lakers' }])).toEqual([]);
  });

  it('reads back as written, and anything unreadable is none', () => {
    expect(readSource(JSON.stringify(from('t7', { unit: 50 })))).toEqual(from('t7', { unit: 50 }));
    expect(readSource({ ...from(), unit: -1, more: 'x' })).toEqual(from());
    expect(readSource({ kind: 'pp-win', batch: 'b1' })).toBeNull();
    expect(readSource({ kind: 'dutch-win', batch: 'b1', ticket: 't' })).toBeNull();
  });
});

describe('totals', () => {
  it('count the ladder as one made by hand, and the bankroll counts nothing twice', () => {
    const byHand = lost(1000).map((b) => ({ ...b, source: null }));
    expect(summarize(lost(1000))).toEqual(summarize(byHand));
    expect(ladderReport(won4(1000))).toEqual(ladderReport(won4(1000).map((b) => ({ ...b, source: null }))));
    const entry: MoneyEntry = { id: 'e', money: 'real', direction: 'in', amount: 2000, book: 'Bet365', date: '2026-11-01', note: '', expiry: null, createdAt: 'x', updatedAt: 'x' };
    const one = batchOf();
    const pps = ticketMoney([{ ...one, tickets: one.tickets.slice(0, 1) }]);
    expect(bankroll([entry], lost(1000), '2026-12-19', pps).real.total).toBe(1999.5);
    expect(bankroll([entry], open(1000), '2026-12-19', pps).real).toMatchObject({ total: 1999.5, pending: 1000 });
  });
});
