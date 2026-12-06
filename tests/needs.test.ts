// BT-71: the "Needs" column: the win rate a breakdown row needs to break even.
import { describe, expect, it } from 'vitest';
import { breakdown, sortRows, vsNeeds } from '@/lib/analytics';
import { dutchStats } from '@/lib/dutchStats';
import { bet, dutchBets } from './helpers';

const row = (bets: Parameters<typeof breakdown>[0]) => breakdown(bets, 'situation')[0]!;

describe('needs', () => {
  it('a single bet at 1.90 needs 52.6%', () => {
    expect(row([bet({ odds: 1.9, result: 'won' })]).needs).toBeCloseTo(1 / 1.9, 10);
  });

  it('averages 1 / odds over won and lost bets, leaving voids, cash-outs and pending out', () => {
    const r = row([
      bet({ odds: 2, result: 'won' }),
      bet({ odds: 4, result: 'lost' }),
      bet({ odds: 1.1, result: 'void' }),
      bet({ odds: 1.1, result: 'cash-out', cashout: 50 }),
      bet({ odds: 1.1 }),
    ]);
    expect(r.needs).toBeCloseTo((0.5 + 0.25) / 2, 10);
  });

  it('a dutch counts once, at its combined odds', () => {
    // two splits at 3.0: combined odds 1.5, needs 66.7%
    const r = row(dutchBets('d', [{ odds: 3, result: 'won', stake: 50 }, { odds: 3, result: 'lost', stake: 50 }]));
    expect(r.wins + r.losses).toBe(1);
    expect(r.needs).toBeCloseTo(2 / 3, 10);
    expect(dutchStats(dutchBets('d2', [{ odds: 3, result: 'won', stake: 50 }, { odds: 3, result: 'lost', stake: 50 }])).bySplits[0]!.needs).toBeCloseTo(2 / 3, 10);
  });

  it('no settled bets → null, shown as "-"', () => {
    expect(row([bet()]).needs).toBeNull();
    expect(vsNeeds(row([bet()]))).toBeNull();
  });

  it('says how far the win rate is over or under', () => {
    expect(vsNeeds({ winRate: 0.49, needs: 0.524 })).toEqual({ tone: 'below', text: '3.4 points under' });
    expect(vsNeeds({ winRate: 0.6, needs: 0.5 })).toEqual({ tone: 'above', text: '10.0 points over' });
    expect(vsNeeds({ winRate: 0.5, needs: 0.5 })?.tone).toBe('level');
  });

  it('sorts like the other columns, missing last', () => {
    const rows = [
      { ...row([bet({ odds: 2, result: 'won' })]), key: 'a' },
      { ...row([bet()]), key: 'b' },
      { ...row([bet({ odds: 1.25, result: 'won' })]), key: 'c' },
    ];
    expect(sortRows(rows, 'needs').map((r) => r.key)).toEqual(['c', 'a', 'b']);
  });
});
