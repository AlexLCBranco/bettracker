// BT-226: what the pop-ups of the "Tonight" list's marks say, by calendarkit's rules.
import { describe, expect, it } from 'vitest';
import { slimSchedule } from '@/lib/boxScore';
import { gamesAround, nightsTip, tvTip } from '@/lib/markTip';
import { stretchLabel, teamNights } from '@/lib/teamNights';

const ID: Record<string, number> = { PHI: 1, NYK: 2, ORL: 3, MIA: 4, BOS: 5, DEN: 6 };
/** A game as the NBA's feed has it; `score` "away-home" once played. */
const feed = (id: string, day: string, away: string, home: string, score = '', tv = '') => {
  const [a, h] = score.split('-').map(Number);
  const team = (t: string, s = 0) => ({ teamId: ID[t], teamTricode: t, teamName: t, teamCity: t, teamSlug: t, score: s });
  return {
    gameId: `00226000${id}`,
    gameDateEst: `${day}T00:00:00Z`,
    gameDateTimeUTC: `${day}T23:30:00Z`,
    gameStatus: score ? 3 : 1,
    gameStatusText: score ? 'Final' : '7:30 pm ET',
    awayTeam: team(away, a),
    homeTeam: team(home, h),
    broadcasters: { nationalBroadcasters: tv.split(',').filter(Boolean).map((broadcasterDisplay) => ({ broadcasterDisplay })) },
  };
};
const saved = (games: ReturnType<typeof feed>[]) => slimSchedule({ leagueSchedule: { seasonYear: '2026-27', gameDates: [{ games }] } });

const schedule = saved([
  feed('01', '2026-12-13', 'PHI', 'NYK', '101-99'),
  feed('02', '2026-12-14', 'ORL', 'PHI', '', 'ESPN,NBA TV,ABC'),
  feed('03', '2026-12-16', 'PHI', 'MIA'),
  feed('04', '2026-12-30', 'BOS', 'PHI'),
  feed('05', '2026-12-31', 'NYK', 'PHI'),
]);
const squares = (id: string, team: string, from = schedule) => nightsTip(from, `00226000${id}`, team)!.days.map((d) => [d.date.slice(5), d.kind, d.game ? `${d.game.home ? 'vs' : '@'} ${d.game.opponent}` : d.off]);

describe('the pop-up of a B2B or 3in4 mark', () => {
  it('a 3 in 4: its three games, the day off between them, this game marked, the score once played', () => {
    const tip = nightsTip(schedule, '0022600002', 'PHI')!;
    expect(tip.lines).toEqual(['PHI — 2/2 · AH (2nd night of a back-to-back)', '3in4: 2nd of 3 games in 4 days (Dec 13 – Dec 16)', 'Record going in: 1-0']);
    expect(squares('02', 'PHI')).toEqual([['12-13', 'game', '@ NYK'], ['12-14', 'tonight', 'vs ORL'], ['12-15', 'rest', 0], ['12-16', 'game', '@ MIA']]);
    expect(tip.days[0]!.game).toMatchObject({ result: 'win', score: '101-99', url: 'https://hoopsjunkie.io/games/2026-12-13/phi-vs-nyk' });
    expect(tip.days[1]!.game).toMatchObject({ result: null, score: '', tv: 'ESPN · ABC' });
  });

  it('a B2B: both nights on the band, the code by where each is played; long breaks are cut to nine places', () => {
    const tip = nightsTip(schedule, '0022600005', 'PHI')!;
    expect(tip.lines).toEqual(['PHI — 2/2 · HH (2nd night of a back-to-back)']);
    expect(tip.days.filter((d) => d.b2b).map((d) => d.date)).toEqual(['2026-12-30', '2026-12-31']);
    const first = nightsTip(schedule, '0022600004', 'PHI')!;
    expect(first.lines).toEqual(['PHI — 1/2 · HH (1st night of a back-to-back)']);
    expect(first.days.filter((d) => d.kind === 'cut').map((d) => d.off)).toEqual([7]);
    expect(first.days.filter((d) => d.kind === 'rest')).toHaveLength(6);
  });

  it('the loser’s side of the same game', () => {
    const lost = saved([feed('01', '2026-12-13', 'PHI', 'NYK', '101-99'), feed('02', '2026-12-14', 'NYK', 'MIA')]);
    expect(nightsTip(lost, '0022600002', 'NYK')!.days[0]!.game).toMatchObject({ home: true, opponent: 'PHI', result: 'loss', score: '99-101' });
  });

  it('three days in a row: both back-to-backs', () => {
    const three = saved([feed('01', '2026-12-13', 'PHI', 'NYK'), feed('02', '2026-12-14', 'ORL', 'PHI'), feed('03', '2026-12-15', 'PHI', 'MIA')]);
    const tip = nightsTip(three, '0022600002', 'PHI')!;
    expect(tip.lines.slice(0, 2)).toEqual(['PHI — 2/2 · AH (2nd night of a back-to-back)', 'PHI — 1/2 · HA (1st night of a back-to-back)']);
    expect(tip.days.every((d) => d.b2b)).toBe(true);
  });

  it('sets that share a game are one stretch: "4in6"; two apart stay two', () => {
    const dates = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-06', '2026-12-12', '2026-12-13', '2026-12-15'];
    const long = saved(dates.map((d, i) => feed(`1${i}`, d, i % 2 ? 'PHI' : 'DEN', i % 2 ? 'DEN' : 'PHI')));
    for (const i of [0, 1, 2, 3]) expect(teamNights(long, `002260001${i}`, 'PHI').threeInFour).toEqual(dates.slice(0, 4));
    // BT-325: which game of the merged stretch each one is
    expect(dates.map((_, i) => teamNights(long, `002260001${i}`, 'PHI').nth)).toEqual([1, 2, 3, 4, 1, 2, 3]);
    for (const i of [4, 5, 6]) expect(teamNights(long, `002260001${i}`, 'PHI').threeInFour).toEqual(dates.slice(4));
    expect(stretchLabel(dates.slice(0, 4))).toBe('4in6');
    expect(nightsTip(long, '0022600010', 'PHI')!.lines).toEqual(['PHI — 4in6 · 1st', '4in6: 1st of 4 games in 6 days (Dec 1 – Dec 6)', 'Record going in: 0-0']);
    expect(squares('10', 'PHI', long).filter(([, k]) => k !== 'rest')).toHaveLength(4);
  });

  it('BT-243: a break’s own words over the same squares; the record only while every game before is known', () => {
    const tip = nightsTip(schedule, '0022600003', 'PHI', 'rest')!;
    expect(tip.lines).toEqual(['2 days since the last game', '14 days until the next game']);
    expect(tip.days.find((d) => d.kind === 'tonight')!.date).toBe('2026-12-16');
    expect(nightsTip(schedule, '0022600001', 'PHI')!.lines.at(-1)).toBe('Record after the game: 1-0');
    expect(nightsTip(schedule, '0022600003', 'PHI')!.lines.join()).not.toContain('Record');
  });

  it('a game that is gone: none', () => expect(nightsTip(schedule, '0022600099', 'PHI')).toBeNull());
});

it('BT-243: a team’s games around one: three before, this one, three after, with the days off and each game’s nights', () => {
  const dates = ['12-01', '12-03', '12-04', '12-06', '12-10', '12-11', '12-13', '12-15', '12-17'].map((d) => `2026-${d}`);
  const long = saved(dates.map((d, i) => feed(`2${i}`, d, i % 2 ? 'PHI' : 'DEN', i % 2 ? 'DEN' : 'PHI', i < 4 ? '100-90' : '')));
  const around = gamesAround(long, '0022600024', 'PHI');
  expect(around.map((g) => g.date)).toEqual(dates.slice(1, 8));
  expect(around.map((g) => g.current)).toEqual([false, false, false, true, false, false, false]);
  expect(around.map((g) => g.restBefore)).toEqual([0, 0, 1, 3, 0, 1, 1]);
  expect(around[0]).toMatchObject({ home: false, opponent: 'DEN', result: 'win', score: '100-90', url: 'https://hoopsjunkie.io/games/2026-12-03/phi-vs-den' });
  expect(around[3]!.nights).toMatchObject({ b2b: [1], rest: { after: 4, before: null } });
  // the season's first game has none before it
  expect(gamesAround(long, '0022600020', 'PHI')).toHaveLength(4);
  expect(gamesAround(long, '0022600099', 'PHI')).toEqual([]);
});

it('the TV mark says who shows it; NBA TV is none', () => {
  expect(tvTip(schedule, '0022600002')).toEqual({ lines: ['National TV: ESPN · ABC'], days: [] });
  expect(tvTip(schedule, '0022600001')).toBeNull();
});
