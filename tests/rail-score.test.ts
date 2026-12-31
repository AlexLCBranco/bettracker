// BT-345: the final scores in the panel's list of games.
import { describe, expect, it } from 'vitest';
import { bet, leg } from './helpers';
import { teamIndex } from '@/lib/boxScore';
import { railGames } from '@/lib/dayRail';
import { matchFinder } from '@/lib/footballMatch';
import { slateMatches, type FootballSnapshot } from '@/lib/mySlate';
import { finalScores } from '@/lib/railScore';
import type { GameLink } from '@/lib/gameLinks';

const DAY = '2026-12-13';
const schedule = { teams: [], games: [['1', DAY, 'NOP', 'TOR', `${DAY}T23:30:00Z`, '', '110-118', 'OT'], ['2', DAY, 'CLE', 'BOS', `${DAY}T23:30:00Z`]] } as never;
const teams = Object.fromEntries([['Arsenal', 'ARS'], ['Chelsea', 'CHE'], ['Inter Milan', 'INT'], ['Lazio', 'LAZ']].map(([n, abbr], i) => [String(i), { name: n!, short: n!, abbr: abbr! }]));
const m = (id: string, h: number, a: number, more: object) => ({ id, t: `${DAY}T18:00Z`, h: String(h), a: String(a), ...more });
const scores = (matches: FootballSnapshot['matches'], games: string[] = [], starred: string[] = [], links: GameLink[] = []) => {
  const snapshot = { teams, matches };
  const bets = games.map((game) => bet({ gameDate: DAY, legs: [leg({ game, sport: 'Football' })] }));
  const list = railGames(DAY, bets, schedule, teamIndex(), undefined, slateMatches(snapshot, starred, DAY));
  const found = finalScores(list, DAY, { bets, schedule, snapshot, find: matchFinder(snapshot), links });
  return Object.fromEntries(list.flatMap((g) => (found.has(g.key) ? [[g.name, found.get(g.key)!]] : [])));
};

describe('final scores', () => {
  it('an NBA game played, by its two lines, linked to Hoops Junkie; one not played has none', () => {
    expect(scores([])).toEqual({ 'Pelicans @ Raptors': { points: [110, 118], winner: 1, url: `https://hoopsjunkie.io/games/${DAY}/nop-vs-tor`, title: 'Final: Pelicans 110, Raptors 118 (OT) · open it on Hoops Junkie' } });
  });
  it('a football bet typed away team first keeps its own order; the link is the pasted one, else the first on Sofascore', () => {
    const played = [m('9', 0, 1, { st: 'post', hs: 3, as: 1 })];
    const s = scores(played, ['Chelsea x Arsenal'])['Chelsea x Arsenal']!;
    expect([s.points, s.winner]).toEqual([[1, 3], 1]);
    expect(s.url).toContain('sofascore.com+Chelsea+Arsenal+Dec+13+2026');
    const url = 'https://www.sofascore.com/x';
    expect(scores(played, ['Chelsea x Arsenal'], [], [{ game: 'chelsea x arsenal', date: DAY, site: 'sofascore', url }])['Chelsea x Arsenal']!.url).toBe(url);
  });
  it('a starred match with no bet, a draw, and one decided on penalties', () => {
    expect(scores([m('9', 0, 1, { st: 'post', hs: 0, as: 0 })], [], ['9'])['Arsenal x Chelsea']).toMatchObject({ points: [0, 0], winner: null });
    expect(scores([m('9', 0, 1, { st: 'post', hs: 1, as: 1, hp: 3, ap: 4 })], [], ['9'])['Arsenal x Chelsea']).toMatchObject({ points: [1, 1], winner: 1, title: 'Final: Arsenal 1, Chelsea 1 (3–4 on penalties) · open it on Sofascore' });
  });
  it('being played, called off, or not in the data: none', () => {
    for (const st of ['in', 'pre', 'ppd', 'abd']) expect(scores([m('9', 0, 1, { st, hs: 1, as: 0 })], ['Arsenal x Chelsea'])['Arsenal x Chelsea']).toBeUndefined();
    expect(scores([], ['Arsenal x Chelsea'])['Arsenal x Chelsea']).toBeUndefined();
  });
});
