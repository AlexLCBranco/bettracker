// BT-342: a bet placed on a number that was not true.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferLeg } from '@/lib/actuals';
import { badMarks, judged, markWrong } from '@/lib/badInfo';
import { badReport, behindBad, endingOf } from '@/lib/badReport';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { breakdown } from '@/lib/analytics';
import { keepFacts, readFacts } from '@/lib/facts';
import { gameLine, gotText, hadText } from '@/lib/had';
import { hadPicks, periodsBefore, questionsOf, questionText, saidNow, withSaid } from '@/lib/hadCheck';
import { slimBox, type BoxScore } from '@/lib/playerBox';
import { planResults } from '@/lib/results';
import { spotPicks } from '@/lib/spotRecord';
import { swingList } from '@/lib/swingList';
import type { Bet, BetInput, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const GAME = '0022600010';
const raw = () => JSON.parse(readFileSync(`tests/fixtures/box-scores/${GAME}.json`, 'utf8'));
/** The saved game as it stood once a period was over (Wembanyama: 10, 7, 6 and 18 pts). */
function live(name = 'STATUS_END_PERIOD', period = 3): BoxScore {
  const s = raw();
  s.header.competitions[0].status = { type: { completed: false, state: 'in', name }, period };
  return slimBox(s, true)!;
}
const schedule: NbaSchedule = { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', `${DAY}T17:00:00Z`]] };
const ctx = { schedule, teams: teamIndex(), notes: [] };
const NOW = Date.parse(`${DAY}T20:00:00Z`);
const wrong = { had: { typed: 33, box: 30, at: 3 } };
const input = (over: Partial<Bet> = {}, on: Partial<Leg> = {}) => bet({ betText: '', situation: 'live', gameDate: DAY, placedDate: DAY, part: '4q', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Wembanyama 4 pts', ...on })], ...over });
const check = (bets: Bet[], box = live(), use: boolean[] = []) => {
  const said = saidNow(hadPicks(bets as BetInput[] as Bet[], [], ctx, NOW), bets, { [GAME]: box });
  return { asked: questionsOf(said).map(questionText), bets: withSaid(bets, said, use) };
};

describe('the check at the save (BT-342)', () => {
  it('asks when the number is not the box score’s, and keeps both', () => {
    const { asked, bets } = check([input({ had: 26 })]);
    expect(asked).toEqual(['You typed had 26 · box score says 23']);
    expect(bets[0]).toMatchObject({ had: 23, legs: [{ facts: { had: { typed: 26, box: 23, at: 3 } } }] });
    expect(badMarks(bets)).toEqual(['Wrong info']);
    expect(check([input({ had: 26 })], live(), [false]).bets[0]!.legs[0]!.facts!.had).toEqual({ typed: 26, box: 23, at: 3, kept: true });
  });
  it('says nothing when they agree, but keeps the number', () => {
    const { asked, bets } = check([input({ had: 23 })]);
    expect(asked).toEqual([]);
    expect(bets[0]!.legs[0]!.facts!.had).toEqual({ typed: 23, box: 23, at: 3 });
    expect(badMarks(bets)).toEqual([]);
  });
  it('asks once for a number on several bets, a combination’s leg too', () => {
    const combo = input({ type: 'combination', part: 'full', legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Wembanyama 4 pts', part: '4q', had: 26 }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', selection: 'Spurs ML' })] });
    const { asked, bets } = check([input({ had: 26 }), combo]);
    expect(asked).toHaveLength(1);
    expect(bets[1]!.legs[0]).toMatchObject({ had: 23, facts: { had: { typed: 26 } } });
  });
  it('only where the box score is on the same point of the game', () => {
    const now = { over: 2, rest: false };
    expect(periodsBefore('4q', '', now)).toBeNull();
    expect(periodsBefore('3q', '', now)).toBe(2);
    expect(periodsBefore('2h', '', now)).toBe(2);
    expect(periodsBefore('full', '', now)).toBeNull();
    expect(periodsBefore('more', '', now)).toBeNull();
    expect(periodsBefore('more', '', { over: 2, rest: true })).toBe(2);
    expect(periodsBefore('more', '5 min left in 3q', { over: 2, rest: true })).toBeNull();
    expect(periodsBefore('more', 'halftime', now)).toBe(2);
    // the middle of a quarter
    expect(check([input({ had: 26, part: 'more' })], live('STATUS_IN_PROGRESS', 4)).asked).toEqual([]);
  });
  it('not for a pregame bet, a settled one, a game not started or over, nor a number an edit left alone', () => {
    const none = (b: Bet, over: Partial<typeof ctx> = {}, at = NOW, was?: Bet) => expect(hadPicks([b], [], { ...ctx, ...over }, at, was)).toEqual([]);
    none(input({ had: 26, situation: 'pregame' }));
    none(input({ had: 26, result: 'won' }));
    none(input({ had: 26 }), {}, Date.parse(`${DAY}T16:00:00Z`));
    none(input({ had: 26 }), { schedule: { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', '', '', '93-91']] } });
    none(input({ had: 26 }), {}, NOW, input({ had: 26 }));
    expect(slimBox(raw(), true)).toBeNull();
  });
});

describe('what the pick needs then', () => {
  const l = leg({ selection: 'Maxey 4 pts', part: '4q', had: 30, facts: wrong });
  it('counts from the true number', () => {
    expect(hadText(l)).toBe('needs 7 · had 30 (thought 33)');
    expect(hadText({ ...l, facts: null })).toBe('needs 4 · has 30');
    expect(gameLine('Maxey 4 pts', l)!.needed).toBe(37);
    expect(inferLeg(l, '6 pts')).toBe('lost');
    expect(inferLeg(l, '7 pts')).toBe('won');
    expect(inferLeg(l, '36 total')).toBe('lost');
    expect(gotText({ ...l, actual: '7', result: 'won' })).toBe('got 7 pts · needed 7 · 30 → 37 (thought 33)');
  });
  it('settles by it from the box score', () => {
    const b = input({ had: 23, part: '4q' }, { selection: 'Wembanyama 16 pts', facts: { had: { typed: 26, box: 23, at: 3 } } });
    const over = { ...ctx, schedule: { teams: [], games: [[GAME, DAY, 'SAS', 'NYK', '', '', '93-91']] } as NbaSchedule, boxes: { [GAME]: slimBox(raw())! } };
    // 18 in the 4Q: more than his 16, less than the 19 it really needed
    expect(planResults([b], over)[0]!.said).toBe('Settled: Lost');
    expect(planResults([{ ...b, legs: [{ ...b.legs[0]!, facts: null }] }], over)[0]!.said).toBe('Settled: Won');
  });
  it('is kept by an edit of something else, and dropped when another number is typed', () => {
    const b = input({ had: 30 }, { facts: { ...wrong, wrong: 'book showed 33' } });
    const { facts: _f, ...sent } = b.legs[0]!;
    void _f;
    expect(keepFacts(b, b, [sent])[0]!.facts).toEqual(b.legs[0]!.facts);
    expect(keepFacts(b, { ...b, had: 31 }, [sent])[0]!.facts).toEqual({ wrong: 'book showed 33' });
    expect(readFacts(JSON.stringify(b.legs[0]!.facts))).toEqual(b.legs[0]!.facts);
  });
  it('by hand: marks with his words, and clearing puts what he believed back', () => {
    const plain = input({ had: 12 });
    const marked = { ...plain, ...markWrong(plain, () => true, 'wrong line') } as Bet;
    expect(badMarks([marked])).toEqual(['Wrong info']);
    expect(markWrong(marked, () => true, null)).toEqual({ legs: [{ ...plain.legs[0], facts: {} }] });
    const back = markWrong(input({ had: 30 }, { facts: wrong }), () => true, null)!;
    expect(back.had).toBe(33);
    expect(back.legs![0]!.facts).toEqual({});
    expect(markWrong(plain, () => true, null)).toBeNull();
  });
});

describe('the judgment numbers and the section', () => {
  const on = (over: Partial<Bet>, bad = true) => input({ had: 30, stake: 100, odds: 2, book: 'Bet365', ...over }, { market: 'Points', spot: 'a spot', ...(bad ? { facts: wrong } : {}) });
  const bets = [on({ result: 'won' }, false), on({ result: 'cash-out', cashout: 60, wouldHave: 'lost' }), on({ result: 'won' }), on({ result: 'lost', book: 'Stake' })];
  it('leave such bets out, unless they are counted', () => {
    expect(judged(bets)).toEqual([bets[0]]);
    expect(judged(bets, true)).toBe(bets);
    expect(breakdown(judged(bets), 'market')[0]!.bets).toBe(1);
    expect(spotPicks(judged(bets))).toHaveLength(1);
    expect(swingList(judged(bets), judged(bets), teamIndex())[0]!.bets).toHaveLength(1);
    // the whole dutch goes
    const split = (over: Partial<Bet>, bad: boolean) => on({ dutchId: 'd', ...over }, bad);
    expect(judged([split({}, true), split({}, false)])).toEqual([]);
  });
  it('says how each ended, its net and its books', () => {
    const r = badReport('wrong', bets);
    expect(r.units).toHaveLength(3);
    expect(r.net).toBe(-40);
    expect(r.ends.map((e) => [e.ending, e.units.length])).toEqual([['cashed', 1], ['won', 1], ['lost', 1]]);
    expect(r.woulda).toEqual({ won: 0, lost: 1 });
    expect(r.books.map((b) => [b.book, b.units.length, b.net])).toEqual([['Bet365', 2, 60], ['Stake', 1, -100]]);
    expect(behindBad({ kind: 'wrong', end: 'cashed' }, bets, new Map())).toMatchObject({ title: 'Wrong info · cashed out · 1 bet', lines: [{ odds: 2 }] });
    expect(endingOf([on({ result: 'pending' })])).toBe('pending');
  });
});
