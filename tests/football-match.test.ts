// BT-279: a football bet's match, found in footykit's data, and its BOARD mark.
import { expect, describe, it } from 'vitest';
import { boardMark, gameMarks, NO_SCHEDULE, teamIndex } from '@/lib/boxScore';
import { matchFinder } from '@/lib/footballMatch';
import type { FootballSnapshot } from '@/lib/mySlate';
import { bet, leg } from './helpers';

const T: [string, string, string][] = [['Coventry City', 'Coventry', 'COV'], ['Chelsea', 'Chelsea', 'CHE'], ['Internazionale', 'Inter Milan', 'INT'], ['Grêmio', 'Grêmio', 'GRE'], ['Atlético Madrid', 'Atlético', 'ATM'], ['Atlético Nacional', 'Atl. Nacional', 'NAL']];
const teams = Object.fromEntries(T.map(([name, short, abbr], i) => [String(i), { name, short, abbr }]));
const m = (id: string, t: string, h: number, a: number, tbd?: 1) => ({ id, t, h: String(h), a: String(a), ...(tbd && { tbd }) });
const snapshot: FootballSnapshot = {
  teams,
  matches: [m('77', '2026-11-21T15:00Z', 0, 1), m('78', '2026-11-24T02:30Z', 2, 3), m('79', '2026-12-01T20:00Z', 1, 4), m('80', '2026-12-01T21:00Z', 1, 5), m('81', '2027-02-01T03:00Z', 1, 3, 1), m('82', '2026-11-28T15:00Z', 1, 0)],
};
const find = matchFinder(snapshot);
const id = (game: string, day: string) => find(game, day)?.id ?? null;

describe('finding the match', () => {
  it('both teams on the game date, in any order, short, long or abbreviated, accents or not', () => {
    for (const game of ['Coventry x Chelsea', 'chelsea vs coventry city', 'COV @ CHE']) expect(id(game, '2026-11-21')).toBe('77');
    expect(find('Chelsea x Coventry', '2026-11-21')).toEqual({ id: '77', name: 'Coventry x Chelsea' });
    // a week later they meet again
    expect(id('Coventry x Chelsea', '2026-11-28')).toBe('82');
  });
  it("the app's day of a late match, and one day off either way", () => {
    for (const day of ['2026-11-23', '2026-11-22', '2026-11-24']) expect(id('Inter Milan x Gremio', day)).toBe('78');
    expect(id('Inter Milan x Gremio', '2026-11-25')).toBeNull();
    // no hour yet: the date holds
    expect(id('Chelsea x Grêmio', '2027-02-01')).toBe('81');
  });
  it('one team may be written by its first words, never both', () => {
    expect(id('Inter x Grêmio', '2026-11-23')).toBe('78');
    expect(id('Inter x Gre', '2026-11-23')).toBe('78');
    expect(id('Inte x Grêmio', '2026-11-23')).toBeNull();
    expect(id('Atlético x Chelsea', '2026-12-01')).toBe('79');
  });
  it('not sure, or not there: none', () => {
    const two = matchFinder({ teams, matches: [m('1', '2026-12-01T20:00Z', 1, 4), m('2', '2026-12-01T21:00Z', 1, 4)] });
    expect(two('Chelsea x Atlético', '2026-12-01')).toBeNull();
    for (const game of ['Coventry x Arsenal', 'Somebody x Nobody', 'Coventry', '', ' x Chelsea']) expect(id(game, '2026-11-21')).toBeNull();
    expect(id('Coventry x Chelsea', '')).toBeNull();
    expect(matchFinder(null)('Coventry x Chelsea', '2026-11-21')).toBeNull();
  });
});

describe('its BOARD', () => {
  const index = teamIndex();
  const on = (game: string, sport = 'Football') => bet({ gameDate: '2026-11-21', legs: [leg({ sport, game })] });
  const marks = (b: ReturnType<typeof on>) => gameMarks([], [b], NO_SCHEDULE, index, find).map((x) => x.mark);
  it('after SS and FM, at the address gauntlet GT-145 gives a match', () => {
    const all = gameMarks([], [on('Coventry x Chelsea')], NO_SCHEDULE, index, find);
    expect(all.map((x) => x.mark)).toEqual(['SS', 'FM', 'BOARD']);
    expect(all[2]).toMatchObject({ site: 'gameboard', url: 'https://gauntlet-home.vercel.app/?match=77', title: "Open the match's board on the whiteboard: Coventry x Chelsea" });
    // a dutch on one match: once
    expect(gameMarks([], [on('Coventry x Chelsea'), on('Chelsea x Coventry City')], NO_SCHEDULE, index, find).filter((x) => x.mark === 'BOARD')).toHaveLength(1);
  });
  it('none for a match not found, another sport, or while the data is not here', () => {
    expect(marks(on('Coventry x Arsenal'))).toEqual(['SS', 'FM']);
    expect(marks(on('Coventry x Chelsea', 'Rugby'))).toEqual([]);
    expect(gameMarks([], [on('Coventry x Chelsea')], NO_SCHEDULE, index).map((x) => x.mark)).toEqual(['SS', 'FM']);
  });
  it("a leg's own", () => {
    const of = (game: string, sport: string) => boardMark(leg({ sport, game }), '2026-11-21', NO_SCHEDULE, index, find)?.url;
    expect(of('Coventry x Chelsea', 'Football')).toBe('https://gauntlet-home.vercel.app/?match=77');
    expect(of('Coventry x Arsenal', 'Football')).toBeUndefined();
    expect(of('Coventry x Chelsea', 'NBA')).toBeUndefined();
  });
});
