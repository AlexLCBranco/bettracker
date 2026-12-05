// 2026-12-05: a new bet's stake starts at 1u when its money type has a unit size.
import { describe, expect, it } from 'vitest';
import { defaultStake, formToBet, newForm, nextForm, withMoney } from '@/lib/form';
import type { UnitSizes } from '@/lib/units';

const D = { book: 'Betano', sport: 'Football', situation: 'pregame', type: 'solo', money: 'hypothetical' } as const;
const TODAY = '2026-12-05';
const SIZES: UnitSizes = { real: null, bonus: null, hypothetical: 100 };

describe('default stake 1u', () => {
  it('1u only for a money type with a unit size', () => {
    expect(defaultStake('hypothetical', SIZES)).toBe('1u');
    expect(defaultStake('real', SIZES)).toBe('');
  });

  it('the 1u default saves as one unit of money', () => {
    const v = formToBet({ ...newForm(D, TODAY), stake: defaultStake('hypothetical', SIZES), odds: '2' }, TODAY, SIZES);
    expect(v.ok && v.value.stake).toBe(100);
  });

  it('a stake still at its default follows the money type; a typed one stays', () => {
    const f = { ...newForm(D, TODAY), stake: '1u' };
    expect(withMoney(f, 'real', SIZES).stake).toBe('');
    expect(withMoney(withMoney(f, 'real', SIZES), 'hypothetical', SIZES).stake).toBe('1u');
    expect(withMoney({ ...f, stake: '2u' }, 'real', SIZES).stake).toBe('2u');
  });

  it('"Save and add another" puts the stake back to 1u', () => {
    expect(nextForm({ ...newForm(D, TODAY), stake: '3u' }, SIZES).stake).toBe('1u');
    expect(nextForm({ ...newForm(D, TODAY), money: 'real', stake: '50' }, SIZES).stake).toBe('');
  });
});
