// BT-209: the players and teams he has bet on, and the page of each.
import { describe, expect, it } from 'vitest';
import { teamIndex } from '@/lib/boxScore';
import { marketRecords } from '@/lib/marketRecord';
import { changesBack, joinChanges, readChanges, readSameNames, withChanges, type SameNames } from '@/lib/sameNames';
import type { Bet, Leg } from '@/lib/types';
import { figures, type Behind, type WhoFigure, type WhoLine, leaders, sortWho, whoBets, whoDirectory, whoLists, whoMatches, whoPage } from '@/lib/who';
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
  it('a single and a one-player dutch count once each, the money of a ladder is in the net and the ladder in no count (BT-251); the mixed combination is only under "Also in"', () => {
    const p = page('nba|acuff');
    // +100, then +200 -100, then the ladder's -100
    expect(p.on).toMatchObject({ bets: 3, settled: 2, pending: 1, wins: 2, losses: 0, money: [{ money: 'real', profit: 100, units: 1, roi: 0.25, wagered: { amount: 500, units: 5 }, open: { amount: 100 } }] });
    expect(p.rows.map((r) => r.key).sort()).toEqual([`bet:${single.id}`, `bet:${open.id}`, 'dutch:d', 'rollover:l'].sort());
    expect(p.also.map((r) => r.key)).toEqual([`bet:${mixed.id}`]);
    expect(p.games).toBeNull();
    expect(p.saved).toHaveLength(6);
  });
  it('the figures are the rail’s for the same player', () => {
    const { on: f } = page('nba|acuff');
    const rail = marketRecords({ kind: 'bet', bet: open }, ALL, ALL, teams).find((r) => r.kind === 'subject')!;
    expect(rail).toMatchObject({ who: 'nba|acuff', bets: f.settled, wins: f.wins, losses: f.losses, winRate: f.winRate });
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
    expect(by('market')).toMatchObject({ PTS: 3, AST: 1, Mixed: 0 });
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

describe('BT-214: the bets behind a number', () => {
  const live = on('Acuff 8 reb', { result: 'lost', odds: 2, situation: 'live' }, { market: 'REB', part: '2h' });
  const even = on('Acuff 3 blk', { result: 'void', odds: 2 }, { market: 'BLK' });
  const bonus = on('Acuff 2 stl', { result: 'won', odds: 3, money: 'bonus' }, { market: 'STL' });
  const half = [on('Acuff 40 pts', { dutchId: 'h' }), on('Acuff 12 ass', { result: 'lost', dutchId: 'h' }, { market: 'AST' })];
  const bets = [...ALL, live, even, bonus, ...half];
  const p = page('nba|acuff', bets);
  const id = 'nba|acuff';
  const open = (figure: WhoFigure) => p.behind({ id, figure })!;
  const cents = (n: number) => Math.round(n * 100) / 100;
  /** The lines of the popup added up, per kind of money. */
  const sum = (b: Behind, money: string, of: 'net' | 'stake') => cents(b.lines.flatMap((l) => (of === 'net' ? l.net.map((n) => [n.money, n.profit] as const) : l.stake.map((x) => [x.money, x.amount.amount] as const))).reduce((s, [m, n]) => s + (m === money ? n : 0), 0));
  const laddersIn = (b: Behind) => b.lines.filter((l) => l.key.startsWith('rollover:')).length;
  const adds = (b: Behind, f: { bets: number; pending: number; money: { money: string; profit: number }[] }) => {
    // a ladder is a line for its money and in no count, but the Ladder line's own
    expect([b.lines.length, b.lines.length - laddersIn(b)]).toContain(f.bets);
    expect(b.lines.filter((l) => !l.net.length)).toHaveLength(f.pending);
    for (const m of f.money) expect(sum(b, m.money, 'net')).toBe(m.profit);
  };

  it('every tile: as many bets as it says, adding up to it', () => {
    adds(open('bets'), p.on);
    for (const figure of ['record', 'winRate'] as const) {
      const b = open(figure);
      expect(b.lines).toHaveLength(p.on.wins + p.on.losses);
      expect(b.all).toMatchObject({ wins: p.on.wins, losses: p.on.losses, winRate: p.on.winRate });
      // wins first
      expect(b.lines.map((l) => l.tone)).toEqual([...Array(p.on.wins).fill('win'), ...Array(p.on.losses).fill('loss')]);
      expect(b.title).toBe(`Acuff · ${figure === 'record' ? 'Won–lost' : 'Win rate'} · ${p.on.wins + p.on.losses} bets · 1 neither won nor lost, not counted`);
    }
    for (const m of p.on.money) {
      expect(sum(open('net'), m.money, 'net')).toBe(m.profit);
      expect(open('net').all.money.find((x) => x.money === m.money)).toMatchObject({ profit: m.profit, units: m.units });
      expect(sum(open('wagered'), m.money, 'stake')).toBe(m.wagered.amount);
      expect(open('wagered').stake.find((x) => x.money === m.money)!.amount).toEqual(m.wagered);
      expect(sum(open('pending'), m.money, 'stake')).toBe(m.open.amount);
    }
    expect(open('net').lines).toHaveLength(p.on.settled + 1);
    expect(open('bets').title).toBe(`Acuff · Bets · ${p.on.bets} bets + 1 ladder (2 pending)`);
    expect(open('record').lines.some((l) => l.key === 'rollover:l')).toBe(false);
    const pending = open('pending');
    expect(pending.lines.map((l) => l.key).sort()).toEqual([`bet:${ALL.at(-1)!.id}`, 'dutch:h'].sort());
    expect(pending.title).toBe('Acuff · Pending · 2 bets');
  });
  it('ROI: the settled bets whose stake is in it, never a bonus one', () => {
    const b = open('roi');
    const real = p.on.money.find((m) => m.money === 'real')!;
    expect(b.lines.some((l) => l.key === `bet:${bonus.id}`)).toBe(false);
    expect(sum(b, 'real', 'net') / sum(b, 'real', 'stake')).toBeCloseTo(real.roi!, 10);
    expect(b.all.money).toMatchObject([{ money: 'real', roi: real.roi }]);
  });
  it('every line of every small table, a dutch split over two of them too', () => {
    for (const t of p.tables) for (const r of t.rows) adds(p.behind({ id, figure: 'bets', line: { by: t.by, key: r.key } })!, r);
    const row = p.tables.find((t) => t.by === 'market')!.rows.find((r) => r.label === 'PTS')!;
    expect(p.behind({ id, figure: 'bets', line: { by: 'market', key: row.key } })!.title).toBe(`Acuff · Market: PTS · ${row.bets} bets (${row.pending} pending)`);
  });
  it('a rollover is one line with the bets of its whole chain; a line that is gone is nothing', () => {
    expect(open('bets').lines.find((l) => l.key === 'rollover:l')).toMatchObject({ chains: ['l'] });
    expect(p.behind({ id, figure: 'bets', line: { by: 'market', key: 'nope' } })).toBeNull();
  });
  it('a team: its own figures and the ones of its games', () => {
    const team = page('nba|SAC');
    adds(team.behind({ id: 'nba|SAC', figure: 'bets' })!, team.on);
    const { all } = team.games!;
    const [record, net] = (['record', 'net'] as const).map((figure) => team.behind({ id: 'nba|SAC', figure, games: true })!);
    expect(record!.all).toMatchObject({ wins: all.wins, losses: all.losses });
    expect(record!.title).toBe('Kings · Bets in its games: Won–lost · 3 bets');
    expect(sum(net!, 'real', 'net')).toBe(all.money[0]!.profit);
  });
});

describe('BT-209: a team', () => {
  it('bets on it, and every bet in its games, players of both sides too, are apart', () => {
    const p = page('nba|SAC');
    expect(p.on).toMatchObject({ bets: 1, losses: 1, money: [{ profit: -100 }] });
    expect(p.games!.all).toMatchObject({ bets: 4, pending: 1, wins: 2, losses: 1, money: [{ profit: 0 }] });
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
    expect(sortWho(lists[0]!.players, 'bets').map((l) => [l.name, l.bets, l.also])).toEqual([['Acuff', 3, 1], ['Jokic', 0, 1]]);
    expect(lists[0]!.teams.find((l) => l.name === 'Mavericks')).toMatchObject({ bets: 0, games: 4 });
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

describe('BT-215: the leaders of a list', () => {
  /** wins, losses, net in units of 100 */
  const who = (name: string, wins: number, losses: number, net: number, over: Partial<WhoLine> = {}): WhoLine => ({
    id: `nba|${name}`, kind: 'player', name, sport: 'NBA', aka: [], bets: wins + losses, settled: wins + losses, over: wins + losses > 0, pending: 0, wins, losses, winRate: wins + losses ? wins / (wins + losses) : null, last: '2026-11-01', also: 0, games: 0,
    money: [{ money: 'real', paid: 'real', profit: net * 100, units: net, wagered: { amount: 0, units: 0 }, open: { amount: 0, units: 0 }, roi: null }],
    ...over,
  });
  const said = (lines: WhoLine[]) => Object.fromEntries(leaders(lines).map((x) => [x.label, x.names.map((l) => l.name).join(', ') + (x.more.length ? ` +${x.more.length}` : '')]));
  const list = [who('Wemby', 3, 1, 4), who('Jenkins', 3, 3, -1), who('Shai', 1, 6, -5), who('Once', 1, 0, 1), who('Lost', 0, 1, -1)];

  it('the seven, with a tie, and a 1-bet 100% (or 0%) name in no win rate box', () => {
    expect(said(list)).toEqual({ 'Most bets': 'Shai', 'Most wins': 'Jenkins, Wemby', 'Most losses': 'Shai', 'Best net': 'Wemby', 'Worst net': 'Shai', 'Best win rate': 'Wemby', 'Worst win rate': 'Shai' });
  });
  it('a tie shows three names, then how many more', () => {
    expect(said(['A', 'B', 'C', 'D', 'E'].map((x) => who(x, 2, 0, 1)))['Most wins']).toBe('A, B, C +2');
  });
  it('fewer than 3 names with a settled bet: none; no loss at all, or nobody with 3 bets: those boxes are not there', () => {
    expect(leaders([list[0]!, list[1]!, who('Open', 0, 0, 0, { bets: 4, pending: 4 })])).toEqual([]);
    expect(Object.keys(said([who('A', 1, 0, 1), who('B', 2, 0, 2), who('C', 1, 0, 1)]))).toEqual(['Most bets', 'Most wins', 'Best net', 'Worst net']);
  });
  it('the label sorts by the leader’s way up: they are the first line of the table', () => {
    const big = list.filter((l) => l.bets > 3);
    for (const x of leaders(big)) expect(sortWho(big, x.sort.by, x.sort.flip).slice(0, x.names.length).map((l) => l.name).sort()).toEqual(x.names.map((l) => l.name).sort());
  });
  it('kinds of money are never compared: the net boxes are of real money when there is some', () => {
    const hypo = who('Hypo', 9, 0, 50);
    hypo.money[0]!.money = 'hypothetical';
    expect(said([...list, hypo])).toMatchObject({ 'Best net': 'Wemby', 'Most wins': 'Hypo' });
  });
  it('are the figures of the lines the tables are made of', () => {
    const { players } = whoLists(ALL, whoDirectory(ALL, ctx()), ctx())[0]!;
    expect(leaders(players)).toEqual([]);
    const more = [...ALL, on('Shai 30 pts', { result: 'lost' }), on('Luka 30 pts', { result: 'lost' }), on('Luka 9 ast', { result: 'lost' })];
    const of = whoLists(more, whoDirectory(more, ctx()), ctx())[0]!.players;
    expect(said(of)).toMatchObject({ 'Most bets': 'Acuff', 'Most losses': 'Luka', 'Worst net': 'Luka' });
  });
});
