// The no brainer mark goes on each leg; a bet with several legs is one only when every leg is.
import { describe, expect, it } from 'vitest';
import { lastUsed } from '@/lib/autocomplete';
import { rowCard } from '@/lib/cards';
import { formFromBet, formToBet, withLegs, withNoBrainer } from '@/lib/form';
import { joinPlan, withLeg } from '@/lib/ladderLegs';
import { groupNoBrainer, markBet, markLeg, settleMarks } from '@/lib/noBrainer';
import { legsForResult } from '@/lib/settle';
import { buildExport, parseImport } from '@/lib/transfer';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const combo = (...marks: boolean[]) =>
  bet({ type: 'combination', noBrainer: marks.every(Boolean), odds: 4, legs: marks.map((m, i) => leg({ selection: `pick ${i}`, odds: 2, ...(m ? { noBrainer: true } : {}) })) });
const marksOf = (legs: { noBrainer?: boolean }[] | undefined) => legs?.map((l) => !!l.noBrainer);

describe('a bet follows its legs', () => {
  it('all legs: yes; some: no; a bet marked as a whole marks them all', () => {
    expect(settleMarks('combination', false, [{ noBrainer: true }, {}])).toEqual({ noBrainer: false, legs: [{ noBrainer: true }, {}] });
    expect(settleMarks('combination', true, [{ noBrainer: true }, {}]).noBrainer).toBe(false);
    expect(settleMarks('combination', true, [{}, {}])).toEqual({ noBrainer: true, legs: [{ noBrainer: true }, { noBrainer: true }] });
    expect(settleMarks('solo', true, [{}])).toEqual({ noBrainer: true, legs: [{}] });
  });
  it('marking the last leg marks the bet, unmarking one takes it off; the whole bet marks every leg', () => {
    expect(markLeg(combo(true, false), 1, true).noBrainer).toBe(true);
    const off = markLeg(combo(true, true), 0, false);
    expect([off.noBrainer, marksOf(off.legs)]).toEqual([false, [false, true]]);
    expect(marksOf(markBet(combo(false, true), true).legs)).toEqual([true, true]);
    expect(marksOf(markBet(combo(false, true), false).legs)).toEqual([false, false]);
  });
  it('a ladder or rollover is one when all its bets are; a dutch when it was marked', () => {
    const two = [bet({ noBrainer: true }), bet()];
    expect([groupNoBrainer(two, true), groupNoBrainer(two), groupNoBrainer([two[0]!], true)]).toEqual([false, true, true]);
  });
});

describe('the marks are kept', () => {
  it('through saving, the form, settling and export', () => {
    const b = combo(true, false);
    const saved = validateBet(b);
    expect(saved.ok && [saved.value.noBrainer, marksOf(saved.value.legs)]).toEqual([false, [true, false]]);
    const form = formToBet(formFromBet(b));
    expect(form.ok && marksOf(form.value.legs)).toEqual([true, false]);
    expect(marksOf(legsForResult(b, 'won'))).toEqual([true, false]);
    const back = parseImport(JSON.parse(JSON.stringify(buildExport([b], '1.0.0'))));
    expect(back.ok && marksOf(back.bets[0]!.input.legs)).toEqual([true, false]);
  });
  it('in the form the box and the legs agree', () => {
    const f = formFromBet(combo(true, false));
    expect(withLegs(f, f.legs.map((l) => ({ ...l, noBrainer: true })), false).noBrainer).toBe(true);
    const all = withNoBrainer(f, true);
    expect([all.noBrainer, marksOf(all.legs)]).toEqual([true, [true, true]]);
  });
  it('a card says it once on the whole bet, or on the legs that are', () => {
    expect(rowCard({ kind: 'bet', bet: combo(true, true) })).toMatchObject({ noBrainer: true });
    const some = rowCard({ kind: 'bet', bet: combo(true, false) });
    expect([some.noBrainer, marksOf(some.lines)]).toEqual([false, [true, false]]);
  });
});

describe('ladders', () => {
  it('copied picks keep their own marks, and the rung is one only if all are', () => {
    const picks = (second: boolean) => joinPlan([bet({ noBrainer: true, betText: 'a' }), bet({ noBrainer: second, betText: 'b' })].map((b) => ({ kind: 'bet' as const, bet: b })), true);
    const mixed = picks(false);
    expect(mixed.ok && [mixed.patch.noBrainer, marksOf(mixed.patch.legs)]).toEqual([false, [true, false]]);
    const all = picks(true);
    expect(all.ok && all.patch.noBrainer).toBe(true);
  });
  it('a leg added to a no brainer rung decides for the rung', () => {
    expect(withLeg(combo(true, true), { selection: 'c', odds: 2 }).noBrainer).toBe(false);
    expect(withLeg(combo(true, true), { selection: 'c', odds: 2, noBrainer: true }).noBrainer).toBe(true);
  });
});

it("a test bet's book is never the next bet's default", () => {
  const mine = bet({ book: 'Bet365', createdAt: '2026-01-01T00:00:00.000Z' });
  const test = bet({ book: 'E2E Book', createdAt: '2026-01-02T00:00:00.000Z' });
  expect(lastUsed([test, mine]).book).toBe('Bet365');
});
