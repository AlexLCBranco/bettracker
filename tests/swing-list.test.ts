// BT-221: every bet on one pick in one game is one swing, and the ten biggest ever are the list.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { rankText, swingList, swingLists, swingsByBet } from '@/lib/swingList';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const teams = teamIndex();
const on = { sport: 'NBA', game: 'Spurs @ Knicks', market: 'Points' };
const day = { gameDate: '2026-12-25', placedDate: '2026-12-25', betText: '' };
const one = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ ...day, ...over, legs: [leg({ ...on, selection, result: over.result ?? 'pending', ...l })] });
const list = (bets: Bet[]) => swingList(bets, bets, teams);
/** A settled swing of its own, of this size. */
const past = (n: number, size: number, over: Partial<Bet> = {}) => one(`Player${String.fromCharCode(65 + n)} 20 pts`, { stake: size / 2, odds: 2, result: 'lost', gameDate: '2026-11-01', ...over });

const ladder = { rolloverId: 'lad', ladder: { goalRungs: null, goalAmount: null, taken: false } };

describe('one swing', () => {
  it('a rung and two singles on one pick are one, their sizes added', () => {
    const bets = [one('Wemby 30 pts', { stake: 641, odds: 1.87, ...ladder }), one('Wemby 30 pts', { stake: 100, odds: 2 }), one('Wemby 30+ points', { stake: 100, odds: 2.1 })];
    const [s, ...rest] = list(bets);
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ rank: 1, open: true, won: null, hit: 557.67 + 100 + 110, miss: -841 });
    expect(s!.size).toBeCloseTo(641 * 1.87 + 200 + 210, 1);
    expect(s!.bets.map((b) => b.bet.id)).toEqual([bets[0]!.id, bets[2]!.id, bets[1]!.id]);
  });
  it('is the same size once settled, and says how it came out', () => {
    const at = (result: Bet['result']) => list([one('Wemby 30 pts', { stake: 100, odds: 2.5, result }), one('Wemby 30 pts', { stake: 50, odds: 2, result })])[0]!;
    expect(at('pending').size).toBe(350);
    expect(at('won')).toMatchObject({ size: 350, open: false, won: true, hit: 200, miss: -150 });
    expect(at('lost')).toMatchObject({ size: 350, open: false, won: false });
  });
  it('another stat, side, game or player is another swing', () => {
    expect(list([one('Wemby 30 pts'), one('Wemby 9 reb', {}, { market: 'Rebounds' }), one('Wemby under 39.5 pts'), one('Brunson 30 pts'), one('Wemby 30 pts', { gameDate: '2026-12-27' })])).toHaveLength(5);
  });
  it('BT-341: every line on the stat is the same swing, with one rank on all its bets', () => {
    const q4 = (n: number) => one(`Maxey ${n} 4q pts`, { stake: 100, odds: 2, part: '4q', had: 33 });
    const bets = [q4(4), q4(4), q4(2), q4(2), q4(2), q4(2)];
    const got = list([past(0, 5000), ...bets]);
    expect(got.map((s) => [s.rank, s.size, s.bets.length])).toEqual([[1, 5000, 1], [2, 1200, 6]]);
    expect(got[1]!.label).toBe('35 pts / 37 pts');
    const labels = swingsByBet(swingLists([past(0, 5000), ...bets], teams));
    expect(bets.map((b) => labels.get(b.id)?.map((s) => s.rank))).toEqual(bets.map(() => [2]));
  });
  it('BT-341: a line in and another out; one settled and one open; two lines in one bet', () => {
    const [s] = list([one('Maxey 2 pts', { result: 'won' }), one('Maxey 4 pts', { result: 'lost', stake: 300 })]);
    expect(s).toMatchObject({ won: null, mixed: true, open: false, size: 800, best: -200, worst: -200 });
    expect(list([one('Maxey 2 pts', { result: 'won' }), one('Maxey 4 pts')])[0]).toMatchObject({ open: true, best: 200, worst: 0 });
    const combo = bet({ ...day, type: 'combination', stake: 100, odds: 4, result: 'lost', legs: [leg({ ...on, selection: 'Maxey 2 pts', result: 'won' }), leg({ ...on, selection: 'Maxey 4 pts', result: 'lost' })] });
    expect(list([combo])).toMatchObject([{ size: 400, won: false, best: -100 }]);
  });
  it('is open while any of its bets is', () => {
    expect(list([one('Wemby 30 pts', { result: 'won' }), one('Wemby 30 pts')])[0]).toMatchObject({ open: true, won: true });
  });
  it('a combination counts while its other legs can still win, and not once one lost', () => {
    const combo = (other: Leg['result']) => bet({ ...day, type: 'combination', stake: 100, odds: 4, legs: [leg({ ...on, selection: 'Wemby 30 pts' }), leg({ ...on, selection: 'Brunson 9 ass', market: 'Assists', result: other })] });
    expect(list([combo('pending')]).map((s) => s.size)).toEqual([400, 400]);
    expect(list([combo('lost')]).map((s) => s.player)).not.toContain('Wemby');
  });
  it('joined names are one player', () => {
    const bets = [one('Wemby 30 pts'), one('Wembanyama 30 pts')];
    expect(list(bets)).toHaveLength(2);
    expect(swingList(bets, bets, teams, new Map(), { 'nba|wembanyama': 'nba|wemby' })).toHaveLength(1);
  });
  it('a cash-out and a void have no swing', () => {
    expect(list([one('Wemby 30 pts', { result: 'cash-out', cashout: 120 }), one('Brunson 30 pts', { result: 'void' })])).toEqual([]);
  });
});

describe('the ranks', () => {
  it('an open one is ranked among the settled ones and moves none of them', () => {
    const open = one('Wemby 30 pts', { stake: 100, odds: 2.5 });
    const got = list([past(0, 1000), past(1, 200), open, past(2, 400)]);
    expect(got.map((s) => [s.size, s.rank, s.open])).toEqual([[1000, 1, false], [400, 2, false], [250, 3, true], [200, 3, false]]);
    expect(rankText(got[2]!)).toBe('would rank #3 on the swing list');
    expect(rankText(got[3]!)).toBe('#3 on the swing list');
  });
  it('the eleventh has no label', () => {
    const bets = Array.from({ length: 11 }, (_, i) => past(i, 1100 - i * 100));
    const small = one('Wemby 30 pts', { stake: 10, odds: 2 });
    const labels = swingsByBet(swingLists([...bets, small], teams));
    expect(bets.map((b) => labels.get(b.id)?.[0]?.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, undefined]);
    expect(labels.has(small.id)).toBe(false);
  });
  it('counts in units, whatever a unit was when each was placed', () => {
    const [l] = swingLists([past(0, 1000, { unitSize: 1000 }), past(1, 400, { unitSize: 100 })], teams);
    expect(l!.swings.map((s) => [s.player, Math.round((s.size / l!.per!) * 100) / 100])).toEqual([['PlayerB', 4], ['PlayerA', 1]]);
  });
  it('keeps the kinds of money apart', () => {
    const got = swingLists([past(0, 1000), past(1, 400, { money: 'hypothetical' })], teams);
    expect(got.map((l) => [l.money, l.swings.map((s) => s.rank)])).toEqual([['real', [1]], ['hypothetical', [1]]]);
  });
});
