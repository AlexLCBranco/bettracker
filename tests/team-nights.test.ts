// BT-179: back-to-backs, 3 in 4 and national TV, from the schedule.
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { railGames } from '@/lib/dayRail';
import { b2bTitle, restWords, shownRest, slateTv, stretchTitle, teamNights } from '@/lib/teamNights';
import { bet, leg } from './helpers';

const g = (id: string, date: string, away: string, home: string, tv?: string): NbaSchedule['games'][number] => [id, date, away, home, `${date}T23:30:00Z`, tv];
const schedule: NbaSchedule = {
  teams: [],
  games: [
    // out of order on purpose: the feed is not sorted by team
    g('0022600004', '2026-12-15', 'ORL', 'BOS'),
    g('0022600001', '2026-12-13', 'PHI', 'NYK'),
    g('0022600002', '2026-12-14', 'PHI', 'ORL', 'NBC, Peacock'),
    g('0022600003', '2026-12-14', 'TOR', 'CHA', 'NBA TV'),
    g('0022600005', '2026-12-16', 'PHI', 'MIA'),
    g('0022600006', '2026-12-18', 'TOR', 'MIA'),
    g('0022600007', '2026-12-31', 'BOS', 'DEN'),
    g('0022600008', '2027-01-01', 'DEN', 'UTA'),
    g('0012600009', '2026-12-12', 'CHA', 'WAS'),
    g('0012600010', '2026-12-13', 'CHA', 'WAS'),
  ],
};
const index = teamIndex();
const on = (id: string, team: string) => teamNights(schedule, id, team);

describe('BT-179: a team’s nights', () => {
  it('both nights of a back-to-back, for both teams of a game', () => {
    expect(on('0022600002', 'PHI').b2b).toEqual([2]);
    expect(on('0022600002', 'ORL').b2b).toEqual([1]);
    expect(on('0022600001', 'PHI').b2b).toEqual([1]);
    expect(on('0022600004', 'ORL').b2b).toEqual([2]);
    // over the new year
    expect(on('0022600007', 'DEN').b2b).toEqual([1]);
    expect(on('0022600007', 'BOS').b2b).toEqual([]);
  });

  it('3 in 4 on each of its three games; 3 in 5 is none; preseason never counts', () => {
    const set = ['2026-12-13', '2026-12-14', '2026-12-16'];
    for (const id of ['0022600001', '0022600002', '0022600005']) expect(on(id, 'PHI').threeInFour).toEqual(set);
    // BT-325: 1st, 2nd and last game of it, and in words
    expect(['0022600001', '0022600002', '0022600005'].map((id) => on(id, 'PHI').nth)).toEqual([1, 2, 3]);
    expect(stretchTitle('76ers', set, 2)).toBe('76ers: 2nd of 3 games in 4 days (13/12, 14/12, 16/12)');
    expect(on('0022600002', 'ORL').nth).toBeUndefined();
    expect(on('0022600002', 'ORL').threeInFour).toBeNull();
    expect(on('0022600005', 'MIA')).toEqual({ b2b: [], threeInFour: null, rest: { after: null, before: 2 } });
    expect(on('0022600003', 'CHA')).toEqual({ b2b: [], threeInFour: null, rest: null });
    expect(on('0012600010', 'CHA')).toEqual({ b2b: [], threeInFour: null, rest: null });
  });

  it('three days in a row is both nights', () => {
    const three = { teams: [], games: [g('0022600001', '2026-12-13', 'PHI', 'NYK'), g('0022600002', '2026-12-14', 'PHI', 'ORL'), g('0022600003', '2026-12-15', 'PHI', 'MIA')] };
    expect(teamNights(three, '0022600002', 'PHI').b2b).toEqual([2, 1]);
    expect(b2bTitle('76ers', [2, 1])).toContain('3 days in a row');
  });

  it('BT-243: a break of 2 days or more; its chip is the one it comes off, unless only the next one is 3 or more', () => {
    expect(on('0022600006', 'MIA').rest).toEqual({ after: 2, before: null });
    expect(on('0022600006', 'TOR').rest).toEqual({ after: 4, before: null });
    expect(shownRest({ after: 2, before: 2 })).toEqual({ days: 2, side: 'after' });
    expect(shownRest({ after: 2, before: 4 })).toEqual({ days: 4, side: 'before' });
    expect(shownRest({ after: 3, before: 5 })).toEqual({ days: 3, side: 'after' });
    expect(shownRest({ after: null, before: 2 })).toEqual({ days: 2, side: 'before' });
    expect(shownRest(null)).toBeNull();
    expect(restWords({ after: 2, before: 4 })).toEqual(['2 days since the last game', '4 days until the next game']);
  });

  it('NBA TV is not national TV', () => {
    expect(slateTv('NBA TV')).toBe('');
    expect(slateTv('ESPN, NBA TV, ABC')).toBe('ESPN, ABC');
    expect(slateTv()).toBe('');
  });
});

describe('BT-179: the rail’s games', () => {
  const day = (legs = [leg({ sport: 'Football', game: 'Flamengo vs Santos' })]) => railGames('2026-12-14', [bet({ gameDate: '2026-12-14', legs })], schedule, index);
  it('each mark is on its own team; football has none', () => {
    const nba = (name: string) => day().find((x) => x.name === name)!.nba;
    expect(nba('76ers @ Magic')).toMatchObject({ tv: 'NBC, Peacock', sides: [{ name: '76ers', tricode: 'PHI', b2b: [2] }, { name: 'Magic', tricode: 'ORL', b2b: [1], threeInFour: null }] });
    expect(nba('Raptors @ Hornets')!.tv).toBe('');
    expect(nba('Flamengo x Santos')).toBeNull();
  });

  it('typed the other way round, the marks follow their teams', () => {
    const x = day([leg({ sport: 'NBA', game: 'Magic vs Philly' })]).find((y) => y.bets)!;
    expect(x.nba!.sides.map((s) => [s.tricode, s.b2b[0]])).toEqual([['ORL', 1], ['PHI', 2]]);
  });
});
