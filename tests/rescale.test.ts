// Rescale (2026-11-28): hypothetical bets follow a new unit size, each keeping its units.
import { describe, expect, it } from 'vitest';
import { bet } from './helpers';
import { RESCALABLE, rescaledAmount, rescaleTargets, toUnits } from '@/lib/units';

describe('rescale', () => {
  it('keeps the units: 1u at 100 becomes 1u at 50, 1,5u at 100 becomes 75', () => {
    expect(rescaledAmount(100, 100, 100, 50)).toBe(50);
    expect(rescaledAmount(150, 100, 100, 50)).toBe(75);
    expect(toUnits(rescaledAmount(150, 100, 100, 50), 50)).toBe(1.5);
  });
  it('uses the bet’s own unit size over `from`, and `from` when it has none', () => {
    expect(rescaledAmount(200, 200, 100, 50)).toBe(50);
    expect(rescaledAmount(100, null, 100, 20)).toBe(20);
    expect(rescaledAmount(100, null, 50, 20)).toBe(40);
  });
  it('rounds to cents', () => {
    expect(rescaledAmount(100, 100, 100, 33.333)).toBe(33.33);
  });
  it('targets only that money type’s bets not already at the new size; only hypothetical rescales', () => {
    const bets = [bet({ money: 'hypothetical', unitSize: 100 }), bet({ money: 'hypothetical', unitSize: null }), bet({ money: 'hypothetical', unitSize: 50 }), bet({ money: 'real', unitSize: 100 })];
    expect(rescaleTargets(bets, 'hypothetical', 50)).toEqual([bets[0], bets[1]]);
    expect(RESCALABLE).toEqual(['hypothetical']);
  });
});
