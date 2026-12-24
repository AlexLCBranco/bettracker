// BT-191: football in the "Tonight" list is footykit's My Slate and the games with a bet; a sport can be hidden.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { teamIndex } from '@/lib/boxScore';
import { railGames, shownGames } from '@/lib/dayRail';
import { isSnapshot, readPicks, slateMatches, type FootballSnapshot } from '@/lib/mySlate';
import type { Bet } from '@/lib/types';

const DAY = '2026-12-13';
const team = (n: number) => ({ name: `Club ${n} Futebol`, short: `Club ${n} `, abbr: `C${n}X` });
const snapshot: FootballSnapshot = {
  teams: Object.fromEntries(Array.from({ length: 24 }, (_, i) => [String(i), team(i)])),
  // 12 matches, one an hour from 12:00 in Brazil
  matches: Array.from({ length: 12 }, (_, i) => ({ id: `90000${i}`, t: `${DAY}T${15 + (i % 8)}:00Z`, h: String(2 * i), a: String(2 * i + 1) })),
};
const schedule = { teams: [], games: [['1', DAY, 'PHI', 'ORL', `${DAY}T23:30:00Z`]] as never };
const on = (game: string, over: Partial<Bet> = {}) => bet({ placedDate: DAY, gameDate: DAY, legs: [leg({ game, sport: 'Football' })], ...over });
const picks = ['900001', '900004'];
const list = (bets: Bet[], starred = picks) => railGames(DAY, bets, schedule, teamIndex(), undefined, slateMatches(snapshot, starred, DAY));
const football = (bets: Bet[], starred?: string[]) => list(bets, starred).filter((g) => g.sport === 'Football');

describe('the football listed', () => {
  it('12 games, 2 on My Slate: 2, by start, "Home x Away"', () => {
    expect(football([]).map((g) => [g.name, g.start.slice(11, 16), g.bets])).toEqual([['Club 2 x Club 3', '16:00', 0], ['Club 8 x Club 9', '19:00', 0]]);
    expect(football([], [])).toEqual([]);
  });
  it('one more with a bet: 3', () => expect(football([on('Club 20 x Club 21')]).map((g) => g.name)).toContain('Club 20 x Club 21'));
  it('a bet on a starred match is that match, however its teams were typed', () => {
    for (const typed of ['Club 2 x Club 3', 'club 3 vs club 2', 'Club 2 Futebol x Clube Três', 'C2X x C3X']) {
      const games = football([on(typed)]);
      expect(games.map((g) => g.bets), typed).toEqual([1, 0]);
      expect(games[0]!.start.slice(11, 16)).toBe('16:00');
    }
    expect(football([bet({ gameDate: DAY, legs: [leg({ game: 'Club 2 x Club 3', sport: '' })] })])).toHaveLength(2);
  });
});

describe('hiding a sport', () => {
  it('takes away its games with no bet only, and counts them', () => {
    const { games, chips } = shownGames(list([on('Club 20 x Club 21')]), ['Football']);
    expect(games.map((g) => g.name)).toEqual(['76ers @ Magic', 'Club 20 x Club 21']);
    expect(chips).toEqual([{ sport: 'NBA', on: true, hidden: 0 }, { sport: 'Football', on: false, hidden: 2 }]);
  });
  it('no chip for a sport with no game', () => expect(shownGames(list([], []), []).chips.map((c) => c.sport)).toEqual(['NBA']));
});

describe('reading footykit', () => {
  it('the stars, or none', () => {
    expect(readPicks('["900001"]')).toEqual(['900001']);
    for (const t of [null, '', '{', '{"a":1}']) expect(readPicks(t)).toEqual([]);
    expect([isSnapshot(snapshot), isSnapshot(null), isSnapshot({ matches: [] })]).toEqual([true, false, false]);
  });
  it("a day ends at 05:00; an undecided hour keeps its date and has no time", () => {
    const one = (m: object) => ({ ...snapshot, matches: [{ id: '900001', h: '0', a: '1', ...m }] }) as FootballSnapshot;
    expect(slateMatches(one({ t: '2026-12-14T03:00Z' }), picks, DAY)).toHaveLength(1);
    expect(slateMatches(one({ t: `${DAY}T05:00Z`, tbd: 1 }), picks, DAY)).toMatchObject([{ start: '' }]);
  });
});
