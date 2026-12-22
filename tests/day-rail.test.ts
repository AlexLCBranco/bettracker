// BT-169: the day rail's figures: a day's money per kind, the bets on each game, and the row a click opens.
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betGames, betsOfDay, chainIfWon, dayMoney, railGames, rowOfKey, toWin } from '@/lib/dayRail';
import type { Bet } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-14';
const on = (over: Partial<Bet> = {}) => bet({ gameDate: DAY, placedDate: DAY, ...over });
const later = { createdAt: '2026-11-21T12:00:00.000Z' };

describe('BT-169: the day in money', () => {
  it('one entry per kind of money, pending and settled apart', () => {
    const day = dayMoney([
      on({ stake: 100, odds: 2.5 }),
      on({ stake: 50, odds: 2, result: 'won' }),
      on({ stake: 30, odds: 2, result: 'lost' }),
      on({ stake: 10, odds: 20, money: 'bonus' }),
      on({ stake: 200, odds: 1.5, money: 'hypothetical', unitSize: 100 }),
    ]);
    expect(day.map((m) => m.money)).toEqual(['real', 'bonus', 'hypothetical']);
    expect(day[0]).toMatchObject({ stake: 100, ifAllWin: 150, soFar: 20, pending: true, settled: true, units: null });
    // a bonus bet pays its winnings only
    expect(day[1]).toMatchObject({ stake: 10, ifAllWin: 190, settled: false });
    expect(day[2]).toMatchObject({ stake: 200, ifAllWin: 100, units: { stake: 2, ifAllWin: 1 } });
  });

  it('a lost bonus bet costs nothing; a day with no bets says nothing', () => {
    expect(dayMoney([on({ stake: 10, money: 'bonus', result: 'lost' })])).toMatchObject([{ money: 'bonus', soFar: 0, pending: false }]);
    expect(dayMoney([])).toEqual([]);
  });

  it('a rollover counts its first stake and its whole payout; one waiting for its next bet is not in play', () => {
    const first = on({ stake: 100, odds: 1.5, result: 'won', banked: true, rolloverId: 'r' });
    const second = on({ stake: 150, odds: 2, rolloverId: 'r', ...later });
    expect(chainIfWon([first, second])).toBe(200);
    expect(dayMoney([first, second])).toMatchObject([{ stake: 100, ifAllWin: 200, settled: false }]);
    expect(dayMoney([first])).toEqual([]);
  });

  it('a ladder still playing pays as if its money were taken after this rung', () => {
    const ladder = { goalRungs: null, goalAmount: null, taken: false };
    const one = on({ stake: 20, odds: 2, result: 'won', rolloverId: 'l', ladder });
    const two = on({ stake: 40, odds: 3, rolloverId: 'l', ladder, ...later });
    expect(chainIfWon([one, two])).toBe(100);
  });

  it('only the day’s own bets', () => {
    const today = on();
    const other = on({ gameDate: '2026-12-15' });
    expect(betsOfDay([today, other], DAY).map((b) => b.id)).toEqual([today.id]);
  });
});

const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'PHI', 'ORL', `${DAY}T23:30:00Z`],
    ['2', DAY, 'TOR', 'CHA', `${DAY}T23:00:00Z`],
    ['3', DAY, 'NOP', 'LAL', '2026-12-15T03:00:00Z'],
  ],
};
const index = teamIndex();

describe('BT-169: the games', () => {
  it('every game in start order with the bets on it, a dutch once', () => {
    const magic = { legs: [leg({ game: '76ers @ Magic' })] };
    const bets = [on({ ...magic, dutchId: 'd' }), on({ ...magic, dutchId: 'd' }), on(magic), on({ legs: [leg({ game: 'Flamengo vs Palmeiras', sport: 'Football' })] }), on({ ...magic, gameDate: '2026-12-20' })];
    expect(railGames(DAY, bets, schedule, index).map((g) => [g.name, g.bets, g.start.slice(11, 16)])).toEqual([
      ['Raptors @ Hornets', 0, '23:00'],
      ['76ers @ Magic', 2, '23:30'],
      ['Pelicans @ Lakers', 0, '03:00'],
      ['Flamengo x Palmeiras', 1, ''],
    ]);
  });

  it('a combination lists each of its games once, with the NBA’s id where there is one', () => {
    const b = on({ type: 'combination', legs: [leg({ game: '76ers @ Magic' }), leg({ game: '76ers @ Magic' }), leg({ game: 'Santos vs Bahia', sport: 'Football' })] });
    expect(betGames([b], schedule, index).map((g) => [g.name, g.id])).toEqual([['76ers @ Magic', '1'], ['Santos x Bahia', null]]);
  });
});

describe('BT-169: the row a click opens', () => {
  it('a bet, a split, a dutch, a rollover; a rollover with one bet is that bet; a deleted one is none', () => {
    const [a, b] = [on({ dutchId: 'd' }), on({ dutchId: 'd' })];
    const lone = on({ rolloverId: 'one', banked: true, result: 'won' });
    const chain = [on({ rolloverId: 'two', banked: true, result: 'won' }), on({ rolloverId: 'two', ...later })];
    const all = [a, b, lone, ...chain];
    expect(rowOfKey(`bet:${b.id}`, all)).toMatchObject({ kind: 'bet', bet: { id: b.id } });
    expect(rowOfKey('dutch:d', all)).toMatchObject({ kind: 'dutch', bets: [{ id: a.id }, { id: b.id }] });
    expect(rowOfKey('rollover:one', all)).toMatchObject({ kind: 'bet', bet: { id: lone.id } });
    expect(rowOfKey('rollover:two', all)).toMatchObject({ kind: 'rollover' });
    for (const gone of [null, 'bet:x', 'dutch:x', 'rollover:x']) expect(rowOfKey(gone, all)).toBeNull();
  });

  it('to win: the profit while pending, nothing once settled', () => {
    expect(toWin({ kind: 'bet', bet: on({ stake: 100, odds: 1.9 }) }, [])).toBe(90);
    expect(toWin({ kind: 'bet', bet: on({ result: 'won' }) }, [])).toBeNull();
  });
});
