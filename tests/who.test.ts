// BT-209: the players and teams he has bet on, and the page of each.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { marketRecords } from '@/lib/marketRecord';
import { changesBack, joinChanges, readChanges, readSameNames, withChanges, type SameNames } from '@/lib/sameNames';
import type { Bet, Leg } from '@/lib/types';
import { figures, sortWho, whoBets, whoDirectory, whoLists, whoMatches, whoPage } from '@/lib/who';
import { bet, leg } from './helpers';

const teams = teamIndex();
const ctx = (same: SameNames = {}) => ({ teams, same, names: new Map() });
const GAME = 'Mavericks vs Kings';
const pick = (selection: string, over: Partial<Leg> = {}) => leg({ sport: 'NBA', game: GAME, market: 'PTS', selection, ...over });
let n = 0;
const on = (selection: string, over: Partial<Bet> = {}, l: Partial<Leg> = {}) => {
  const date = `2026-11-${String((n++ % 28) + 1).padStart(2, '0')}`;
  return bet({ legs: [pick(selection, l)], gameDate: date, placedDate: date, unitSize: 100, ...over });
};
const ladder = { goalRungs: null, goalAmount: null, taken: false };

const single = on('Acuff 25 pts', { result: 'won', odds: 2 });
const dutch = [on('Acuff 30 pts', { result: 'won', odds: 3, dutchId: 'd' }), on('Acuff 10 ass', { result: 'lost', odds: 3, dutchId: 'd' }, { market: 'AST' })];
const rungs = [
  on('Acuff 20 pts', { result: 'won', odds: 1.5, rolloverId: 'l', ladder, createdAt: '2026-11-20T12:00:00.000Z' }),
  on('Acuff 5 ass', { result: 'lost', odds: 1.5, stake: 150, rolloverId: 'l', ladder, createdAt: '2026-11-21T12:00:00.000Z' }, { market: 'AST' }),
];
const mixed = on('', { result: 'won', odds: 4, type: 'combination', legs: [pick('Acuff 20 pts'), pick('Jokic 10 reb', { game: 'Nuggets vs Suns' })] });
const kings = on('Kings ML', { result: 'lost' }, { market: 'ML' });
const open = on('Acuff 28 pts', {});
const ALL = [single, ...dutch, ...rungs, mixed, kings, open];
const page = (id: string, bets = ALL, same: SameNames = {}) => whoPage(whoDirectory(bets, ctx(same)).get(id)!, bets, ctx(same));

describe('BT-209: a player', () => {
  it('a single, a one-player dutch and a ladder count once each; the mixed combination is only under "Also in"', () => {
    const p = page('nba|acuff');
    // +100, then +200 -100, then the ladder's -100
    expect(p.on).toMatchObject({ bets: 4, pending: 1, wins: 2, losses: 1, money: [{ money: 'real', profit: 100, units: 1, roi: 0.25, wagered: { amount: 500, units: 5 }, open: { amount: 100 } }] });
    expect(p.rows.map((r) => r.key).sort()).toEqual([`bet:${single.id}`, `bet:${open.id}`, 'dutch:d', 'rollover:l'].sort());
    expect(p.also.map((r) => r.key)).toEqual([`bet:${mixed.id}`]);
    expect(p.games).toBeNull();
    expect(p.saved).toHaveLength(6);
  });
  it('the figures are the rail’s for the same player', () => {
    const { on: f } = page('nba|acuff');
    const rail = marketRecords({ kind: 'bet', bet: open }, ALL, ALL, teams).find((r) => r.kind === 'subject')!;
    expect(rail).toMatchObject({ who: 'nba|acuff', bets: f.bets - f.pending, wins: f.wins, losses: f.losses, winRate: f.winRate });
    expect(rail.net).toEqual(f.money.map(({ money, paid, profit, units }) => ({ money, paid, profit, units })));
  });
  it('a dutch with a split still open is pending, in the total and in every table, as in the rail', () => {
    const half = [on('Acuff 30 pts', { dutchId: 'h' }), on('Acuff 10 ass', { result: 'lost', dutchId: 'h' }, { market: 'AST' })];
    const p = page('nba|acuff', half);
    expect(p.on).toMatchObject({ bets: 1, pending: 1, losses: 0, money: [{ profit: 0, open: { amount: 100 } }] });
    for (const r of p.tables.find((t) => t.by === 'market')!.rows) expect(r).toMatchObject({ bets: 1, pending: 1, losses: 0 });
  });
  it('the small tables: by market and by kind of bet', () => {
    const by = (k: string) => Object.fromEntries(page('nba|acuff').tables.find((t) => t.by === k)!.rows.map((r) => [r.label, r.bets]));
    expect(by('type')).toEqual({ Solo: 2, Dutch: 1, Ladder: 1 });
    expect(by('market')).toMatchObject({ PTS: 3, AST: 1, Mixed: 1 });
  });
  it('kinds of money are never added together', () => {
    const f = page('nba|acuff', [single, on('Acuff 9 reb', { result: 'lost', money: 'hypothetical' }), on('Acuff 9 reb', { result: 'won', money: 'bonus' })]).on;
    expect(f.money.map((m) => [m.money, m.paid, m.profit, m.roi])).toEqual([['real', 'real', 100, 1], ['bonus', 'real', 100, null], ['hypothetical', 'hypothetical', -100, -1]]);
  });
  it('a bet with no unit size gives money, never NaN; nobody gives nothing', () => {
    expect(figures([on('Acuff 1 stl', { unitSize: null, result: 'won' })], []).money[0]).toMatchObject({ units: null, wagered: { units: null } });
    expect(figures([], [])).toMatchObject({ bets: 0, winRate: null, money: [], last: '' });
  });
});

describe('BT-209: a team', () => {
  it('bets on it, and every bet in its games, players of both sides too, are apart', () => {
    const p = page('nba|SAC');
    expect(p.on).toMatchObject({ bets: 1, losses: 1, money: [{ profit: -100 }] });
    expect(p.games!.all).toMatchObject({ bets: 5, pending: 1, wins: 2, losses: 2, money: [{ profit: 0 }] });
    // one leg of it is on another game
    expect(p.also.map((r) => r.key)).toEqual([`bet:${mixed.id}`]);
  });
  it('is known by its games; the two sides of a tennis match are players', () => {
    const people = whoDirectory([on('Flamengo ML', {}, { sport: 'Football', game: 'Flamengo vs Santos' }), on('Alcaraz ML', {}, { sport: 'Tennis', game: 'Alcaraz vs Sinner' }), kings, open], ctx());
    expect([...people.values()].map((w) => [w.name, w.kind])).toEqual([['Flamengo', 'team'], ['Santos', 'team'], ['Alcaraz', 'player'], ['Kings', 'team'], ['Mavericks', 'team'], ['Acuff', 'player']]);
  });
});

describe('BT-209: the lists', () => {
  const lists = whoLists(ALL, whoDirectory(ALL, ctx()), ctx());
  it('per sport, most bets first; one known only from combinations or games is there with no figures', () => {
    expect(lists.map((s) => s.label)).toEqual(['NBA']);
    expect(sortWho(lists[0]!.players, 'bets').map((l) => [l.name, l.bets, l.also])).toEqual([['Acuff', 4, 1], ['Jokic', 0, 1]]);
    expect(lists[0]!.teams.find((l) => l.name === 'Mavericks')).toMatchObject({ bets: 0, games: 5 });
    expect(lists[0]!.teams.some((l) => l.name === 'Suns')).toBe(false);
  });
  it('any column sorts, both ways, a line without the figure always last', () => {
    const [a, b, c] = ['Ant', 'Bam', 'Cade'].map((name, i) => ({ ...lists[0]!.players[0]!, name, id: name, bets: i + 1, wins: i, losses: 0, winRate: i === 2 ? null : i / 2 })) as [never, never, never];
    const order = (...x: Parameters<typeof sortWho>) => sortWho(...x).map((l) => l.name).join(' ');
    expect(order([c, a, b], 'name')).toBe('Ant Bam Cade');
    expect(order([a, b, c], 'bets')).toBe('Cade Bam Ant');
    expect(order([a, b, c], 'winRate')).toBe('Bam Ant Cade');
    expect(order([a, b, c], 'winRate', true)).toBe('Ant Bam Cade');
  });
  it('the search takes the start of any word, without accents, and the joined names', () => {
    const w = { id: 'x', kind: 'player' as const, name: 'Luka Dončić', sport: 'NBA', aka: [{ id: 'y', name: 'Magic77' }] };
    expect(['don', 'LUKA d', 'magic', ''].map((t) => whoMatches(w, t))).toEqual([true, true, true, true]);
    expect(whoMatches(w, 'uka')).toBe(false);
  });
});

describe('BT-209: two names, one player', () => {
  const bets = [on('Wemby 30 pts', { result: 'won' }), on('Wembanyama 4 blk', { result: 'lost' }), on('Wembanyama 9 reb', { result: 'won' })];
  const [wemby, full] = ['nba|wemby', 'nba|wembanyama'];
  it('are two until joined by hand, one after it everywhere, and two again after the undo', () => {
    expect(page(wemby, bets).on.bets).toBe(1);
    const changes = joinChanges({}, wemby, full);
    const same = withChanges({}, changes);
    expect([...whoBets(bets, ctx(same)).keys()].filter((k) => k.includes('wem'))).toEqual([full]);
    expect(whoDirectory(bets, ctx(same)).get(full)).toMatchObject({ name: 'Wembanyama', aka: [{ id: wemby, name: 'Wemby' }] });
    expect(page(full, bets, same).on).toMatchObject({ bets: 3, wins: 2, losses: 1 });
    const rail = (s: SameNames) => marketRecords({ kind: 'bet', bet: bets[0]! }, bets, bets, teams, new Map(), s).find((r) => r.kind === 'subject');
    expect(rail({})).toBeUndefined();
    expect(rail(same)).toMatchObject({ who: full, bets: 2 });
    expect(withChanges(same, changesBack({}, changes))).toEqual({});
  });
  it('a third name takes the joined ones with it; its undo leaves the first join', () => {
    const first = { [wemby]: full };
    const changes = joinChanges(first, full, 'nba|victor');
    const both = withChanges(first, changes);
    expect(both).toEqual({ [wemby]: 'nba|victor', [full]: 'nba|victor' });
    expect(withChanges(both, changesBack(first, changes))).toEqual(first);
    expect(joinChanges(first, full, wemby)).toEqual({});
    expect(joinChanges({}, wemby, 'wnba|wilson')).toEqual({});
  });
  it('what is stored or sent is checked', () => {
    expect(readSameNames({ 'nba|a': 'nba|b', 'nba|b': 'nba|c', 'nba|x': 'nba|y', 'nba|y': 'nba|x', junk: 'nba|a', 'nba|d': 3 })).toEqual({ 'nba|a': 'nba|c', 'nba|b': 'nba|c' });
    for (const bad of [null, [], {}, { a: 'b' }, { 'nba|a': 'nba|a' }, { 'nba|a': 'nhl|b' }, { 'nba|a': 1 }]) expect(readChanges(bad)).toBeNull();
    expect(readChanges({ 'nba|a': null })).toEqual({ 'nba|a': null });
  });
});
