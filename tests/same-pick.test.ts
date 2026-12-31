// BT-336: a result set on a pick is set on every other open bet and leg on it.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { alsoText, fillChanges, resultFills } from '@/lib/samePick';
import { applyChange } from '@/lib/settle';
import { goalsPick } from '@/lib/teamGoals';
import type { Bet, Leg, Result } from '@/lib/types';
import { bet, leg } from './helpers';

const teams = teamIndex();
const nba = { sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points' };
const foot = { sport: 'Soccer', game: 'Chelsea vs Brighton', market: 'G' };
const day = { gameDate: '2026-12-30' };
const one = (l: Partial<Leg>, over: Partial<Bet> = {}) => bet({ betText: '', ...day, ...over, legs: [leg({ ...nba, ...l })] });
const two = (a: Partial<Leg>, b: Partial<Leg>, over: Partial<Bet> = {}) => bet({ betText: '', ...day, type: 'combination', ...over, legs: [leg({ ...nba, ...a }), leg({ ...nba, ...b })] });
/** `bets` with this result set on the first one (its leg, on a combination). */
const set = (bets: Bet[], result: Result, index = 0) => bets.map((b, i) => (i ? b : b.type === 'solo' ? { ...b, result } : { ...b, legs: b.legs.map((l, j) => (j === index ? { ...l, result } : l)) }));
const fills = (bets: Bet[], result: Result, index = 0, same = {}) => resultFills(bets, set(bets, result, index), teams, same).map((f) => [bets.findIndex((b) => b.id === f.bet), f.index, f.result]);

const brighton = { ...foot, selection: 'Brighton G' };
const wemby = { selection: 'Wemby 30 pts' };

describe('the result goes to', () => {
  it('the owner\'s case: the same leg of two rollovers\' bets', () => {
    expect(fills([two({ selection: 'Brunson 6 4q pts' }, brighton), two({ selection: 'Morant 10 2h pts' }, brighton)], 'won', 1)).toEqual([[1, 1, 'won']]);
  });
  it('the same pick however it is written: solo, leg, joined names, no game named', () => {
    const bets = [one(wemby), one({ selection: 'Wemby 30+ points' }), one({ selection: 'Wemby over 29.5' }), two({ selection: 'Brunson 25 pts' }, wemby), one({ selection: 'Wembanyama 30 pts' }), one({ ...wemby, game: '' })];
    expect(fills(bets, 'lost', 0, { 'nba|wembanyama': 'nba|wemby' })).toEqual([[1, 0, 'lost'], [2, 0, 'lost'], [3, 1, 'lost'], [4, 0, 'lost'], [5, 0, 'lost']]);
  });
  it('a football half typed in the text or picked in the chips', () => {
    expect(fills([one({ ...brighton, selection: 'Brighton 2h G', market: '2h G' }), one(brighton, { part: '2h' }), one(brighton)], 'void')).toEqual([[1, 0, 'void']]);
  });
  it('a team to win, and a pick only its words say', () => {
    expect(fills([one({ selection: 'Spurs ML', market: 'ML' }), one({ selection: 'Spurs', market: 'Moneyline' }), one({ selection: 'Knicks ML', market: 'ML' }), one({ selection: 'Spurs -3.5', market: 'Spread' })], 'won')).toEqual([[1, 0, 'won']]);
    const btts = { ...foot, market: 'BTTS', selection: 'Yes' };
    expect(fills([one(btts), one(btts), one({ ...btts, game: '' }), one({ ...btts, game: 'Leeds vs Everton' })], 'won')).toEqual([[1, 0, 'won']]);
  });
});

describe('never to', () => {
  it('another line, side, stat, part, day, game or player', () => {
    const bets = [one(wemby), one({ selection: 'Wemby 28 pts' }), one({ selection: 'Wemby under 30.5' }), one({ selection: 'Wemby 30 reb' }), one(wemby, { part: '2h' }), one({ selection: 'Wemby 30 2h pts' }), one(wemby, { gameDate: '2026-12-31' }), one({ ...wemby, game: 'Suns @ Heat' }), one({ selection: 'Brunson 30 pts' }), one({ selection: 'Wemby over 30' }), one({ selection: 'Wemby 30 pts and Spurs win' }), one({ selection: 'Wemby 30 pts + 10 reb' })];
    expect(fills(bets, 'won')).toEqual([]);
    expect(fills([one({ selection: 'Wemby over 24', market: 'Points' }), one({ selection: 'Wemby over 24.5' })], 'lost')).toEqual([]);
    expect(fills([one(brighton), one({ ...foot, selection: 'Brighton 2G' }), one({ ...foot, selection: 'Chelsea G' })], 'won')).toEqual([]);
  });
  it('one that has its result', () => {
    expect(fills([one(wemby), one(wemby, { result: 'lost' }), two({ ...wemby, result: 'void' }, brighton)], 'won')).toEqual([]);
  });
  it('from a cash-out, a half, a result taken back, a win by an early lead or a bet just made', () => {
    for (const r of ['cash-out', 'half-won', 'pending'] as const) expect(fills([one(wemby, { result: 'won' }), one(wemby)], r)).toEqual([]);
    const ml = { selection: 'Spurs ML', market: 'ML' };
    const [a, b] = [one(ml), one(ml)];
    expect(resultFills([a, b], [{ ...a, result: 'won', legs: [{ ...a.legs[0]!, facts: { lead: true } }] }, b], teams)).toEqual([]);
    expect(resultFills([b], [{ ...a, result: 'won' }, b], teams)).toEqual([]);
  });
  it('another "More" bet, unless it is from the same moment', () => {
    const more = (timeLeft: string) => one({ selection: 'Wemby 6 more pts' }, { part: 'more', timeLeft });
    expect(fills([more('5 min left in 3Q'), more('5 min left in 3Q'), more('2 min left in 4Q'), more('')], 'won')).toEqual([[1, 0, 'won']]);
    expect(fills([one({ selection: 'Wemby 6 more pts' }), one({ selection: 'Wemby 6 more pts' })], 'won')).toEqual([]);
  });
});

it('each bet follows its own rules, in one change per bet', () => {
  const bets = [one(wemby), two({ selection: 'Brunson 25 pts', result: 'won' }, wemby), two({ selection: 'Brunson 25 pts' }, wemby), two(wemby, wemby)];
  const after = (r: Result) => {
    const now = set(bets, r);
    return fillChanges(now, resultFills(bets, now, teams)).map((c) => applyChange(bets.find((b) => b.id === c.id)!, c)).map((b) => [b.result, ...b.legs.map((l) => l.result)]);
  };
  expect(after('won')).toEqual([['won', 'won', 'won'], ['pending', 'pending', 'won'], ['won', 'won', 'won']]);
  expect(after('lost')).toEqual([['lost', 'won', 'lost'], ['lost', 'pending', 'lost'], ['lost', 'lost', 'lost']]);
});

it('a bet already settled by hand is not turned round by its open legs', () => {
  const lost = two({ selection: 'Brunson 25 pts', result: 'won' }, wemby, { result: 'lost' });
  const bets = [one(wemby), lost];
  const now = set(bets, 'won');
  expect(fillChanges(now, resultFills(bets, now, teams))).toEqual([]);
});

it('says which', () => {
  expect(alsoText(['a'])).toBe('Also set on 1 more: a');
  expect(alsoText(['a', 'b', 'c', 'd', 'e'])).toBe('Also set on 5 more: a, b, c and 2 others');
});

it('reads a side\'s goals', () => {
  const read = (selection: string, market = '', sport = 'Soccer') => {
    const p = goalsPick({ selection, market, sport });
    return p && [p.who, p.line.side, p.line.needed];
  };
  expect(read('Brighton G')).toEqual(['Brighton', 'over', 1]);
  expect(read('Brighton 2h G')).toEqual(['Brighton', 'over', 1]);
  expect(read('Brighton 2G')).toEqual(['Brighton', 'over', 2]);
  expect(read('Man City over 1.5 goals')).toEqual(['Man City', 'over', 2]);
  expect(read('Brighton 2+ goals in the 2h')).toEqual(['Brighton', 'over', 2]);
  expect(read('Brighton', '2h G')).toEqual(['Brighton', 'over', 1]);
  expect(read('Brighton under 1.5', 'Goals')).toEqual(['Brighton', 'under', 1]);
  for (const s of ['Over 2.5 goals', 'Both teams to score', 'Brighton ML', 'Brighton']) expect(read(s)).toBeNull();
  expect(read('Brighton G', '', 'NBA')).toBeNull();
});
