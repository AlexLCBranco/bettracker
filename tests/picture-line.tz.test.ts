// BT-381: the line under a copied picture's title says which bets its numbers are of.
import { expect, it } from 'vitest';
import { periodWords, pictureLine } from '@/lib/pictureLine';

const today = '2027-01-02';
it('the period with its dates, so it still says something on another day', () => {
  expect(periodWords('all', today)).toBe('All time');
  expect(periodWords('today', today)).toBe('Today (02/01/2027)');
  expect(periodWords('7d', today)).toBe('Last 7 days (27/12/2026 – 02/01/2027)');
  expect(periodWords('month', today)).toBe('This month (01/01/2027 – 31/01/2027)');
});
it('money, period, pregame or live, and the section’s own switches that are on', () => {
  expect(pictureLine({ money: 'real', period: 'all', situation: 'all', today })).toBe('Real R$ · All time');
  expect(pictureLine({ money: 'both', period: 'all', situation: 'live', today }, [null, '3 splits', false, ''])).toBe('All money · All time · Live bets only · 3 splits');
});
