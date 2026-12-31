// BT-343: a number that was true when the bet was placed, and that the scorer corrected later.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferLeg } from '@/lib/actuals';
import { badMarks, badOf, judged, markChanged, markWrong } from '@/lib/badInfo';
import { badReport, behindBad } from '@/lib/badReport';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { boxCheck, checkText, ownLeg } from '@/lib/extras';
import { keepFacts, readFacts } from '@/lib/facts';
import { gotText, hadText } from '@/lib/had';
import { correctedNow, openHad } from '@/lib/hadCheck';
import { slimBox, type BoxScore } from '@/lib/playerBox';
import { gamesToCheck, keepTyped, planFixes, planHad, planResults, readFound, takeBox, withFound, type ResultsContext } from '@/lib/results';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const GAME = '0022600010';
const raw = () => JSON.parse(readFileSync(`tests/fixtures/box-scores/${GAME}.json`, 'utf8'));
/** Wembanyama's points: 10, 7, 6 and 18. `by`: the 1Q's corrected by so many. */
const corrected = (box: BoxScore, by: number): BoxScore => ({ ...box, players: box.players.map((p) => (/Wembanyama/.test(p.name) ? { ...p, game: p.game!.map((n, i) => (i ? n : n + by)), periods: p.periods.map((q, i) => (i || !q ? q : q.map((n, k) => (k ? n : n + by)))) } : p)) });
const final = slimBox(raw())!;
function live(): BoxScore {
  const s = raw();
  s.header.competitions[0].status = { type: { completed: false, state: 'in', name: 'STATUS_END_PERIOD' }, period: 3 };
  return slimBox(s, true)!;
}
const on: NbaSchedule = { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`]] };
const over: NbaSchedule = { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', '', '', '93-91']] };
const ctx = (schedule: NbaSchedule, box?: BoxScore): ResultsContext => ({ schedule, teams: teamIndex(), notes: [], ...(box ? { boxes: { [GAME]: box } } : {}) });
const NOW = Date.parse(`${DAY}T20:00:00Z`);
const names = { teams: teamIndex() };
const agreed = { had: { typed: 23, box: 23, at: 3 } };
const input = (over: Partial<Bet> = {}, l: Partial<Leg> = {}) => bet({ id: 'b', betText: '', situation: 'live', gameDate: DAY, placedDate: DAY, part: '4q', had: 23, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Wembanyama 18 pts', facts: agreed, ...l })], ...over });
const look = (b: Bet, by: number) => withFound([b], correctedNow(openHad([b], ctx(on), NOW), { [GAME]: corrected(live(), by) }))[0]!;

describe('while the game is on', () => {
  it('stored number equal, then another: stat changed, and what it needs moves', () => {
    const b = look(input(), -1);
    expect(b.had).toBe(22);
    expect(badOf(b)).toBe('changed');
    expect(badMarks([b])).toEqual(['Stat changed']);
    expect(b.legs[0]!.selection).toBe('Wembanyama 18 pts');
    expect(hadText(ownLeg(b, 0))).toBe('had 23, corrected to 22 · needs 19 now');
    // the scorer took it back
    expect(badOf(look(b, 0))).toBeNull();
    expect(look(b, 0).had).toBe(23);
    // nothing new: nothing to save
    expect(look(b, -1)).toBe(b);
  });
  it('a combination’s leg too', () => {
    const l = input().legs[0]!;
    const b = look(input({ type: 'combination', part: 'full', had: null, legs: [{ ...l, part: '4q', had: 23 }, leg({ id: 'x', sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Spurs ML' })] }), -1);
    expect(b.legs[0]).toMatchObject({ had: 22, facts: { had: { typed: 23, box: 23, now: 22 } } });
    expect(b.had).toBeNull();
  });
  it('already different: wrong info; nothing stored: neither', () => {
    const wrong = look(input({ had: 23 }, { facts: { had: { typed: 26, box: 23, at: 3 } } }), -1);
    expect([badOf(wrong), wrong.had]).toEqual(['wrong', 23]);
    const none = look(input({}, { facts: null }), -1);
    expect([badOf(none), none.had]).toEqual([null, 23]);
  });
  it('asks for nothing when there is nothing to look at', () => {
    expect(openHad([input({ result: 'won' })], ctx(on), NOW)).toEqual([]);
    expect(openHad([input()], ctx(over), NOW)).toEqual([]);
  });
});

describe('after the game', () => {
  it('an open bet is settled by the corrected number', () => {
    expect(planResults([input()], ctx(over, final))[0]!.said).toBe('Settled: Won');
    expect(planResults([input()], ctx(over, corrected(final, -1)))[0]!.said).toBe('Settled: Lost');
    expect(planHad([input()], ctx(over, corrected(final, -1)))[0]!.had).toEqual({ now: 22 });
  });
  const settled = (o: Partial<Bet> = {}, l: Partial<Leg> = {}) => input({ result: 'won', ...o }, { actual: '18 pts', facts: { ...agreed, box: [], says: '18 pts' }, ...l });
  it('a settled bet it would flip is only offered', () => {
    const b = settled();
    expect(gamesToCheck([b], ctx(over))).toEqual([GAME]);
    const fixed = withFound([b], planFixes([b], ctx(over, corrected(final, -1))));
    expect(fixed[0]).toMatchObject({ result: 'won', had: 23 });
    expect(badOf(fixed[0]!)).toBeNull();
    const check = boxCheck(ownLeg(fixed[0]!, 0))!;
    expect(checkText(check)).toBe('A stat correction changes this: box score now says 22 coming in');
    expect(planResults(fixed, ctx(over)).map((n) => n.said)).toEqual(['Check this one']);
    const used = { ...fixed[0]!, ...takeBox(fixed, 'b', 0, names)[0]!.patch } as Bet;
    expect(used).toMatchObject({ result: 'lost', had: 22 });
    expect(badOf(used)).toBe('changed');
    expect(boxCheck(ownLeg(used, 0))).toBeNull();
    const kept = { ...fixed[0]!, ...keepTyped(fixed, 'b', 0, names)[0]!.patch } as Bet;
    expect(kept).toMatchObject({ result: 'won', had: 23 });
    expect([badOf(kept), boxCheck(ownLeg(kept, 0))]).toEqual([null, null]);
    expect(planFixes([kept], ctx(over, corrected(final, -1)))).toEqual([]);
  });
  it('one it would not flip just says so', () => {
    const b = settled({}, { selection: 'Wembanyama 4 pts' });
    const fixed = withFound([b], planFixes([b], ctx(over, corrected(final, -1))))[0]!;
    expect(fixed).toMatchObject({ result: 'won', had: 22 });
    expect(gotText(ownLeg(fixed, 0))).toBe('got 18 pts · needed 5 · 22 → 40 (corrected from 23)');
  });
  it('the final number itself, on a bet on the whole game', () => {
    const b = settled({ part: 'full', had: null }, { selection: 'Wembanyama 41+ pts', actual: '41 pts', facts: { box: [], says: '41 pts' } });
    const fixed = withFound([b], planFixes([b], ctx(over, corrected(final, -1))));
    expect(checkText(boxCheck(ownLeg(fixed[0]!, 0))!)).toBe('A stat correction changes this: box score now says 40 pts');
    expect(takeBox(fixed, 'b', 0, names)[0]!.patch).toMatchObject({ result: 'lost', legs: [{ actual: '40 pts' }] });
    // the same number: nothing to keep
    expect(planFixes([b], ctx(over, final))).toEqual([]);
  });
});

describe('by hand', () => {
  it('sets both numbers, and takes them off again', () => {
    const b = input({ part: '2h', had: 6 }, { selection: 'Sengun 3 more ass', facts: null });
    const m = { ...b, ...markChanged(b, () => true, { was: 6, now: 5 }) } as Bet;
    expect(hadText(ownLeg(m, 0))).toBe('had 6, corrected to 5 · needs 4 now');
    expect(inferLeg(ownLeg(m, 0), '3')).toBe('lost');
    expect(inferLeg(ownLeg(m, 0), '4')).toBe('won');
    const back = { ...m, ...markChanged(m, () => true, null) } as Bet;
    expect([back.had, badOf(back)]).toEqual([6, null]);
    // no number coming in on the whole game; and "Wrong info" does not take this off
    expect(markChanged(input({ part: 'full' }), () => true, { was: 6, now: 5 })).toBeNull();
    expect(markWrong(m, () => true, null)).toBeNull();
  });
  it('one the app set is not set again once taken off', () => {
    const b = look(input(), -1);
    const off = { ...b, ...markChanged(b, () => true, null) } as Bet;
    expect([off.had, badOf(off)]).toEqual([23, null]);
    expect(look(off, -1)).toBe(off);
  });
});

describe('what is kept, and counted', () => {
  it('reads back what is stored and sent', () => {
    const facts = { fixed: true as const, had: { typed: 6, box: 6, at: 2, now: 5, offer: true as const } };
    expect(readFacts(JSON.stringify(facts))).toEqual(facts);
    const f = { bet: 'b', i: 0, selection: 'x', had: { now: 5, offer: true as const } };
    expect(readFound(f)).toEqual(f);
    expect(readFound({ ...f, had: undefined })).toBeNull();
    expect(readFound({ ...f, had: { now: 'x' } })).toBeNull();
    // saved with its new number, the facts stay
    const [was, now] = [input(), look(input(), -1)];
    expect(keepFacts(was, now, now.legs)[0]!.facts).toEqual(now.legs[0]!.facts);
  });
  it('is its own line, out of the judgment numbers', () => {
    const b = { ...look(input(), -1), result: 'lost' as const, stake: 100 };
    expect(judged([b])).toEqual([]);
    expect(badReport('changed', [b])).toMatchObject({ net: -100, units: [[b]] });
    expect(badReport('wrong', [b]).units).toEqual([]);
    expect(behindBad({ kind: 'changed' }, [b], new Map()).title).toBe('Stat changed · 1 bet');
  });
});
