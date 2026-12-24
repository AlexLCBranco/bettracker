// BT-188: a new ladder's goal starts at 20 units of its own money; every goal box takes units or an amount.
import { describe, expect, it } from 'vitest';
import { goalDefault, goalHint, goalStart, readGoal } from '@/lib/ladderGoal';
import type { Money } from '@/lib/types';

const sizes = { real: 50, bonus: 10, hypothetical: 1000 };
const fmt = (n: number, m: Money) => `${{ real: 'R$', bonus: 'B$', hypothetical: 'H$' }[m]} ${n}`;
/** The box: what he typed, else the default for the money picked now. */
const shown = (typed: string | null, money: Money) => readGoal(typed ?? goalStart(20, money, sizes), money, sizes);

describe('a ladder goal', () => {
  it('starts at the default units of the ladder’s own money', () => {
    expect([goalDefault(20, 'real', sizes), goalDefault(20, 'bonus', sizes), goalDefault(20, 'hypothetical', sizes)]).toEqual([1000, 200, 20000]);
    expect(goalStart(20, 'hypothetical', sizes)).toBe('20u');
    expect(goalStart(12.5, 'real', sizes)).toBe('12,5u');
  });
  it('has no default without a unit size, or with the setting at 0', () => {
    expect(goalStart(20, 'real', { ...sizes, real: null })).toBe('');
    expect(goalDefault(20, 'real', { ...sizes, real: null })).toBeNull();
    expect(goalDefault(0, 'real', sizes)).toBeNull();
  });
  it('untouched, it follows a change of money; an amount typed does not', () => {
    expect([shown(null, 'real'), shown(null, 'hypothetical')]).toMatchObject([{ amount: 1000 }, { amount: 20000 }]);
    expect([shown('700', 'real'), shown('700', 'hypothetical')]).toMatchObject([{ amount: 700 }, { amount: 700 }]);
    expect(shown('', 'real')).toEqual({ ok: true, amount: null, units: null });
  });
  it('reads units and amounts, and refuses the rest', () => {
    expect(readGoal('15,5u', 'real', sizes)).toEqual({ ok: true, amount: 775, units: 15.5 });
    expect(readGoal('R$ 1600', 'real', sizes)).toMatchObject({ amount: 1600 });
    // a bonus ladder's goal is won in R$
    expect(readGoal('R$1600', 'bonus', sizes)).toMatchObject({ amount: 1600 });
    expect(readGoal('H$20u', 'hypothetical', sizes)).toMatchObject({ amount: 20000 });
    for (const bad of ['0', '0u', 'abc', '-5', 'H$20u', 'H$500']) expect(readGoal(bad, 'real', sizes).ok, bad).toBe(false);
    expect(readGoal('20u', 'real', { ...sizes, real: null })).toMatchObject({ ok: false, error: expect.stringContaining('No unit size') });
  });
  it('says each as the other', () => {
    expect(goalHint('20u', 'hypothetical', sizes, fmt)).toBe('20u = H$ 20000');
    expect(goalHint('20000', 'hypothetical', sizes, fmt)).toBe('H$ 20000 = 20u');
    expect(goalHint('20u', 'bonus', sizes, fmt)).toBe('20u = R$ 200');
    expect(goalHint('', 'real', sizes, fmt)).toBeNull();
    expect(goalHint('500', 'real', { ...sizes, real: null }, fmt)).toBeNull();
  });
});
