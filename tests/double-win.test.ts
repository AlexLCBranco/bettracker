// BT-367: a dutch whose sides all won says so on its card and is counted, whatever the money of a side did next.
import { describe, expect, it } from 'vitest';
import { rowCard } from '@/lib/cards';
import { groupRows } from '@/lib/dutch';
import { dutchStats } from '@/lib/dutchStats';
import type { Bet } from '@/lib/types';
import { bet, dutchBets } from './helpers';

const won = { result: 'won', odds: 3 } as const;
const lost = { result: 'lost', odds: 3 } as const;
/** What the dutch's card says, among all these bets. */
const says = (bets: Bet[]) => rowCard(groupRows(bets).find((r) => r.kind === 'dutch')!, { all: bets }).win;
const closer = (over: Partial<Bet>) => bet({ rolloverId: 'r', stake: 300, createdAt: '2026-11-21T12:00:00.000Z', ...over });
const carried = (then: Partial<Bet>) => [...dutchBets('d', [won, { ...won, rolloverId: 'r', banked: true }]), closer(then)];

describe('double win', () => {
  it('both sides won, one of them carried on: a double win, whatever the later bet did', () => {
    for (const result of ['won', 'lost', 'pending'] as const) {
      expect(says(carried({ result }))).toBe('Double win');
      expect(dutchStats(carried({ result })).everySide).toEqual({ won: 1, of: 1 });
    }
    const toLadder = dutchBets('d', [won, { ...won, toLadder: { amount: 200, ladder: 'l' } }]);
    expect(says(toLadder)).toBe('Double win');
  });
  it('three sides are a triple win; one side is not one, nor is a bet or a side still open', () => {
    expect(says(dutchBets('d', [won, won, won]))).toBe('Triple win');
    expect(says(dutchBets('d', [won, lost]))).toBeUndefined();
    expect(says(dutchBets('d', [won, { ...won, result: 'pending' }]))).toBeUndefined();
    expect(rowCard({ kind: 'bet', bet: bet(won) }).win).toBeUndefined();
  });
  it('the count is of dutches with every side in; two of three, or one and a void, is not every side', () => {
    const all = [...dutchBets('a', [won, won]), ...dutchBets('b', [won, lost]), ...dutchBets('c', [won, won, lost]), ...dutchBets('e', [won, { ...won, result: 'void' }]), ...dutchBets('f', [won, { ...won, result: 'pending' }])];
    expect(dutchStats(all).everySide).toEqual({ won: 1, of: 4 });
  });
});
