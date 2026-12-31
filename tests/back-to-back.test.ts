// BT-331: Analytics' "Back-to-back": which row a pick is in, and a bet whose picks are in different ones.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { breakdown, dimensionTitle, nightLegs } from '@/lib/analytics';
import { nightsOf, sidesIn, type PlayerSides } from '@/lib/backToBack';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { countBets } from '@/lib/dutch';
import { applyGroups } from '@/lib/groupFilter';
import { slimBox } from '@/lib/playerBox';
import type { Bet } from '@/lib/types';
import { bet, dutchBets, leg } from './helpers';

const DAY = '2026-12-25';
const SPURS = '0022600010';
const game = (id: string, date: string, away: string, home: string, score = '100-90'): NbaSchedule['games'][number] => [id, date, away, home, `${date}T23:00:00Z`, '', score];
// the Knicks played on the 24th, the Spurs did not; Suns and Heat both did; Bulls and Jazz neither
const schedule: NbaSchedule = {
  teams: [],
  games: [game('0022600001', '2026-12-24', 'NYK', 'CHI'), game('0022600002', '2026-12-24', 'PHX', 'MIA'), game('0022600003', '2026-12-21', 'CHI', 'UTA'), game(SPURS, DAY, 'SAS', 'NYK', '93-91'), game('0022600011', DAY, 'MIA', 'PHX'), game('0022600012', '2026-12-26', 'UTA', 'BOS'), game('0022600013', '2026-12-27', 'NYK', 'BOS', '')],
};
const nba = { schedule, teams: teamIndex() };
const box = slimBox(JSON.parse(readFileSync(`tests/fixtures/box-scores/${SPURS}.json`, 'utf8')))!;
const sides: PlayerSides = { [SPURS]: sidesIn(box) };

const on = (selection: string, over: Partial<Bet> = {}, l: Parameters<typeof leg>[0] = {}) => bet({ betText: '', placedDate: DAY, gameDate: DAY, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, ...l })], ...over });
const row = (b: Bet, known: PlayerSides = sides, i = 0) => nightsOf([b], nba, {}, known).nightOf(b, i);

describe('the row of a pick', () => {
  it('a team is its own side, however it is typed, with or without the game', () => {
    expect([row(on('Knicks ML')), row(on('NYK -4.5')), row(on('Spurs ML')), row(on('Knicks over 112.5')), row(on('Spurs ML', {}, { game: '' }))]).toEqual(['own', 'own', 'against', 'own', 'against']);
  });
  it('a player is on the side the box score has him on', () => {
    expect([row(on('Brunson 30+ pts')), row(on('Wembanyama 15+ pts')), row(on('Wemby 4+ blk')), row(on('Brunson 30+ pts', {}, { game: '' }))]).toEqual(['own', 'against', 'against', 'unknown']);
  });
  it('is not known with no box score yet, a name nobody has, one two players share, or one who was out', () => {
    expect(row(on('Brunson 30+ pts'), {})).toBe('unknown');
    expect(row(on('Brunsen 30+ pts'))).toBe('unknown');
    expect(row(on('Shamet 10+ pts'))).toBe('unknown');
    const two: PlayerSides = { [SPURS]: [['Jalen Williams', 0], ['Amari Williams', 1]] };
    expect(row(on('Williams 10+ pts'), two)).toBe('unknown');
    expect(row(on('Knicks ML', { gameDate: '2027-02-01' }))).toBe('unknown');
  });
  it('needs no box score where his team changes nothing', () => {
    expect(row(on('Booker 20+ pts', {}, { game: 'Heat @ Suns' }), {})).toBe('both');
    expect(row(on('Tatum 20+ pts', { gameDate: '2026-12-26' }, { game: 'Jazz @ Celtics' }), {})).toBe('neither');
    // the first night of two is no second night
    expect(row(on('Knicks ML', { gameDate: '2026-12-24' }, { game: 'Knicks @ Bulls' }))).toBe('neither');
  });
  it('has no side on the game as a whole', () => {
    expect(['over 220.5', 'Total under 210.5', 'Lakers Celtics over 220.5', 'Both teams 100+', 'Overtime yes'].map((s) => row(on(s)))).toEqual(Array(5).fill('none'));
    expect(['Brunson double double', '', 'Race to 20 Knicks', 'over 220.5 & Knicks ML'].map((s) => row(on(s)))).toEqual(Array(4).fill('unknown'));
  });
  it('asks only for the finished games where it matters', () => {
    const bets = [on('Brunson 30+ pts'), on('Knicks ML'), on('Booker 20+ pts', {}, { game: 'Heat @ Suns' }), on('Brunson 20+ pts', { gameDate: '2026-12-27' }, { game: 'Knicks @ Celtics' }), on('Haaland 1+ goals', {}, { sport: 'Football', game: '' })];
    expect(nightsOf(bets, nba, {}, {}).needed(bets)).toEqual([SPURS]);
    expect(nightsOf(bets, nba, {}, sides).needed(bets)).toEqual([]);
  });
});

describe('the breakdown', () => {
  const both = on('', { type: 'combination', result: 'lost', stake: 40, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Knicks ML', result: 'won' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'over 220.5', result: 'lost' })] });
  const same = on('', { type: 'combination', result: 'won', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Knicks ML' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Brunson 20+ pts' })] });
  // a dutch with a leg both of its splits have
  const shared = () => leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Spurs ML', result: 'won' });
  const dutch = dutchBets('d', [
    { type: 'combination', gameDate: DAY, odds: 3, result: 'won', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Brunson 30+ pts', result: 'won' }), shared()] },
    { type: 'combination', gameDate: DAY, odds: 3, result: 'lost', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Brunson 40+ pts', result: 'lost' }), shared()] },
  ]);
  const all = [on('Knicks ML', { result: 'lost' }), on('Wembanyama 15+ pts', { result: 'won' }), on('Brunsen 1+ pts', { result: 'won' }), on('over 220.5', { result: 'lost' }), both, same, ...dutch, bet({ legs: [leg({ sport: 'Football', game: 'A x B' })] })];
  const { nightOf } = nightsOf(all, nba, {}, sides);

  it('counts a bet once, "Mixed" when its picks are in different rows, NBA bets only', () => {
    expect(dimensionTitle('b2b')).toBe('Back-to-back (NBA only)');
    expect(breakdown(all, 'b2b', {}, {}, undefined, nightOf).map((r) => [r.label, r.bets, r.wins, r.losses])).toEqual([
      ['His side on its 2nd night', 2, 1, 1],
      ['Against a side on its 2nd night', 1, 1, 0],
      ['No side', 1, 0, 1],
      ['Not known', 1, 1, 0],
      ['Mixed', 2, 1, 1],
    ]);
  });
  it('the legs of the mixed ones are counted in their own rows, a shared leg once', () => {
    expect(nightLegs(all, nightOf).map((r) => [r.label, r.won, r.lost])).toEqual([
      ['His side on its 2nd night', 2, 1],
      ['Against a side on its 2nd night', 1, 0],
      ['No side', 0, 1],
    ]);
    expect(nightLegs([same], nightOf)).toEqual([]);
  });
  it('each row opens its bets', () => {
    for (const r of breakdown(all, 'b2b', {}, {}, undefined, nightOf)) expect(countBets(applyGroups(all, [{ kind: 'b2b', key: r.key }], {}, {}, nightOf)).count).toBe(r.bets);
  });
});

it('the box score says each player’s side, the ones who sat out too, but not of one who is in no list', () => {
  const side = (name: string) => box.players.find((p) => p.name === name)?.side;
  expect([side('Victor Wembanyama'), side('Jalen Brunson'), side('Landry Shamet')]).toEqual([0, 1, undefined]);
});
