// BT-247: a player's number from a saved ESPN box score (tests/fixtures/box-scores: Spurs @ Knicks of 25 December, and Blazers @
// Celtics, which went to overtime): whole game, by quarter, and what is left to him.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { playersNamed, slimBox, type BoxScores } from '@/lib/playerBox';
import { asksRoster, boxesNeeded, planResults, readNote, seenNote, unseen, type ResultNote } from '@/lib/results';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const [SPURS, CELTICS] = ['0022600010', '0022600426'];
const raw = (id: string) => JSON.parse(readFileSync(`tests/fixtures/box-scores/${id}.json`, 'utf8'));
const boxes: BoxScores = { [SPURS]: slimBox(raw(SPURS))!, [CELTICS]: slimBox(raw(CELTICS))! };
const schedule: NbaSchedule = { teams: [], games: [[SPURS, DAY, 'SAS', 'NYK', '', '', '93-91'], [CELTICS, DAY, 'POR', 'BOS', '', '', '104-107', 'OT'], ['0022600099', DAY, 'DEN', 'GSW']] };
const ctx = (over: object = {}) => ({ schedule, teams: teamIndex(), notes: [] as ResultNote[], boxes, ...over });
const pick = (selection: string, on: Partial<Leg> = {}, over: Partial<Bet> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, ...on })], ...over });
/** What the notice says of one pick: "Settled: Won" and its line. */
const said = (b: Bet, over: object = {}) => {
  const [n] = planResults([b], ctx(over));
  return n ? [n.said, n.lines[0]!.replace(/^.* → /, ''), n.bets[0]!.now?.legs[0]?.actual ?? ''] : null;
};
const OT = { game: 'Blazers @ Celtics' };

describe('the box score (BT-247)', () => {
  it('counts the quarters from the plays, and drops a stat whose plays do not add up', () => {
    const player = (id: string, name: string) => boxes[id]!.players.find((p) => p.name === name)!;
    expect(player(SPURS, 'Victor Wembanyama')).toMatchObject({ game: [41, 13, 0, 2, 2, 4, 2], periods: [[10, 7, 6, 18], [1, 4, 4, 4], [0, 0, 0, 0], [0, 0, 1, 1], [1, 0, 1, 0], [1, 1, 1, 1], [0, 1, 0, 1]] });
    expect(player(CELTICS, 'Toumani Camara').periods[4]).toBeNull();
    expect(player(CELTICS, 'Toumani Camara').periods[0]).toEqual([10, 5, 3, 4, 3]);
    expect(player(SPURS, 'Harrison Barnes').game).toBeNull();
    // out injured: not in the box score, but a name that can be meant
    expect(player(SPURS, "De'Aaron Fox").game).toBeNull();
  });
  it('is none while the game is on', () => {
    const live = raw(SPURS);
    live.header.competitions[0].status.type.completed = false;
    expect(slimBox(live)).toBeNull();
    expect(slimBox({})).toBeNull();
  });
  it('finds a player however he is typed, and says all it can be', () => {
    const named = (id: string, ...names: string[]) => playersNamed(boxes[id]!.players, names).map((p) => p.name);
    for (const n of ['towns', 'karl-anthony towns', 'karl anthony', 'kat', 'k. towns', 'KAT']) expect(named(SPURS, n)).toEqual(['Karl-Anthony Towns']);
    expect(named(SPURS, 'fox')).toEqual(["De'Aaron Fox"]);
    expect(named(SPURS, 'wemby')).toEqual([]);
    expect(named(SPURS, 'wemby', 'wembanyama')).toEqual(['Victor Wembanyama']);
    expect(named(SPURS, 'jordan')).toEqual(['Jordan McLaughlin', 'Jordan Clarkson']);
    expect(named(CELTICS, 'williams')).toEqual(['Robert Williams III', 'Amari Williams']);
    expect(named(CELTICS, 'robert williams')).toEqual(['Robert Williams III']);
    expect(named(SPURS, 'j')).toEqual([]);
  });
});

describe('a player’s number comes in (BT-247)', () => {
  it('fills and settles points, assists, rebounds, the other stats and sums', () => {
    expect(said(pick('Wembanyama 40+ pts'))).toEqual(['Settled: Won', '41 pts', '41 pts']);
    expect(said(pick('Brunson 6 ass'))).toEqual(['Settled: Lost', '5 ass', '5 ass']);
    expect(said(pick('Towns over 10.5', { market: 'Rebounds' }))).toEqual(['Settled: Won', '11 reb', '11 reb']);
    expect(said(pick('Hart under 9.5 reb'))).toEqual(['Settled: Lost', '10 reb', '10 reb']);
    expect(said(pick('Alvarado 3+ stl'))![0]).toBe('Settled: Won');
    expect(said(pick('Vassell 4+ 3pm'))).toEqual(['Settled: Lost', '3 3pm', '3 3pm']);
    expect(said(pick('Brunson 44+ pra'))).toEqual(['Settled: Won', '44 pts+reb+ass', '44 pts+reb+ass']);
    // exactly on a whole line that must be beaten
    expect(said(pick('Hart over 10 reb'))![0]).toBe('Settled: Void');
  });
  it('settles a leg of a combination with the moneyline beside it, in one line of the notice', () => {
    const b = pick('', {}, { type: 'combination', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: 'ML', selection: 'Spurs ML' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Brunson 30+ pts' })] });
    const notes = planResults([b], ctx());
    expect(notes.map((n) => [n.said, n.lines])).toEqual([['Settled: Won', ['Spurs ML → 93-91 · won by 2', 'Brunson 30+ pts → 32 pts']]]);
    // without the box score the moneyline still comes in, and the player later
    expect(planResults([b], ctx({ boxes: undefined }))[0]!.lines).toEqual(['Spurs ML → 93-91 · won by 2']);
  });
  it('a pick that names no game or sport is found by the rosters (BT-361)', () => {
    const b = pick('Wembanyama 40+ pts', { game: '', sport: '' });
    expect(asksRoster([b], ctx())).toBe(true);
    expect(asksRoster([pick('Wembanyama 40+ pts')], ctx())).toBe(false);
    expect(said(b)).toBeNull();
    expect(said(b, { roster: [{ name: 'Victor Wembanyama', team: 'SAS' }] })).toEqual(['Settled: Won', '41 pts', '41 pts']);
  });
  it('every bet on the pick gets it, whatever its line', () => {
    expect(planResults([pick('Brunson 30+ pts'), pick('Brunson 35+ pts')], ctx()).map((n) => n.said)).toEqual(['Settled: Won', 'Settled: Lost']);
  });
  it('corrects a bet marked the other way, but never against a number he typed', () => {
    expect(said(pick('Brunson 30+ pts', {}, { result: 'lost' }))![0]).toBe('Corrected: Lost → Won');
    expect(said(pick('Brunson 30+ pts', { actual: '32' }, { result: 'won' }))).toBeNull();
    expect(said(pick('Brunson 30+ pts', { actual: '29 pts' }, { result: 'lost' }))).toEqual(['Check this one', 'You typed 29 pts · box score says 32 pts', '']);
  });
  it('a bet on part of the game takes the part’s number', () => {
    expect(said(pick('Wembanyama 15+ pts', {}, { part: '4q' }))).toEqual(['Settled: Won', '18 pts in the 4Q', '18 pts']);
    expect(said(pick('Brunson 20 pts', {}, { part: '2h', had: 12 }))).toEqual(['Settled: Won', '20 pts in the 2H', '20 pts']);
    expect(said(pick('Brunson 13+ pts', {}, { part: '1h' }))).toEqual(['Settled: Lost', '12 pts in the 1H', '12 pts']);
    // "26 coming in": the rest of the game is known without the quarters
    expect(said(pick('Brunson 8 more pts', {}, { part: 'more', had: 26 }))).toEqual(['Settled: Lost', '6 pts after the bet, 32 in the game', '32 total']);
    expect(said(pick('White 9+ pts', OT, { part: 'ot' }))![0]).toBe('Settled: Won');
  });
  it('a part it cannot be sure of is left to him', () => {
    expect(said(pick('Camara 1+ blk', OT, { part: '3q' }))).toEqual(['Left to you', 'could not read: no sure number for the 3Q', '']);
    // Tatum scored in overtime, Walsh did not
    expect(said(pick('Tatum 15+ pts', OT, { part: '2h' }))![1]).toContain('overtime');
    expect(said(pick('Walsh 7+ pts', OT, { part: '2h' }))![0]).toBe('Settled: Won');
    expect(said(pick('Brunson 13+ pts 4q'))![1]).toContain('another part of the game');
    expect(said(pick('Brunson 8 more pts', {}, { part: 'more' }))).toBeNull();
  });
  it('says the ones it could not read, and changes nothing', () => {
    for (const [text, why] of [['Wembx 40+ pts', 'no such name'], ['Jordan 10+ pts', 'Jordan McLaughlin or Jordan Clarkson'], ['Fox 20+ pts', 'did not play'], ['Brunson 30+ pts & Hart 10+ reb', 'more than one line'], ['Brunson 30+ pts & Knicks ML', 'more than one line'], ['Brunson 5+ fouls', 'stat']])
      expect(said(pick(text!))).toEqual(['Left to you', expect.stringContaining(why!), '']);
    const [n] = planResults([pick('Wembx 40+ pts')], ctx());
    expect(n!.kind).toBe('unread');
    expect(readNote(JSON.parse(JSON.stringify(n)))).toEqual(n);
    expect(unseen([n!])).toHaveLength(1);
  });
  it('names he joined are one player, and joining one has the bet read again', () => {
    const b = pick('Wembx 40+ pts');
    const notes = planResults([b], ctx()).map(seenNote);
    expect(planResults([b], ctx({ notes }))).toEqual([]);
    expect(boxesNeeded([b], ctx({ notes }))).toEqual([]);
    const sameNames = { 'nba|wembx': 'nba|wembanyama' };
    expect(boxesNeeded([b], ctx({ notes, sameNames }))).toEqual([SPURS]);
    expect(said(b, { notes, sameNames })).toEqual(['Settled: Won', '41 pts', '41 pts']);
    // once read, a name joined later does not have it read again
    const read = planResults([pick('Wembanyama 40+ pts', {}, { id: b.id })], ctx());
    expect(planResults([pick('Wembanyama 40+ pts', {}, { id: b.id, result: 'lost' })], ctx({ notes: read, sameNames }))).toEqual([]);
  });
  it('a pick that names no game: his team’s, else the one game of the day he is in', () => {
    expect(said(pick('Brunson 30+ pts', { game: '' }), { schedule: { ...schedule, games: schedule.games.slice(0, 2) } })![0]).toBe('Settled: Won');
    const past = bet({ gameDate: '2026-12-01', legs: [leg({ sport: 'NBA', game: 'Knicks @ Bulls', selection: 'Brunson 20+ pts' })] });
    const other = bet({ gameDate: '2026-12-03', legs: [leg({ sport: 'NBA', game: 'Knicks @ Magic', selection: 'Brunson 20+ pts' })] });
    expect(boxesNeeded([past, other, pick('Brunson 30+ pts', { game: '' })], ctx())).toEqual([SPURS]);
    // one game of that day has no score yet: not found is not an answer
    expect(said(pick('Jokic 30+ pts', { game: '' }))).toBeNull();
  });
});

describe('which box scores are asked for (BT-247)', () => {
  it('only the ones a bet waits for', () => {
    expect(boxesNeeded([pick('Brunson 30+ pts'), pick('Tatum 30+ pts', OT), pick('Jokic 30+ pts', { game: 'Nuggets @ Warriors' })], ctx())).toEqual([SPURS, CELTICS]);
    // a team's bet and a game's total have both teams' numbers under them (BT-257)
    for (const b of [pick('Spurs ML', { market: 'ML' }), pick('Spurs -3.5', { market: 'Spread' }), pick('over 220.5 pts'), pick('Knicks over 110 pts')]) expect(boxesNeeded([b], ctx())).toEqual([SPURS]);
    expect(boxesNeeded([pick('Spurs ML', { market: 'ML' }, { part: '1h' }), pick('Brunson 30+ pts', { sport: 'Football' }), pick('Brunson 30+ pts', {}, { gameDate: '2026-12-20', placedDate: '2026-12-20' })], ctx())).toEqual([]);
  });
  it('a bet he settled with its number is checked for a week only', () => {
    const own = pick('Brunson 30+ pts', { actual: '32 pts' }, { result: 'won' });
    expect(boxesNeeded([own], ctx())).toEqual([SPURS]);
    const later = { ...schedule, games: [...schedule.games, ['0022600200', '2027-01-05', 'DEN', 'GSW', '', '', '100-90']] as NbaSchedule['games'] };
    expect(boxesNeeded([own], ctx({ schedule: later }))).toEqual([]);
    expect(boxesNeeded([pick('Brunson 30+ pts')], ctx({ schedule: later }))).toEqual([SPURS]);
  });
});
