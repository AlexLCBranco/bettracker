// BT-112: a dutch's level from its combined odds, and the Dutches block's "By level" breakdown.
import { describe, expect, it } from 'vitest';
import { DUTCH_LEVEL_LABEL, dutchLevel } from '@/lib/dutchLevel';
import { dutchCombinedOdds, dutchGroupKeys, dutchStats } from '@/lib/dutchStats';
import { applyGroups } from '@/lib/groupFilter';
import { countBets } from '@/lib/dutch';
import { dutchBets } from './helpers';

describe('the level of a dutch', () => {
  it('follows the shot bands at their edges', () => {
    const at = (o: number) => DUTCH_LEVEL_LABEL[dutchLevel(o)];
    expect(at(1.09)).toBe('Under mini');
    expect(at(1.1)).toBe('Mini level');
    expect(at(1.32)).toBe('Mini level');
    expect(at(1.33)).toBe('Semi level');
    expect(at(1.5)).toBe('Semi level');
    expect(at(1.51)).toBe('Pepsi level');
    expect(at(1.79)).toBe('Pepsi level');
    expect(at(1.8)).toBe('Solo level');
    expect(at(6)).toBe('Solo level');
  });
  it('is judged at 2 decimals, as the combined odds are shown', () => {
    // 2 and 4: 1.3333 → 1.33, Semi; 1.795 → 1.80 shown, Solo
    expect(dutchLevel(dutchCombinedOdds([{ odds: 2 }, { odds: 4 }]))).toBe('semi');
    expect(dutchLevel(1.796)).toBe('solo');
  });
});

describe('By level', () => {
  // combined odds: 1.20 (mini), 1.50 (semi), 1.60 (pepsi), 2.00 (solo), 1.05 (under)
  const bets = [
    ...dutchBets('mini', [{ odds: 2.4, stake: 50, result: 'won' }, { odds: 2.4, stake: 50, result: 'lost' }]),
    ...dutchBets('semi', [{ odds: 3, stake: 50, result: 'lost' }, { odds: 3, stake: 50, result: 'lost' }]),
    ...dutchBets('pepsi', [{ odds: 3.2, stake: 50, result: 'won' }, { odds: 3.2, stake: 50, result: 'lost' }]),
    ...dutchBets('solo', [{ odds: 4, stake: 50, result: 'pending' }, { odds: 4, stake: 50, result: 'pending' }]),
    ...dutchBets('under', [{ odds: 2.1, stake: 50, result: 'won' }, { odds: 2.1, stake: 50, result: 'lost' }]),
  ];
  const s = dutchStats(bets);

  it('one row per level, lowest first', () => {
    expect(s.byLevel.map((r) => [r.label, r.bets, r.pending, r.wins, r.losses])).toEqual([
      ['Under mini', 1, 0, 1, 0],
      ['Mini level', 1, 0, 1, 0],
      ['Semi level', 1, 0, 0, 1],
      ['Pepsi level', 1, 0, 1, 0],
      ['Solo level', 1, 1, 0, 0],
    ]);
    expect(s.byLevel.find((r) => r.key === 'pepsi')).toMatchObject({ profit: 60, roi: 0.6, winRate: 1, needs: 1 / 1.6 });
  });

  it('the rows add up to the dutch totals already shown', () => {
    const sum = (k: 'wins' | 'losses' | 'profit' | 'settledStake') => s.byLevel.reduce((t, r) => t + r[k], 0);
    expect(sum('wins')).toBe(s.wins);
    expect(sum('losses')).toBe(s.losses);
    expect(sum('profit')).toBeCloseTo(s.profit, 10);
    expect(sum('settledStake')).toBeCloseTo(s.wagered, 10);
    expect(s.byLevel.reduce((t, r) => t + r.bets - r.pending, 0)).toBe(s.settled);
    expect(s.byLevel.reduce((t, r) => t + r.bets, 0)).toBe(s.bySplits.reduce((t, r) => t + r.bets, 0));
  });

  it('a row opens exactly its dutches on the Bets page', () => {
    expect(dutchGroupKeys(bets).get('pepsi')!.level).toEqual({ key: 'pepsi', label: 'Pepsi level' });
    for (const r of s.byLevel) expect(countBets(applyGroups(bets, [{ kind: 'dutchLevel', key: r.key }])).count).toBe(r.bets);
    expect(applyGroups(bets, [{ kind: 'dutchLevel', key: 'semi' }]).every((b) => b.dutchId === 'semi')).toBe(true);
  });

  it('no dutches, no rows', () => {
    expect(dutchStats([]).byLevel).toEqual([]);
  });
});
