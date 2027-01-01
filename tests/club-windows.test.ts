// BT-347: a football club's place and three squares: the window before a match, the match, the window after.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clubLines, LEAGUE_COLOR, windowAfter, windowBefore, windowStart } from '@/lib/clubWindows';
import { competitionText } from '@/lib/footballRound';
import type { FootballSnapshot, SnapshotMatch } from '@/lib/mySlate';

// a day of another year is shown with its year: the clock stays in the year of these matches
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') }));
afterAll(() => void vi.useRealTimers());

const T: [string, string][] = [['Aston Villa', 'AVL'], ['Liverpool', 'LIV'], ['Leeds', 'LEE'], ['PSG', 'PSG'], ['Lyon', 'LYON'], ['Bristol Rovers', 'BRR']];
const teams = Object.fromEntries(T.map(([name, abbr], i) => [String(i), { name, short: name, abbr }]));
const comps = { 'eng.1': { name: 'Premier League', code: 'PL', kind: 'league' }, 'uefa.champions': { name: 'Champions League', code: 'UCL', kind: 'continental' }, 'eng.fa': { name: 'FA Cup', code: 'FAC', kind: 'cup' } };
const row = (team: number, rank: number, p = 10) => ({ team: String(team), rank, p });
const m = (id: string, t: string, h: number, a: number, c = 'eng.1', more: Partial<SnapshotMatch> = {}): SnapshotMatch => ({ id, t, h: String(h), a: String(a), c, st: 'pre', ...more });
// Sunday 13 December 2026
const now = m('n', '2026-12-13T16:30Z', 0, 1);
const snap = (matches: SnapshotMatch[], over: Partial<FootballSnapshot> = {}): FootballSnapshot => ({ teams, comps, clubs: [0, 1, 2, 3].map((i) => ({ id: String(i) })), tables: { 'eng.1': [{ rows: [row(1, 1), row(0, 4), row(2, 12)] }] }, matches: [m('first', '2026-08-15T14:00Z', 0, 1), now, ...matches, m('last', '2027-05-22T14:00Z', 1, 0)], ...over });
const lines = (matches: SnapshotMatch[], over?: Partial<FootballSnapshot>) => clubLines('Aston Villa x Liverpool', now, snap(matches, over))!;

describe('the windows', () => {
  it('midweek is Tuesday to Thursday, the weekend Friday to Monday', () => {
    expect(['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'].map(windowStart)).toEqual(['2026-12-04', '2026-12-08', '2026-12-08', '2026-12-11', '2026-12-11', '2026-12-11', '2026-12-11', '2026-12-15']);
    expect([windowBefore('2026-12-11'), windowAfter('2026-12-11'), windowBefore('2026-12-15'), windowAfter('2026-12-15')]).toEqual(['2026-12-08', '2026-12-15', '2026-12-11', '2026-12-18']);
  });
});

describe("a club's line", () => {
  it('its place, the cup away before with its result, the league at home after, this match by its competition', () => {
    const [villa, liverpool] = lines([m('b', '2026-12-09T20:00Z', 3, 0, 'uefa.champions', { st: 'post', hs: 1, as: 2, r: 'League Phase' }), m('c', '2026-12-16T20:00Z', 0, 2)]);
    expect(villa!.place).toEqual({ text: '4th', title: 'Aston Villa: 4th in the Premier League table now' });
    expect(villa!.squares.map((q) => [q!.text, q!.color, q!.result])).toEqual([['@PSG', '#f4f4f4', 'won'], ['PL', LEAGUE_COLOR, null], ['LEE', LEAGUE_COLOR, null]]);
    expect(villa!.squares[0]!.lines).toEqual(['Champions League · League phase', 'PSG 1–2 Aston Villa', 'Wed 9 Dec · 20:00']); // the tests' clock is UTC
    expect(villa!.squares[0]!.url).toContain('sofascore.com+PSG+Aston+Villa+Dec+9+2026');
    // Liverpool plays in neither
    expect(liverpool!.place!.text).toBe('1st');
    expect([0, 2].map((i) => [liverpool!.squares[i]!.text, liverpool!.squares[i]!.color, liverpool!.squares[i]!.url])).toEqual([['', null, ''], ['', null, '']]);
    expect(liverpool!.squares[0]!.lines).toEqual(['No match: midweek, Tue 8 Dec to Thu 10 Dec']);
  });
  it('drawn and lost, from its own side; one still to play or called off has no result', () => {
    const before = (more: Partial<SnapshotMatch>) => lines([m('b', '2026-12-09T20:00Z', 3, 0, 'eng.fa', more)])[0]!.squares[0]!;
    expect(before({ st: 'post', hs: 1, as: 1 }).result).toBe('drawn');
    expect(before({ st: 'post', hs: 1, as: 0 }).result).toBe('lost');
    expect(before({}).result).toBeNull();
    expect(before({ st: 'ppd' }).text).toBe('');
  });
  it('two matches in a window: the nearest one, and "+1" in the pop-up', () => {
    const [villa] = lines([m('a', '2026-12-08T20:00Z', 0, 2), m('b', '2026-12-10T20:00Z', 3, 0), m('c', '2026-12-15T20:00Z', 4, 0), m('d', '2026-12-17T20:00Z', 0, 2)]);
    expect([villa!.squares[0]!.text, villa!.squares[2]!.text]).toEqual(['@PSG', '@LYO']);
    expect(villa!.squares[0]!.lines.at(-1)).toBe('+1 in the same window: v Leeds, Tue 8 Dec');
    expect(villa!.squares[2]!.lines.at(-1)).toBe('+1 in the same window: v Leeds, Thu 17 Dec');
  });
  it('a club footykit does not follow: only what is there, never "no match"; nothing at all: no line', () => {
    const cup = m('n2', '2026-12-13T16:30Z', 0, 5, 'eng.fa');
    const other = (more: SnapshotMatch[]) => clubLines('Bristol Rovers x Aston Villa', cup, snap([cup, ...more]))!;
    expect(other([])[0]).toBeNull();
    expect(other([])[1]!.squares[1]!.text).toBe('FAC');
    expect(other([m('x', '2026-12-16T20:00Z', 5, 2, 'eng.fa')])[0]).toMatchObject({ place: null, squares: [null, { text: 'FAC' }, { text: 'LEE' }] });
  });
  it('no place before the season; no code for the competition: the line stays as it was', () => {
    expect(lines([], { tables: { 'eng.1': [{ rows: [row(0, 1, 0), row(1, 2, 0)] }] } })[0]!.place).toBeNull();
    expect(clubLines('Aston Villa x Liverpool', now, { teams, matches: [now] })).toBeNull();
  });
});

describe('the round', () => {
  it("a league's from its schedule, a postponed match in the round it was missing from; a tie by its leg", () => {
    const four = [0, 1, 2, 3];
    const pairs = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
    // the second game of round 1 is played last
    const games = pairs.map(([h, a], i) => m(`g${i}`, i === 1 ? '2026-10-01T15:00Z' : `2026-09-0${i + 1}T15:00Z`, h!, a!));
    const s: FootballSnapshot = { teams, comps, matches: games, tables: { 'eng.1': [{ rows: four.map((t) => row(t, t + 1)) }] } };
    expect([0, 1, 2, 5].map((i) => competitionText(s, games[i]!))).toEqual(['Premier League · Round 1', 'Premier League · Round 1', 'Premier League · Round 2', 'Premier League · Round 3']);
    expect(competitionText(s, m('t', '2026-12-01T20:00Z', 0, 3, 'uefa.champions', { r: 'Semifinals', leg: 1 }))).toBe('Champions League · Semi-final, 1st leg');
  });
});
