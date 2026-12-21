// A dutch still playing: what each split winning alone makes, and what they all winning makes.
import { describe, expect, it } from 'vitest';
import { dutchIfs } from '@/lib/dutchIfs';
import { dutchBets } from './helpers';

describe('dutch ifs', () => {
  it('Trae 3.40 and Davis 3.50, 1000 each: one wins, the other wins, both win', () => {
    const [trae, davis] = dutchBets('d', [{ stake: 1000, odds: 3.4 }, { stake: 1000, odds: 3.5 }]);
    expect(dutchIfs([trae!, davis!])).toEqual([
      { wins: [trae!.id], all: false, profit: 1400 },
      { wins: [davis!.id], all: false, profit: 1500 },
      { wins: [trae!.id, davis!.id], all: true, profit: 4900 },
    ]);
  });

  it('a split already settled counts at its result; only the pending ones vary', () => {
    const bets = dutchBets('d', [{ stake: 10, odds: 2, result: 'lost' }, { stake: 10, odds: 3 }, { stake: 10, odds: 4 }]);
    expect(dutchIfs(bets).map((x) => x.profit)).toEqual([0, 10, 40]);
  });

  it('one split pending: only its own case; none pending: nothing', () => {
    const bets = dutchBets('d', [{ stake: 10, odds: 2, result: 'won' }, { stake: 10, odds: 3 }]);
    expect(dutchIfs(bets)).toEqual([{ wins: [bets[1]!.id], all: false, profit: 30 }]);
    expect(dutchIfs(dutchBets('d', [{ result: 'won' }, { result: 'lost' }]))).toEqual([]);
  });

  it('a bonus split pays its winnings only', () => {
    const bets = dutchBets('d', [{ stake: 10, odds: 3, money: 'bonus' }, { stake: 10, odds: 3, money: 'bonus' }]);
    expect(dutchIfs(bets).map((x) => x.profit)).toEqual([20, 20, 40]);
  });
});
