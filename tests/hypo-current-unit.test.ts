// 2026-11-28: hypothetical money follows today's 1u (display only); edits typed at today's 1u keep their units.
import { describe, expect, it } from 'vitest';
import { bet } from './helpers';
import { atCurrentUnit, toStoredPatch } from '@/lib/units';

describe('atCurrentUnit', () => {
  it('shows an H$ bet placed at 1u = 1000 at today\'s 1u = 100', () => {
    const b = bet({ money: 'hypothetical', stake: 100, unitSize: 1000, result: 'cash-out', cashout: 150 });
    expect(atCurrentUnit(b, 100)).toMatchObject({ stake: 10, cashout: 15, unitSize: 100 });
    expect(b.stake).toBe(100);
  });
  it('a 1u bet is always one unit size of money', () => {
    expect(atCurrentUnit(bet({ money: 'hypothetical', stake: 100, unitSize: 100 }), 250).stake).toBe(250);
  });
  it('leaves real/bonus bets, H$ bets without a unit size, and no current size alone', () => {
    const r = bet({ money: 'real', stake: 100, unitSize: 1000 });
    expect(atCurrentUnit(r, 100)).toBe(r);
    const n = bet({ money: 'hypothetical', stake: 100, unitSize: null });
    expect(atCurrentUnit(n, 100)).toBe(n);
    const h = bet({ money: 'hypothetical', stake: 100, unitSize: 1000 });
    expect(atCurrentUnit(h, null)).toBe(h);
  });
});

describe('toStoredPatch', () => {
  const stored = { money: 'hypothetical' as const, unitSize: 1000 };
  it('a stake typed at today\'s 1u goes back to the stored scale (same units)', () => {
    expect(toStoredPatch({ stake: 50, cashout: 20 }, stored, 100)).toEqual({ stake: 500, cashout: 200 });
  });
  it('keeps patches that set the unit size or another money type, and non-money patches', () => {
    expect(toStoredPatch({ stake: 50, unitSize: 100 }, stored, 100)).toEqual({ stake: 50, unitSize: 100 });
    expect(toStoredPatch({ stake: 50, money: 'real' as const }, stored, 100)).toEqual({ stake: 50, money: 'real' });
    expect(toStoredPatch({ result: 'won' } as { result: string; stake?: number }, stored, 100)).toEqual({ result: 'won' });
    expect(toStoredPatch({ stake: 50 }, { money: 'real', unitSize: 1000 }, 100)).toEqual({ stake: 50 });
  });
});
