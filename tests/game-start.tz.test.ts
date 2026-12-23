// BT-177: a bet's line says when its game starts or started, on this computer's clock (run in several time zones).
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betGames, firstStart, hasStarted, startText, startTime } from '@/lib/dayRail';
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
