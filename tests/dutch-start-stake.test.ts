// BT-90: the dutch helper started at 1000 (the owner's 1u). BT-115: a new dutch starts at one unit of its money;
// a money with no unit size keeps the old start (the tool: 1000; elsewhere: empty).
import { describe, expect, it } from 'vitest';
import { DUTCH_START_STAKE } from '@/lib/dutching';
import { readStake, startStakeText, type UnitSizes } from '@/lib/units';

const sizes: UnitSizes = { real: 100, bonus: 50, hypothetical: 1000 };

it('the fallback start stays 1000', () => {
  expect(DUTCH_START_STAKE).toBe('1000');
});

describe('BT-115: the starting total stake', () => {
  it('is 1u of each kind of money that has a unit size, read as that money\'s unit', () => {
    for (const m of ['real', 'bonus', 'hypothetical'] as const) {
      expect(startStakeText(m, sizes)).toBe('1u');
      const r = readStake(startStakeText(m, sizes), m, sizes);
      expect(r).toEqual({ ok: true, amount: sizes[m], money: m, units: 1 });
    }
  });
  it('without a unit size: empty, or the fallback given', () => {
    const none: UnitSizes = { real: null, bonus: null, hypothetical: 1000 };
    expect(startStakeText('real', none)).toBe('');
    expect(startStakeText('bonus', none, DUTCH_START_STAKE)).toBe('1000');
    expect(startStakeText('hypothetical', none)).toBe('1u');
  });
});
