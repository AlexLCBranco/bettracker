// BT-116: a dutch below solo level (1.80) with "Bank it if only one wins" banks itself when exactly one split wins.
import { describe, expect, it } from 'vitest';
import { autoBankPatch, dutchBankable, dutchBankPlan } from '@/lib/autoBank';
import { bankExtra, dutchWins } from '@/lib/ladderReady';
import { bankedItems } from '@/lib/rollover';
import { validateBet } from '@/lib/validate';
import { draftToBets, editDutchDraft, newDutchDraft } from '@/lib/dutch';
import type { Bet, Result } from '@/lib/types';
import { bet } from './helpers';

// the owner's example: Avdija 30 pts @2.96 + Morant 25 pts @3.30, combined 1.56
const dutchOf = (a: Result, b: Result, over: Partial<Bet> = {}) => [
  bet({ id: 'a', dutchId: 'd1', odds: 2.96, stake: 527, result: a, bankOnWin: true, ...over }),
  bet({ id: 'b', dutchId: 'd1', odds: 3.3, stake: 473, result: b, bankOnWin: true, ...over }),
];
const none = () => 0;

describe('the line', () => {
  it('shows below solo level only (1.80, as BT-112 judges it), never for bonus money or a rollover leg', () => {
    expect(dutchBankable({ combined: 1.56, money: 'hypothetical' })).toBe(true);
    expect(dutchBankable({ combined: 1.79, money: 'real' })).toBe(true);
    expect(dutchBankable({ combined: 1.8, money: 'real' })).toBe(false);
    expect(dutchBankable({ combined: 1.94, money: 'real' })).toBe(false);
    expect(dutchBankable({ combined: 1.56, money: 'bonus' })).toBe(false);
    expect(dutchBankable({ combined: 1.56, money: 'real', rolloverId: 'ro-1' })).toBe(false);
    expect(dutchBankable({ combined: NaN, money: 'real' })).toBe(false);
  });
  it('a dutch at or above the line is never banked, even with the tick', () => {
    const solo = [bet({ id: 'a', dutchId: 'd', odds: 3.6, result: 'won', bankOnWin: true }), bet({ id: 'b', dutchId: 'd', odds: 3.6, result: 'lost', bankOnWin: true })];
    expect(dutchBankPlan(solo, none)).toEqual([]);
  });
});

describe('settling', () => {
  it('exactly one won, the rest lost: the won split is banked, one entry for the dutch', () => {
    const plan = dutchBankPlan(dutchOf('won', 'lost'), none);
    expect(plan).toHaveLength(1);
    expect(plan[0]!.id).toBe('a');
    expect(plan[0]!.patch.banked).toBe(true);
    expect(plan[0]!.patch.rolloverId).toMatch(/^ro-/);
  });
  it('nothing on no win, a void, a cash-out, or a split still pending', () => {
    for (const [a, b] of [['lost', 'lost'], ['won', 'void'], ['won', 'cash-out'], ['won', 'pending']] as const) expect(dutchBankPlan(dutchOf(a, b), none)).toEqual([]);
  });
  it('nothing without the tick, or once a split is already banked', () => {
    expect(dutchBankPlan(dutchOf('won', 'lost', { bankOnWin: false }), none)).toEqual([]);
    const banked = dutchOf('won', 'lost');
    banked[0] = { ...banked[0]!, rolloverId: 'ro-x', banked: true };
    expect(dutchBankPlan(banked, () => 1)).toEqual([]);
  });
  it('a result changed from W to L takes the banked entry away; a next leg already added keeps it', () => {
    const after = dutchOf('lost', 'lost');
    after[0] = { ...after[0]!, rolloverId: 'ro-x', banked: true };
    expect(dutchBankPlan(after, () => 1)).toEqual([{ id: 'a', patch: { rolloverId: null, banked: false } }]);
    expect(dutchBankPlan(after, () => 2)).toEqual([]);
  });
  it('the other split then winning alone banks that one', () => {
    const plan = dutchBankPlan(dutchOf('lost', 'won'), none);
    expect(plan.map((p) => p.id)).toEqual(['b']);
  });
  it('a dutch that is itself a rollover leg is left alone', () => {
    expect(dutchBankPlan(dutchOf('won', 'lost', { rolloverId: 'ro-shot' }), () => 3)).toEqual([]);
  });
  it('a split on its own never banks by BT-87 (its dutch decides)', () => {
    const { id: _i, createdAt: _c, updatedAt: _u, ...input } = dutchOf('won', 'lost')[0]!;
    void [_i, _c, _u];
    expect(autoBankPatch({ result: 'pending' }, input)).toEqual({});
  });
});

describe('both sides won (BT-238)', () => {
  const on = (b: Bet, rolloverId = 'ro-x'): Bet => ({ ...b, rolloverId, banked: true });

  it('the normal win is banked, one entry: the split that paid the least, as when it wins alone', () => {
    // 527 @2.96 pays 1.559,92; 473 @3.30 pays 1.560,90
    const plan = dutchBankPlan(dutchOf('won', 'won'), none);
    expect(plan).toEqual([{ id: 'a', patch: { rolloverId: expect.stringMatching(/^ro-/), banked: true } }]);
    const three = [...dutchOf('won', 'won', { odds: 5 }), bet({ id: 'c', dutchId: 'd1', odds: 5, stake: 100, result: 'won', bankOnWin: true })];
    expect(dutchBankPlan(three, none).map((p) => p.id)).toEqual(['c']);
  });
  it('one side banked first, then the other wins too: still one entry, the normal win', () => {
    const [a, b] = dutchOf('won', 'won');
    expect(dutchBankPlan([on(a!), b!], () => 1)).toEqual([]);
    const moved = dutchBankPlan([a!, on(b!)], () => 1);
    expect(moved.map((p) => [p.id, p.patch.banked])).toEqual([['b', false], ['a', true]]);
    // gone on to a next leg already: that is what this dutch banked
    expect(dutchBankPlan([a!, on(b!)], () => 2)).toEqual([]);
  });
  it('one flipped back to lost gives the one-win plan', () => {
    const [, b] = dutchOf('won', 'won');
    const [la] = dutchOf('lost', 'won');
    const [wa, lb] = dutchOf('won', 'lost');
    expect(dutchBankPlan([on(wa!), lb!], () => 1)).toEqual([]);
    expect(dutchBankPlan([on(la!), b!], () => 1).map((p) => [p.id, p.patch.banked])).toEqual([['a', false], ['b', true]]);
    // the extra banked by his answer goes back when it is no win any more; the normal win stays
    expect(dutchBankPlan([on(wa!), on(lb!, 'ro-y')], () => 1).map((p) => [p.id, p.patch.banked])).toEqual([['b', false]]);
  });
  it('a void, a cash-out or a pending split takes it back', () => {
    for (const r of ['void', 'cash-out', 'pending'] as const) {
      const [a, b] = dutchOf('won', r);
      expect(dutchBankPlan([on(a!), b!], () => 1).map((p) => [p.id, p.patch.banked])).toEqual([['a', false]]);
    }
  });
  it('not for bonus money, a leg of a rollover, a ladder rung, no tick, or at solo level', () => {
    expect(dutchBankPlan(dutchOf('won', 'won', { money: 'bonus' }), none)).toEqual([]);
    expect(dutchBankPlan(dutchOf('won', 'won', { rolloverId: 'ro-shot' }), () => 3)).toEqual([]);
    expect(dutchBankPlan(dutchOf('won', 'won', { ladder: { goalRungs: null, goalAmount: null, taken: false } }), none)).toEqual([]);
    expect(dutchBankPlan(dutchOf('won', 'won', { bankOnWin: false }), none)).toEqual([]);
    expect(dutchBankPlan(dutchOf('won', 'won', { odds: 3.6 }), none)).toEqual([]);
  });
  it('the extra keeps its ladder offer, until it is banked itself', () => {
    const [a, b] = dutchOf('won', 'won');
    const free = [on(a!), b!];
    expect(dutchWins(free).map((w) => [w.key, w.amount])).toEqual([['dutch:d1', 1560.9]]);
    const change = bankExtra(free)!;
    expect(change.map((c) => c.id)).toEqual(['b']);
    const both = [free[0]!, { ...free[1]!, ...change[0]!.patch }];
    expect(dutchWins(both)).toEqual([]);
    expect(bankExtra(both)).toBeNull();
    expect(bankedItems(both).map((x) => x.amount).sort()).toEqual([1559.92, 1560.9]);
  });
});

describe('saving the tick', () => {
  it('a dutch split keeps it through validation; bonus money drops it', () => {
    const ok = validateBet({ ...bet({ dutchId: 'd', odds: 2.96 }), bankOnWin: true });
    expect(ok.ok && ok.value.bankOnWin).toBe(true);
    const bonus = validateBet({ ...bet({ dutchId: 'd', odds: 2.96, money: 'bonus' }), bankOnWin: true });
    expect(bonus.ok && bonus.value.bankOnWin).toBe(false);
  });
  it('Log dutch writes it on every bet; Edit dutch reads it back', () => {
    const d = newDutchDraft(
      [
        { selection: 'Avdija 30 pts', odds: 2.96, stake: 527, legs: [{ selection: 'Avdija 30 pts', odds: 2.96, game: 'g', market: 'm' }] },
        { selection: 'Morant 25 pts', odds: 3.3, stake: 473, legs: [{ selection: 'Morant 25 pts', odds: 3.3, game: 'g', market: 'm' }] },
      ],
      { sport: 'Basketball', situation: 'pregame', money: 'hypothetical' },
    );
    const v = draftToBets({ ...d, bankOnWin: true }, 'Book', 'd1');
    expect(v.ok && v.value.map((b) => b.bankOnWin)).toEqual([true, true]);
    const off = draftToBets(d, 'Book', 'd1');
    expect(off.ok && off.value.map((b) => b.bankOnWin)).toEqual([false, false]);
    expect(editDutchDraft(dutchOf('pending', 'pending')).bankOnWin).toBe(true);
  });
});
