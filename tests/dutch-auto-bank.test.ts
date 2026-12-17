// BT-116: a dutch below solo level (1.80) with "Bank it if only one wins" banks itself when exactly one split wins.
import { describe, expect, it } from 'vitest';
import { autoBankPatch, dutchBankable, dutchBankPlan } from '@/lib/autoBank';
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
  it('nothing on no win, two wins, a void, a cash-out, or a split still pending', () => {
    for (const [a, b] of [['lost', 'lost'], ['won', 'won'], ['won', 'void'], ['won', 'cash-out'], ['won', 'pending']] as const) expect(dutchBankPlan(dutchOf(a, b), none)).toEqual([]);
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
