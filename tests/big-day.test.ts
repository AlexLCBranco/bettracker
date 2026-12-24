// BT-199: the mark on a big day. The NBA's days, words and rule are calendarkit's (src/data/holidays.ts in that repo, its
// tests in tests/holidays.test.ts); the games below are cut from its snapshot of the feed (public/data/schedule.json).
import { describe, expect, it } from 'vitest';
import { slimSchedule } from '@/lib/boxScore';
import { bigDayOf, holidaysOn, seasonDays } from '@/lib/bigDay';
import type { Bet, Leg } from '@/lib/types';

const feed = [
  ['0012600001', '2026-10-03'], // preseason: not the season's
  ['0022600001', '2026-10-20'],
  ['0022600900', '2026-12-04', 'in-season-knockout', 'East Quarterfinal'],
  ['0022600901', '2026-12-08', 'in-season-knockout', 'West Semifinal'],
  ['0062600001', '2026-12-11', 'in-season-knockout', 'Championship'],
  ['0022600400', '2026-12-25'],
  ['0022600700', '2027-02-17'],
  ['0022600701', '2027-02-25'],
  ['0022601200', '2027-04-11'],
].map(([gameId, date, gameSubtype, gameSubLabel]) => ({ gameId, gameDateEst: `${date}T00:00:00Z`, gameSubtype, gameSubLabel }));
const season = seasonDays(feed, '2026-27');
const label = (date: string, bets: Bet[] = []) => bigDayOf(date, bets, season)?.label ?? null;
const bet = (gameDate: string, special: string[] | null, sport = 'Football') => ({ gameDate, placedDate: '2026-01-01', special, legs: [{ sport } as Leg] }) as Bet;

describe('big days', () => {
  it('25 Dec is Christmas Day, with or without a schedule; a plain day is nothing', () => {
    expect(label('2026-12-25')).toBe('Christmas Day');
    expect(bigDayOf('2031-12-25', [])?.label).toBe('Christmas Day');
    expect(label('2026-11-17')).toBeNull();
    expect(bigDayOf('2026-11-17', [])).toBeNull();
  });

  it("the US holidays by calendarkit's rule", () => {
    const of = { '2026-01-19': 'MLK Day', '2026-02-16': "Presidents' Day", '2026-05-25': 'Memorial Day', '2026-09-07': 'Labor Day', '2026-10-12': 'Columbus Day', '2026-11-26': 'Thanksgiving', '2027-01-01': "New Year's Day", '2027-01-18': 'MLK Day', '2027-05-31': 'Memorial Day', '2027-11-25': 'Thanksgiving' };
    for (const [date, name] of Object.entries(of)) expect(holidaysOn(date).map((h) => h.label), date).toEqual([name]);
  });

  it("the season's dates come from the schedule", () => {
    expect(label('2026-10-03')).toBeNull();
    expect(label('2026-10-20')).toBe('Opening night');
    expect(label('2026-12-04')).toBe('Cup quarterfinals');
    expect(label('2026-12-08')).toBe('Cup semifinals');
    expect(label('2026-12-11')).toBe('Cup final');
    expect(label('2027-02-11')).toBe('Trade deadline');
    expect([label('2027-02-17'), label('2027-02-18'), label('2027-02-24'), label('2027-02-25')]).toEqual([null, 'All-Star break', 'All-Star break', null]);
    expect(label('2027-04-11')).toBe('Last day');
    expect(label('2027-04-13')).toBe('Play-in');
    expect(label('2027-04-17')).toBe('Playoffs start');
    expect(bigDayOf('2026-12-24', [], season)?.tip).toContain('plays no games tonight');
  });

  it('the playoffs in the feed win over the dates written by hand', () => {
    const days = seasonDays([...feed, { gameId: '0042600101', gameDateEst: '2027-04-18T00:00:00Z' }, { gameId: '0042600401', gameDateEst: '2027-06-03T00:00:00Z' }], '2026-27');
    expect(days.filter(([, l]) => l === 'Playoffs start').map(([d]) => d)).toEqual(['2027-04-18']);
    expect(bigDayOf('2027-06-03', [], days)?.label).toBe('NBA Finals');
  });

  it('the server sends them with the schedule', () => {
    expect(slimSchedule({ leagueSchedule: { seasonYear: '2026-27', gameDates: [{ games: feed }] } }).days).toEqual(season);
  });

  it('football: a bet marked Final or Derby names its game day', () => {
    expect(label('2026-11-17', [bet('2026-11-17', ['Final'])])).toBe('Final');
    expect(label('2026-11-17', [bet('2026-11-17', ['final', 'Derby']), bet('2026-11-17', ['Derby'])])).toBe('Final · Derby');
    expect(label('2026-11-18', [bet('2026-11-17', ['Final'])])).toBeNull();
    // other marks, and other sports, are not its days
    expect(label('2026-11-17', [bet('2026-11-17', ['Against his old team']), bet('2026-11-17', []), bet('2026-11-17', null)])).toBeNull();
    expect(label('2026-11-17', [bet('2026-11-17', ['Final'], 'NBA')])).toBeNull();
  });

  it('two reasons on one day: both, the shortest first', () => {
    const d = bigDayOf('2026-12-25', [bet('2026-12-25', ['Derby'])], season)!;
    expect(d.label).toBe('Derby · Christmas Day');
    expect(d.tip.split('\n')).toHaveLength(2);
  });
});
