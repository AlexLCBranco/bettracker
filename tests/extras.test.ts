// BT-257: the numbers behind "What happened", from saved box scores, and a number typed that the box score has otherwise.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { betCards } from '@/lib/cards';
import { boxCheck, checkText, extraLines, onAssists, ownLeg } from '@/lib/extras';
import { slimBox, type BoxScores } from '@/lib/playerBox';
import { boxesNeeded, checksOpen, keepTyped, planFacts, planResults, readFound, readNote, takeBox, unseen, withFound, type ResultNote } from '@/lib/results';
import { applyChange } from '@/lib/settle';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const [SPURS, CELTICS] = ['0022600010', '0022600426'];
const raw = (id: string) => JSON.parse(readFileSync(`tests/fixtures/box-scores/${id}.json`, 'utf8'));
const boxes: BoxScores = { [SPURS]: slimBox(raw(SPURS))!, [CELTICS]: slimBox(raw(CELTICS))! };
const schedule: NbaSchedule = { teams: [], games: [[SPURS, DAY, 'SAS', 'NYK', '', '', '93-91'], [CELTICS, DAY, 'POR', 'BOS', '', '', '104-107', 'OT']] };
const names = { teams: teamIndex() };
const ctx = (over: object = {}) => ({ schedule, ...names, notes: [] as ResultNote[], boxes, ...over });
const pick = (selection: string, on: Partial<Leg> = {}, over: Partial<Bet> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, ...on })], ...over });
const read = (b: Bet) => withFound([b], planFacts([b], ctx()))[0]!;
const lines = (b: Bet) => extraLines(read(b).legs[0]!);
const apply = (bets: Bet[], plan: { id: string; patch: object }[]) => bets.map((b) => plan.filter((p) => p.id === b.id).reduce((x, p) => applyChange(x, { id: b.id, result: x.result, cashout: x.cashout, ...p.patch } as never), b));

describe('the numbers behind it', () => {
  it('points: shots, the percentage, free throws and turnovers', () => {
    expect(lines(pick('Wembanyama 40+ pts'))).toEqual(['10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO']);
  });
  it('assists: turnovers and minutes, and the potential ones he typed', () => {
    const b = pick('Castle 6+ ass');
    expect(lines(b)).toEqual(['5 TO · 35 min']);
    expect(onAssists(b.legs[0]!)).toBe(true);
    expect(onAssists(leg({ selection: 'Castle 6+ pts', market: '' }))).toBe(false);
    const typed = read(pick('Castle 6+ ass', { facts: { pot: 13 } }));
    expect(extraLines(typed.legs[0]!)).toEqual(['5 TO · 35 min · 13 potential assists']);
    expect(extraLines({ facts: { pot: 13 } })).toEqual(['13 potential assists']);
  });
  it('rebounds: the two kinds; other stats: minutes; a sum: all of it', () => {
    expect(lines(pick('Wembanyama 10+ reb'))).toEqual(['35 min · 3 off · 10 def']);
    expect(lines(pick('Wembanyama 2+ blk'))).toEqual(['35 min']);
    expect(lines(pick('Wembanyama 50+ pra'))).toEqual(['10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO · 35 min · 3 off · 10 def']);
  });
  it('a moneyline, a spread and a total: both teams', () => {
    const both = ['Spurs 28-83 FG · 34% · 11-40 3P · 26-33 FT · 14 TO · 46 REB', 'Knicks 36-85 FG · 42% · 6-29 3P · 13-17 FT · 15 TO · 49 REB'];
    for (const b of [pick('Spurs ML', { market: 'ML' }), pick('Knicks +3.5', { market: 'Spread' }), pick('over 220.5', { market: 'Total' }), pick('Knicks over 110.5 pts')]) expect(lines(b)).toEqual(both);
  });
  it('part of the game: that part’s numbers, never the full game’s', () => {
    const q4 = lines(pick('Wembanyama 15+ pts', {}, { part: '4q' }))[0]!;
    expect(q4).toMatch(/^\d+-\d+ FG/);
    expect(q4).not.toContain('10-24');
    // his four quarters add up to the game
    const made = ['1q', '2q', '3q', '4q'].map((part) => Number(/^(\d+)-/.exec(lines(pick('Wembanyama 1+ pts', {}, { part: part as '1q' }))[0]!)![1]));
    expect(made.reduce((a, b) => a + b, 0)).toBe(10);
    expect(lines(pick('Brunson 8 more pts', {}, { part: 'more', had: 26 }))).toEqual([]);
    expect(lines(pick('Spurs ML', { market: 'ML' }, { part: '1h' }))).toEqual([]);
  });
  it('is read once, and not for a bet he undid', () => {
    const b = pick('Brunson 30+ pts', { actual: '32 pts' }, { result: 'won' });
    const done = read(b);
    expect(planFacts([done], ctx())).toEqual([]);
    // settled by hand, and it agrees: no note, and still not asked for again
    expect([planResults([b], ctx()), boxesNeeded([b], ctx()), boxesNeeded([done], ctx())]).toEqual([[], [SPURS], []]);
    const undone = { id: 'n', bets: [{ id: b.id, picks: [], stamp: '' }], undone: true } as unknown as ResultNote;
    expect(planFacts([b], ctx({ notes: [undone] }))).toEqual([]);
    // a pick with a note is still read for its numbers, and never settled again
    const note = { ...undone, undone: undefined, bets: [{ id: b.id, picks: planResults([pick('Brunson 30+ pts', {}, { id: b.id })], ctx())[0]!.bets[0]!.picks, stamp: '' }] } as ResultNote;
    expect(boxesNeeded([b], ctx({ notes: [note] }))).toEqual([SPURS]);
    expect(boxesNeeded([done], ctx({ notes: [note] }))).toEqual([]);
    // the pick changed since: nothing is kept on it
    const [f] = planFacts([b], ctx());
    expect(readFound(JSON.parse(JSON.stringify(f)))).toEqual(f);
    const other = { ...b, legs: [{ ...b.legs[0]!, selection: 'Hart 5+ pts' }] };
    expect(withFound([other], [f!])[0]).toBe(other);
  });
  it('is on the card', () => {
    expect(betCards([{ kind: 'bet', bet: read(pick('Wembanyama 40+ pts', { actual: '41 pts' })) } as never])[0]!.extras).toEqual(['10-24 FG · 42% · 2-6 3P · 19-22 FT · 4 TO']);
  });
});

describe('a number typed that the box score has otherwise', () => {
  // Brunson had 32
  const typed = (line: string, result: Bet['result'], over: Partial<Bet> = {}) => pick(`Brunson ${line} pts`, { actual: '24 pts' }, { result, ...over });
  it('is said; it changes the result on one line and not on another', () => {
    const [over, under] = [read(typed('25+', 'lost')), read(typed('20+', 'won'))];
    expect(checkText(boxCheck(ownLeg(over, 0))!)).toBe('You typed 24 pts · box score says 32 pts');
    expect(boxCheck(ownLeg(over, 0))!.result).toBe('won');
    expect(boxCheck(ownLeg(under, 0))!.result).toBeNull();
    const notes = planResults([typed('25+', 'lost'), typed('20+', 'won')], ctx());
    expect(notes.map((n) => [n.kind, n.said, n.checks?.length])).toEqual([['unread', 'Check this one', 1]]);
    expect(readNote(JSON.parse(JSON.stringify(notes[0])))).toEqual(notes[0]);
    // nothing of the bet moves until he answers, and it is listed once
    expect(notes[0]!.bets[0]!.now).toEqual(notes[0]!.bets[0]!.was);
    expect(unseen([{ ...notes[0]!, id: 'a', at: '2', checks: undefined }, { ...notes[0]!, at: '1' }])[0]!.checks).toBeDefined();
    expect(planResults([over], ctx())).toHaveLength(1);
    expect(planResults([over], ctx({ notes: planResults([over], ctx()) }))).toEqual([]);
  });
  it('nothing is said where the numbers agree, or one was never read', () => {
    expect(boxCheck(ownLeg(read(pick('Brunson 30+ pts', { actual: '32' }, { result: 'won' })), 0))).toBeNull();
    expect(boxCheck(ownLeg(typed('25+', 'lost'), 0))).toBeNull();
    expect(boxCheck(ownLeg(read(pick('Spurs ML', { market: 'ML', actual: '90-80' }, { result: 'won' })), 0))).toBeNull();
  });
  it('"Use" writes it on every bet on the pick with that number, each settled by its own line', () => {
    const all = [typed('25+', 'lost'), typed('20+', 'won'), typed('35+', 'lost'), pick('Brunson 25+ pts', { actual: '30 pts' }, { result: 'won' }), pick('Hart 25+ pts', { actual: '24 pts' }, { result: 'lost' })];
    const bets = withFound(all, planFacts(all, ctx()));
    const [note] = planResults(all, ctx());
    expect(checksOpen(note!, bets)).toHaveLength(1);
    const after = apply(bets, takeBox(bets, bets[0]!.id, 0, names));
    expect(after.map((b) => [b.result, b.legs[0]!.actual])).toEqual([['won', '32 pts'], ['won', '32 pts'], ['lost', '32 pts'], ['won', '30 pts'], ['lost', '24 pts']]);
    expect(checksOpen(note!, after)).toEqual([]);
  });
  it('"Keep" silences it on that pick, until another number is typed', () => {
    const all = [typed('25+', 'lost'), typed('20+', 'won')];
    const bets = withFound(all, planFacts(all, ctx()));
    const after = apply(bets, keepTyped(bets, bets[0]!.id, 0, names));
    expect(after.map((b) => [b.result, b.legs[0]!.actual, boxCheck(ownLeg(b, 0))])).toEqual([['lost', '24 pts', null], ['won', '24 pts', null]]);
    expect(planResults(after, ctx())).toEqual([]);
    const again = { ...after[0]!, legs: [{ ...after[0]!.legs[0]!, actual: '23 pts' }] };
    expect(boxCheck(ownLeg(again, 0))).not.toBeNull();
  });
  it('a leg of a combination settles its bet with it', () => {
    const two = pick('', {}, { type: 'combination', result: 'lost', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Brunson 25+ pts', actual: '24 pts', result: 'lost' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Wembanyama 40+ pts', actual: '41 pts', result: 'won' })] });
    const bets = withFound([two], planFacts([two], ctx()));
    expect(apply(bets, takeBox(bets, two.id, 0, names)).map((b) => [b.result, ...b.legs.map((l) => l.result)])).toEqual([['won', 'won', 'won']]);
  });
});
