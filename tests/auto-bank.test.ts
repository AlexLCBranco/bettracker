// BT-87: "Bank it if it wins", set when the bet is made.
import { describe, expect, it } from 'vitest';
import { autoBankable, autoBankPatch } from '@/lib/autoBank';
import { canBank } from '@/lib/rollover';
import { validateBet } from '@/lib/validate';
import { parseQuickAdd } from '@/lib/quickadd';
import { editPatch } from '@/lib/form';
import { bet } from './helpers';
import type { Bet, BetInput } from '@/lib/types';

const input = (over: Partial<Bet> = {}): BetInput => {
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = bet({ odds: 1.5, bankOnWin: true, ...over });
  void [_i, _c, _u];
  return rest as BetInput;
};

describe('which bets can carry the tick', () => {
  it('under shot odds (1.80), not bonus, not a ladder rung, not a dutch split', () => {
    expect(autoBankable({ odds: 1.79, money: 'real', ladder: null, dutchId: null })).toBe(true);
    expect(autoBankable({ odds: 1.8, money: 'real', ladder: null, dutchId: null })).toBe(false);
    expect(autoBankable({ odds: 1.5, money: 'bonus', ladder: null, dutchId: null })).toBe(false);
    expect(autoBankable({ odds: 1.5, money: 'real', ladder: { goalRungs: null, goalAmount: null, taken: false }, dutchId: null })).toBe(false);
    expect(autoBankable({ odds: 1.5, money: 'real', ladder: null, dutchId: 'd' })).toBe(false);
  });
  it('validation keeps the tick only where it applies', () => {
    const ok = validateBet({ ...bet({ odds: 1.5 }), bankOnWin: true });
    expect(ok.ok && ok.value.bankOnWin).toBe(true);
    const high = validateBet({ ...bet({ odds: 2 }), bankOnWin: true });
    expect(high.ok && high.value.bankOnWin).toBe(false);
    const missing = validateBet(bet({ odds: 1.5 }));
    expect(missing.ok && missing.value.bankOnWin).toBe(false);
  });
});

describe('settling', () => {
  it('won: banked under a new rollover id, exactly as the hand step (it can then take a next leg)', () => {
    const p = autoBankPatch({ result: 'pending' }, input({ result: 'won' }));
    expect(p.banked).toBe(true);
    expect(p.rolloverId).toMatch(/^ro-/);
    const after = { ...bet({ odds: 1.5, result: 'won' }), ...p } as Bet;
    expect(canBank(after, [after])).toBe(false); // already banked
  });
  it('BT-344: cashed out for more than the stake: banked like a win; edited down to the stake or less: plain again', () => {
    const over = input({ stake: 100, result: 'cash-out', cashout: 115 });
    expect(autoBankPatch({ result: 'pending' }, over)).toMatchObject({ banked: true, rolloverId: expect.stringMatching(/^ro-/) });
    expect(autoBankPatch({ result: 'pending' }, { ...over, bankOnWin: false })).toEqual({});
    // already banked, or closed by hand since: another field edited changes nothing
    expect(autoBankPatch({ result: 'cash-out', stake: 100, cashout: 115 }, { ...over, cashout: 120 })).toEqual({});
    const banked = { ...over, rolloverId: 'ro-1', banked: true };
    expect(autoBankPatch({ result: 'cash-out', stake: 100, cashout: 115 }, { ...banked, cashout: 100 }, 1)).toEqual({ rolloverId: null, banked: false });
  });
  it('lost, void or cashed out for less: nothing is banked', () => {
    for (const result of ['lost', 'void', 'cash-out', 'half-won'] as const) expect(autoBankPatch({ result: 'pending' }, input({ result, cashout: result === 'cash-out' ? 1 : null }))).toEqual({});
  });
  it('no tick: nothing; already won (another field edited): nothing', () => {
    expect(autoBankPatch({ result: 'pending' }, input({ result: 'won', bankOnWin: false }))).toEqual({});
    expect(autoBankPatch({ result: 'won' }, input({ result: 'won', rolloverId: 'ro-1', banked: true }), 1)).toEqual({});
  });
  it('a bet already in a rollover is not banked again', () => {
    expect(autoBankPatch({ result: 'pending' }, input({ result: 'won', rolloverId: 'ro-1' }))).toEqual({});
  });
  it('undo of the win: back to a plain pending bet, still ticked; not once a next leg was added', () => {
    expect(autoBankPatch({ result: 'won' }, input({ result: 'pending', rolloverId: 'ro-1', banked: true }), 1)).toEqual({ rolloverId: null, banked: false });
    expect(autoBankPatch({ result: 'won' }, input({ result: 'pending', rolloverId: 'ro-1', banked: true }), 2)).toEqual({});
  });
  it('logged already won with the tick: banked at once', () => {
    expect(autoBankPatch(null, input({ result: 'won' })).banked).toBe(true);
  });
});

describe('quick add and the edit form', () => {
  it('"#bank" sets the tick', () => {
    const p = parseQuickAdd('100 @1.4 lakers ml #bank');
    expect(p).toMatchObject({ ok: true, betText: 'lakers ml', bankOnWin: true });
    expect(parseQuickAdd('100 @1.4 lakers ml').ok && 'bankOnWin' in parseQuickAdd('100 @1.4 lakers ml')).toBe(false);
  });
  it('an edit keeps the tick', () => {
    const b = bet({ odds: 1.5, bankOnWin: true });
    expect(editPatch(b, input({ bankOnWin: false })).bankOnWin).toBe(true);
  });
  it('BT-101: the Edit bet tick sets it, only where it can apply', () => {
    expect(editPatch(bet({ odds: 1.5 }), input({ odds: 1.5 }), undefined, true).bankOnWin).toBe(true);
    expect(editPatch(bet({ odds: 1.5, bankOnWin: true }), input({ odds: 1.5 }), undefined, false).bankOnWin).toBe(false);
    expect(editPatch(bet({ odds: 1.5 }), input({ odds: 1.9 }), undefined, true).bankOnWin).toBe(false);
    expect(editPatch(bet({ odds: 1.5, dutchId: 'd' }), input({ odds: 1.5 }), undefined, true).bankOnWin).toBe(false);
  });
});
