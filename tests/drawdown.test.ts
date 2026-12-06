// BT-72: the worst drop from a peak of the cumulative profit, and how far under the peak it is now.
import { describe, expect, it } from 'vitest';
import { cumulativeProfit, drawdown } from '@/lib/stats';
import { bet } from './helpers';

const curve = (...c: number[]) => c.map((cumulative, i) => ({ date: `2026-11-${String(i + 10).padStart(2, '0')}`, cumulative }));

describe('drawdown', () => {
  it('empty: no drop, nothing under the peak', () => {
    expect(drawdown([])).toEqual({ max: null, current: 0 });
  });

  it('always rising: no drop, at a new high', () => {
    expect(drawdown(curve(10, 20, 35))).toEqual({ max: null, current: 0 });
  });

  it('one dip and back to a new high', () => {
    expect(drawdown(curve(100, 40, 120))).toEqual({ max: { amount: 60, from: '2026-11-10', to: '2026-11-11' }, current: 0 });
  });

  it('two dips: the deeper one', () => {
    expect(drawdown(curve(50, 30, 80, 10, 90, 85)).max).toEqual({ amount: 70, from: '2026-11-12', to: '2026-11-13' });
  });

  it('ends in a dip: how far under the peak now', () => {
    expect(drawdown(curve(100, 70, 60))).toEqual({ max: { amount: 40, from: '2026-11-10', to: '2026-11-12' }, current: 40 });
  });

  it('a first losing day falls from the start (0)', () => {
    expect(drawdown(curve(-30, -10))).toEqual({ max: { amount: 30, from: null, to: '2026-11-10' }, current: 10 });
  });

  it('works on the profit curve of bets', () => {
    const bets = [bet({ gameDate: '2026-11-01', result: 'won', stake: 100, odds: 2 }), bet({ gameDate: '2026-11-02', result: 'lost', stake: 30 })];
    expect(drawdown(cumulativeProfit(bets))).toEqual({ max: { amount: 30, from: '2026-11-01', to: '2026-11-02' }, current: 30 });
  });
});
