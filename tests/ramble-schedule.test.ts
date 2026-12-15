// BT-113: the ramble list carries every NBA game of the day from the schedule, not only the ones with a bet.
import { describe, expect, it } from 'vitest';
import { NO_SCHEDULE, slimSchedule, type NbaSchedule } from '@/lib/boxScore';
import { nbaGameDay, rambleDay } from '@/lib/ramble';
import { bet, leg } from './helpers';

const DAY = '2026-12-14';

// a raw feed day as calendarkit's snapshot has it (team names left out, as the live snapshot does)
const raw = (games: [id: string, et: string, start: string, away: string, home: string, status?: string][]) => ({
  leagueSchedule: {
    gameDates: [
      {
        games: games.map(([gameId, et, start, away, home, status]) => ({
          gameId,
          gameDateEst: `${et}T00:00:00Z`,
          gameDateTimeUTC: start,
          gameStatus: 1,
          gameStatusText: status ?? '7:00 pm ET',
          awayTeam: { teamId: 1, teamTricode: away },
          homeTeam: { teamId: 2, teamTricode: home },
        })),
      },
    ],
  },
});

const schedule: NbaSchedule = slimSchedule(
  raw([
    ['1', DAY, `${DAY}T23:00:00Z`, 'TOR', 'CHA'], // 20:00 in Brazil
    ['2', DAY, `${DAY}T23:30:00Z`, 'PHI', 'ORL'],
    ['3', DAY, '2026-12-15T03:00:00Z', 'NOP', 'LAL'], // 00:00 in Brazil: still the 14th (BT-43)
    ['4', '2026-12-15', '2026-12-15T23:00:00Z', 'BKN', 'DET'], // the next day
    ['5', '2026-12-13', '2026-12-14T01:00:00Z', 'ATL', 'PHX'], // the 13th, late
  ]),
);

const nba = (game: string, over = {}) => bet({ gameDate: DAY, placedDate: DAY, betText: game, legs: [leg({ game, sport: 'Basketball', selection: 'x' })], ...over });

describe('BT-113: every NBA game of the day', () => {
  it('a day with no bets gets the whole slate, by start time, written the way bettracker writes games', () => {
    const day = rambleDay(DAY, { bets: [], schedule });
    expect(day.nbaSchedule).toBe('ok');
    expect(day.games.map((g) => g.name)).toEqual(['Raptors @ Hornets', '76ers @ Magic', 'Pelicans @ Lakers']);
    expect(day.games.every((g) => !g.hasBet && g.bets.length === 0 && g.sport === 'NBA')).toBe(true);
    expect(day.games[0]!.key).toBe('hornets vs raptors');
  });

  it('a game with a bet and the same game from the schedule are one entry, however it was typed', () => {
    for (const typed of ['Hornets vs Raptors', 'Raptors @ Hornets', 'CHA @ TOR', 'Charlotte vs Toronto']) {
      const b = nba(typed);
      const day = rambleDay(DAY, { bets: [b], schedule });
      expect(day.games, typed).toHaveLength(3);
      const mine = day.games.filter((g) => g.bets.some((x) => x.id === b.id));
      expect(mine, typed).toHaveLength(1);
      expect(mine[0]!.hasBet).toBe(true);
      expect(day.games.filter((g) => !g.hasBet).map((g) => g.name)).toEqual(['76ers @ Magic', 'Pelicans @ Lakers']);
    }
  });

  it('games with a bet come first and keep the key their links use', () => {
    const b = nba('Lakers vs Pelicans');
    const day = rambleDay(DAY, { bets: [b], schedule });
    expect(day.games[0]).toMatchObject({ key: 'lakers vs pelicans', hasBet: true });
    expect(day.games.map((g) => g.hasBet)).toEqual([true, false, false]);
  });

  it('the schedule cannot be read: the games with a bet, and it says so; never an error', () => {
    const b = nba('Hornets vs Raptors');
    for (const s of [undefined, NO_SCHEDULE]) {
      const day = rambleDay(DAY, { bets: [b], schedule: s });
      expect(day.nbaSchedule).toBe('missing');
      expect(day.games).toHaveLength(1);
      expect(day.games[0]!.hasBet).toBe(true);
    }
  });

  it('football and other sports: only the games with a bet', () => {
    const f = bet({ gameDate: DAY, placedDate: DAY, legs: [leg({ game: 'Flamengo vs Palmeiras', sport: 'Football' })] });
    const day = rambleDay(DAY, { bets: [f], schedule });
    expect(day.games.map((g) => g.name)).toEqual(['Flamengo x Palmeiras', 'Raptors @ Hornets', '76ers @ Magic', 'Pelicans @ Lakers']);
    expect(day.games[0]!.sport).toBe('Football');
  });

  it('the 05:00 day line: a game starting before 05:00 in Brazil is on the day before', () => {
    expect(nbaGameDay('2026-12-15T07:59:00Z', '2026-12-15')).toBe('2026-12-14'); // 04:59 BRT
    expect(nbaGameDay('2026-12-15T08:00:00Z', '2026-12-14')).toBe('2026-12-15'); // 05:00 BRT
    expect(nbaGameDay('2026-12-15T03:00:00Z', '2026-12-14')).toBe('2026-12-14'); // midnight BRT
    expect(nbaGameDay('', '2026-12-14')).toBe('2026-12-14'); // time TBD: the NBA date
    expect(rambleDay('2026-12-13', { bets: [], schedule }).games.map((g) => g.name)).toEqual(['Hawks @ Suns']);
    expect(rambleDay('2026-12-15', { bets: [], schedule }).games.map((g) => g.name)).toEqual(['Nets @ Pistons']);
  });

  it('a game whose time is TBD keeps no start (the feed\'s placeholder is not a time) and goes by its NBA date', () => {
    const s = slimSchedule(raw([['9', DAY, `${DAY}T05:00:00Z`, 'TOR', 'CHA', 'TBD']]));
    expect(s.games[0]![4]).toBe('');
    expect(rambleDay(DAY, { bets: [], schedule: s }).games.map((g) => g.name)).toEqual(['Raptors @ Hornets']);
  });
});
