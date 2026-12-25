// BT-224: a final number typed once is on every bet on the same thing.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { actualFills, otherActuals } from '@/lib/sameActual';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const teams = teamIndex();
const on = { sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points' };
const one = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ betText: '', gameDate: '2026-12-25', ...over, legs: [leg({ ...on, selection, ...l })] });
/** `bets` with this number typed on the first one's leg. */
const typed = (bets: Bet[], actual: string) => bets.map((b, i) => (i ? b : { ...b, legs: b.legs.map((l, j) => (j ? l : { ...l, actual })) }));
const fills = (bets: Bet[], actual: string, same = {}) => actualFills(bets, typed(bets, actual), teams, same).map((f) => [bets.findIndex((b) => b.id === f.bet), f.index, f.actual]);

describe('the number goes to', () => {
  it('the same pick on every other bet: a rung, a single, a leg of a combination', () => {
    const combo = bet({ betText: '', gameDate: '2026-12-25', type: 'combination', legs: [leg({ ...on, selection: 'Brunson 25 pts' }), leg({ ...on, selection: 'Wemby 30 pts' })] });
    expect(fills([one('Wemby 30 pts', { rolloverId: 'lad' }), one('Wemby 30 pts'), one('Wemby 30+ points'), combo], '34')).toEqual([[1, 0, '34'], [2, 0, '34'], [3, 1, '34']]);
  });
  it('another line, joined names, and a bet that names no game', () => {
    expect(fills([one('Wemby 30 pts'), one('Wemby 28 pts'), one('Wemby over 32.5 pts'), one('Wembanyama 30 pts'), one('Wemby 30 pts', {}, { game: '' })], '34', { 'nba|wembanyama': 'nba|wemby' }).map((f) => f[0])).toEqual([1, 2, 3, 4]);
  });
  it('not another stat, player, day or game', () => {
    expect(fills([one('Wemby 30 pts'), one('Wemby 10 reb', {}, { market: 'Rebounds' }), one('Brunson 30 pts'), one('Wemby 30 pts', { gameDate: '2026-12-27' }), one('Wemby 30 pts', {}, { game: 'Suns @ Heat' })], '34')).toEqual([]);
  });
  it('only picks on the same part of the game', () => {
    const [full, half, half2, q4] = [one('Wemby 30 pts'), one('Wemby 12 pts', { part: '2h' }), one('Wemby 14 pts', { part: '2h' }), one('Wemby 8 pts', { part: '4q' })];
    expect(fills([full, half, q4], '34')).toEqual([]);
    expect(fills([half, half2, full, q4], '15')).toEqual([[1, 0, '15']]);
  });
  it('the part\'s own number travels when the whole game\'s was typed', () => {
    const half = (over: Partial<Bet>) => one('Wemby 12 pts', { part: '2h', ...over });
    expect(fills([half({ had: 20 }), half({})], '34 total')).toEqual([[1, 0, '14']]);
    expect(fills([half({}), half({})], '34 total')).toEqual([]);
  });
  it('"More" only from the same moment', () => {
    const more = (timeLeft: string) => one('Wemby 6 pts', { part: 'more', timeLeft });
    expect(fills([more('5 min left in 3Q'), more('5 min left in 3q'), more('2 min left in 4Q'), more('')], '7').map((f) => f[0])).toEqual([1]);
  });
  it('a team\'s score to its other bets', () => {
    expect(fills([one('Spurs ML', {}, { market: 'ML' }), one('Spurs -3.5', {}, { market: 'Spread' }), one('Knicks ML', {}, { market: 'ML' })], '111-105')).toEqual([[1, 0, '111-105']]);
  });
});

it('another number stays, and both say so; the same one typed another way is no difference', () => {
  const bets = [one('Wemby 30 pts'), one('Wemby 30 pts', {}, { actual: '33' }), one('Wemby 28 pts')];
  expect(fills(bets, '34')).toEqual([[2, 0, '34']]);
  const now = typed(bets, '34');
  expect([...otherActuals(now, teams)]).toEqual([[now[0]!.legs[0]!.id, '33'], [now[1]!.legs[0]!.id, '34']]);
  expect(otherActuals([one('Wemby 30 pts', {}, { actual: '34' }), one('Wemby 30 pts', {}, { actual: '34 pts' })], teams).size).toBe(0);
});

it('a number cleared, or one that was there already, moves nothing', () => {
  const had = [one('Wemby 30 pts', {}, { actual: '34' }), one('Wemby 30 pts', {}, { actual: '34' }), one('Wemby 30 pts')];
  expect(fills(had, '')).toEqual([]);
  expect(fills(had, '34')).toEqual([]);
});

it('a bet just made with its number gives it too', () => {
  const [old, made] = [one('Wemby 30 pts'), one('Wemby 28 pts', {}, { actual: '34' })];
  expect(actualFills([old], [made, old], teams)).toEqual([{ bet: old.id, index: 0, actual: '34' }]);
});
