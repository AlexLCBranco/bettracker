// BT-192: a game in the "Tonight" list is two lines, each with its own team's marks.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { teamIndex } from '@/lib/boxScore';
import { railGames, railLines } from '@/lib/dayRail';

const DAY = '2026-12-13';
// the Sixers played yesterday; the Magic play tomorrow, and it is their 3rd game in 4 days
const games = [['1', '2026-12-12', 'PHI', 'BOS'], ['2', DAY, 'PHI', 'ORL', `${DAY}T23:30:00Z`, 'ESPN'], ['3', '2026-12-11', 'ORL', 'MIA'], ['4', '2026-12-14', 'ORL', 'ATL']];
const list = (game?: string, sport = 'Football') => railGames(DAY, game ? [bet({ gameDate: DAY, legs: [leg({ game, sport })] })] : [], { teams: [], games: games as never }, teamIndex());

describe('the lines of a game', () => {
  it('NBA: away, then "@" home, each its own marks; the TV is of the game (BT-315)', () => {
    expect(railLines(list()[0]!)).toEqual([
      { game: '2', before: '', name: '76ers', tricode: 'PHI', b2b: [2], threeInFour: null, rest: null },
      { game: '2', before: '@', name: 'Magic', tricode: 'ORL', b2b: [1], threeInFour: ['2026-12-11', DAY, '2026-12-14'], nth: 2, rest: { after: 2, before: null } },
    ]);
    expect(list()[0]!.nba!.tv).toBe('ESPN');
  });
  it('football: home, then "x" away, no marks', () => {
    const g = list('Flamengo vs Palmeiras').find((x) => x.sport === 'Football')!;
    expect(railLines(g).map((l) => [l.before, l.name, l.b2b.length])).toEqual([['', 'Flamengo', 0], ['x', 'Palmeiras', 0]]);
  });
  it('a game that names no two teams has none: its text is shown', () => {
    expect(railLines(list('Wimbledon final', 'Tennis').find((x) => x.sport === null)!)).toEqual([]);
  });
});
