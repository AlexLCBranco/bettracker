// BT-177: a bet's line says when its game starts or started, on this computer's clock (run in several time zones).
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betGames, firstStart, gameDayOf, hasStarted, startText, startTime, whenText } from '@/lib/dayRail';
import { bet, leg } from './helpers';

const DAY = '2026-12-14';
// noon and three hours later, on the clock of the time zone the test runs in
const local = (h: number, m: number) => new Date(2026, 11, 14, h, m).toISOString();
const schedule: NbaSchedule = {
  teams: [],
  games: [
    ['1', DAY, 'PHI', 'ORL', local(14, 15)],
    ['2', DAY, 'TOR', 'CHA', local(12, 0)],
    ['3', DAY, 'NOP', 'LAL', ''],
  ],
};
const index = teamIndex();
const of = (...games: string[]) => firstStart(betGames([bet({ gameDate: DAY, placedDate: DAY, legs: games.map((game) => leg({ game })) })], schedule, index));
const at = (iso: string, h: number, m: number) => startText(iso, hasStarted(iso, new Date(2026, 11, 14, h, m).getTime()));

describe('BT-271: the game’s day beside it', () => {
  it('always, today and tomorrow too; the year when it is another one; the day alone with no start', () => {
    expect(whenText('2026-12-27', '17:30', '2026-12-27')).toBe('Sun 27 Dec · 17:30');
    expect(whenText('2026-12-28', '17:30', '2026-12-27')).toBe('Mon 28 Dec · 17:30');
    expect(whenText('2026-12-20', 'started 21:00', '2026-12-27')).toBe('Sun 20 Dec · started 21:00');
    expect(whenText('2027-01-01', '', '2026-12-27')).toBe('Fri 1 Jan 2027');
  });
  it('a game after midnight is the night before’s, until 05:00 in the owner’s time, whatever the date typed', () => {
    expect(gameDayOf('2026-12-27T03:30:00Z', '2026-12-27')).toBe('2026-12-26');
    expect(gameDayOf('2026-12-27T07:59:00Z', '2026-12-27')).toBe('2026-12-26');
    expect(gameDayOf('2026-12-27T08:00:00Z', '2026-12-27')).toBe('2026-12-27');
    expect(gameDayOf('', '2026-12-27')).toBe('2026-12-27');
  });
  it('a bet’s games each have theirs', () => {
    const b = bet({ gameDate: DAY, legs: [leg({ game: 'Raptors @ Hornets' }), leg({ game: 'Santos vs Bahia' })] });
    expect(betGames([b], schedule, index).map((g) => g.day)).toEqual([gameDayOf(local(12, 0), ''), DAY]);
  });
});

describe('BT-177: the start on a bet’s line', () => {
  it('before the game its time; from its first minute, during and after it, "started"', () => {
    const { start } = of('76ers @ Magic')!;
    expect(at(start, 9, 0)).toBe('14:15');
    expect(at(start, 14, 14)).toBe('14:15');
    expect(at(start, 14, 15)).toBe('started 14:15');
    expect(at(start, 15, 30)).toBe('started 14:15');
    expect(startText(start, hasStarted(start, new Date(2026, 11, 20).getTime()))).toBe('started 14:15');
  });

  it('nothing when the start is not known: a game with no time yet, another sport, no game', () => {
    for (const games of [['Pelicans @ Lakers'], ['Santos vs Bahia'], ['']]) expect(of(...games)).toBeNull();
    expect(hasStarted('', Date.now())).toBe(false);
    expect(startText('', false)).toBe('');
  });

  it('several games: the first one to start, and each in the tooltip', () => {
    const f = of('76ers @ Magic', 'Raptors @ Hornets', 'Santos vs Bahia')!;
    expect(startTime(f.start)).toBe('12:00');
    expect(f.title).toMatch(/Raptors @ Hornets 12:00, 76ers @ Magic 14:15$/);
  });
});
