// BT-276: a nickname is read as the player it is; one the app does not know is taught once, and every bet with it is read.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { nicknameOf } from '@/lib/nicknames';
import { playersNamed, slimBox, type BoxPlayer, type BoxScores } from '@/lib/playerBox';
import { boxesNeeded, planResults, seenNote, unplaced, unseen, type ResultNote } from '@/lib/results';
import { joinChanges, withChanges } from '@/lib/sameNames';
import { whoDirectory } from '@/lib/who';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const SPURS = '0022600010';
const boxes: BoxScores = { [SPURS]: slimBox(JSON.parse(readFileSync(`tests/fixtures/box-scores/${SPURS}.json`, 'utf8')))! };
const schedule: NbaSchedule = { teams: [], games: [[SPURS, DAY, 'SAS', 'NYK', '', '', '93-91']] };
const ctx = (over: object = {}) => ({ schedule, teams: teamIndex(), notes: [] as ResultNote[], boxes, ...over });
const pick = (selection: string, over: Partial<Bet> = {}, on: Partial<Leg> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, ...on })], ...over });

describe('nicknames (BT-276)', () => {
  it('finds the player, however it is written', () => {
    for (const n of ['Wemby', 'wemby', 'WEMBY']) expect(nicknameOf(n)).toBe('wembanyama');
    expect(nicknameOf('J-Dub')).toBe('jalen williams');
    expect(nicknameOf('Jokić')).toBe('nikola jokic');
    expect(nicknameOf('Brunson')).toBeNull();
    expect(nicknameOf('constructor')).toBeNull();
  });
  it('"Wemby 40+ pts" settles like "Wembanyama 40+ pts"', () => {
    const [n] = planResults([pick('Wemby 40+ pts')], ctx());
    expect([n!.said, n!.lines]).toEqual(['Settled: Won', ['Wemby 40+ pts → 41 pts']]);
  });
  it('one left before the app knew the nickname is read again', () => {
    const b = pick('Wemby 40+ pts');
    const old = [{ ...planResults([pick('Wembx 40+ pts', { id: b.id })], ctx())[0]!, bets: [{ id: b.id, picks: [`?${SPURS}|wemby|pts|full|wemby`], stamp: b.updatedAt }] }].map(seenNote);
    expect(boxesNeeded([b], ctx({ notes: old }))).toEqual([SPURS]);
    expect(planResults([b], ctx({ notes: old }))[0]!.said).toBe('Settled: Won');
  });
  it('still asks when two players can be meant', () => {
    const two = { ...boxes[SPURS]!, players: [...boxes[SPURS]!.players, { ...boxes[SPURS]!.players.find((p) => p.name === 'Victor Wembanyama')!, name: 'Oscar Wembanyama' }] };
    const [n] = planResults([pick('Wemby 40+ pts')], ctx({ boxes: { [SPURS]: two } }));
    expect(n!.said).toBe('Left to you');
    expect(n!.lines[0]).toContain('Victor Wembanyama or Oscar Wembanyama');
  });
  it('is never a namesake’s: Ant is not Justin Edwards', () => {
    const p = (name: string): BoxPlayer => ({ name, game: [1, 1, 1, 1, 1, 1, 1], periods: [] });
    expect(playersNamed([p('Justin Edwards')], ['ant', nicknameOf('ant')!])).toEqual([]);
    expect(playersNamed([p('Justin Edwards'), p('Anthony Edwards')], ['ant', nicknameOf('ant')!]).map((x) => x.name)).toEqual(['Anthony Edwards']);
  });
});

describe('a name taught (BT-276)', () => {
  const bets = [pick('Vicky 40+ pts'), pick('Vicky 40+ pts'), pick('Vicky 45+ pts')];
  const notes = planResults(bets, ctx());
  const sameNames = withChanges({}, joinChanges({}, 'nba|vicky', 'nba|victor wembanyama'));
  it('the note says who it could not find, and in which game', () => {
    expect(notes.map((n) => n.said)).toEqual(['Left to you', 'Left to you', 'Left to you']);
    expect(unplaced(notes[0]!, bets, ctx({ notes }))).toEqual([{ id: 'nba|vicky', name: 'Vicky', line: notes[0]!.lines[0], games: [SPURS] }]);
    expect(unplaced(notes[0]!, bets, ctx({ notes, sameNames }))).toEqual([]);
    // two players it can be, or one who did not play: not a name the app does not know
    const other = pick('Jordan 10+ pts');
    expect(unplaced(planResults([other], ctx())[0]!, [other], ctx())).toEqual([]);
  });
  it('reads every bet with it in one go, and the old lines go', () => {
    const after = planResults(bets, ctx({ notes, sameNames }));
    expect(after.map((n) => n.said)).toEqual(['Settled: Won', 'Settled: Won', 'Settled: Lost']);
    expect(unseen([...notes, ...after]).map((n) => n.kind)).toEqual(['settled', 'settled', 'settled']);
    expect(unseen(notes)).toHaveLength(3);
  });
  it('a line about another name in the same bet stays', () => {
    const both = pick('', { type: 'combination', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Vicky 40+ pts' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Brunsy 30+ pts' })] });
    const was = planResults([both], ctx());
    expect(was[0]!.lines).toHaveLength(2);
    const all = [...was, ...planResults([both], ctx({ notes: was, sameNames }))];
    expect(unseen(all).find((n) => n.kind === 'unread')!.lines).toEqual(['Brunsy 30+ pts → could not read: no such name in the box score']);
  });
  it('is said with capitals in "Players & teams"', () => {
    const who = whoDirectory(bets, { teams: teamIndex(), same: sameNames, names: new Map() } as never);
    expect(who.get('nba|victor wembanyama')?.name).toBe('Victor Wembanyama');
  });
});
