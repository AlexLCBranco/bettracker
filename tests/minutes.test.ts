// BT-281: the minutes a player was on the floor after a bet on a later part of the game was placed.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { teamIndex, type NbaSchedule } from '@/lib/boxScore';
import { copyOf } from '@/lib/copyBet';
import { extraLines } from '@/lib/extras';
import { keepFacts } from '@/lib/facts';
import { duplicateForm, formFromBet, formToBet, newForm } from '@/lib/form';
import { minutesText, minutesTitle } from '@/lib/minutes';
import { cutPartEnding } from '@/lib/part';
import { slimBox, type BoxScores } from '@/lib/playerBox';
import { boxesNeeded, planFacts, readFound, withFound, type ResultNote } from '@/lib/results';
import { addsUp, gameClock, minutesOn } from '@/lib/stints';
import { validateBet } from '@/lib/validate';
import type { Bet, Leg } from '@/lib/types';
import { bet, leg } from './helpers';

const DAY = '2026-12-25';
const [SPURS, CELTICS] = ['0022600010', '0022600426'];
const raw = (id: string) => JSON.parse(readFileSync(`tests/fixtures/box-scores/${id}.json`, 'utf8'));
const boxes: BoxScores = { [SPURS]: slimBox(raw(SPURS))!, [CELTICS]: slimBox(raw(CELTICS))! };
const schedule: NbaSchedule = { teams: [], games: [[SPURS, DAY, 'SAS', 'NYK', '', '', '93-91'], [CELTICS, DAY, 'POR', 'BOS', '', '', '104-107', 'OT']] };
const ctx = (over: object = {}) => ({ schedule, teams: teamIndex(), notes: [] as ResultNote[], boxes, ...over });
const D = { book: 'b', sport: 'NBA', situation: 'live', type: 'solo' } as const;
const LATER = `${DAY}T23:00:00.000Z`;
const pick = (selection: string, over: Partial<Bet> = {}, on: Partial<Leg> = {}) => bet({ betText: '', gameDate: DAY, placedDate: DAY, createdAt: LATER, legs: [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection, part: over.part, ...on })], ...over });
const read = (b: Bet, over: object = {}) => withFound([b], planFacts([b], ctx(over)))[0]!;
const text = (b: Bet) => minutesText({ ...b.legs[0]!, part: b.part });
const wemby = boxes[SPURS]!.players.find((p) => p.name === 'Victor Wembanyama')!;
/** The time of day `played` seconds into the game. */
const when = (played: number) => new Date(boxes[SPURS]!.clock!.find(([, p]) => p >= played)![0] * 1000).toISOString();

describe('who was on the floor when (BT-281)', () => {
  it('adds up to the box score’s minutes for everyone, overtime too', () => {
    for (const box of Object.values(boxes)) {
      const played = box.players.filter((p) => p.game);
      expect(played.length).toBeGreaterThan(15);
      for (const p of played) expect(p.on && addsUp(p.on, p.min!), p.name).toBe(true);
      // five a side, all game long
      const all = played.flatMap((p) => p.on!).reduce((s, [a, b]) => s + b - a, 0);
      expect(all).toBe((48 + (box.periods - 4) * 5) * 60 * 10);
    }
  });
  it('one whose stretches do not add up has none', () => {
    const broken = raw(SPURS);
    broken.plays = broken.plays.filter((p: { type: { text: string } }) => p.type.text !== 'Substitution');
    const box = slimBox(broken)!;
    const p = box.players.find((x) => x.name === 'Victor Wembanyama')!;
    expect(p.on).toBeUndefined();
    expect(minutesOn(box, p, '4q', null)).toEqual({ game: wemby.min });
  });
});

describe('a bet on a whole period', () => {
  it('says his minutes in it', () => {
    const b = read(pick('Wembanyama 15+ pts', { part: '4q' }));
    const by = [1, 2, 3, 4].map((n) => minutesOn(boxes[SPURS]!, wemby, `${n}q` as '1q', null)!.after!);
    expect(by.every((m) => m > 0 && m <= 12)).toBe(true);
    expect(Math.abs(by.reduce((s, m) => s + m, 0) - wemby.min!)).toBeLessThanOrEqual(2);
    expect(text(b)).toBe(`${by[3]} min post`);
    expect(extraLines({ ...b.legs[0]!, part: '4q' })[0]).toContain(`${by[3]} min post`);
  });
  it('says nothing without minutes by period, on the full game, or for a team', () => {
    const none = { ...boxes, [SPURS]: { ...boxes[SPURS]!, players: boxes[SPURS]!.players.map(({ on: _on, ...p }) => (void _on, p)) } };
    expect(text(read(pick('Wembanyama 15+ pts', { part: '4q' }), { boxes: none }))).toBe('');
    expect(text(read(pick('Wembanyama 15+ pts')))).toBe('');
    expect(text(read(pick('Spurs 20+ pts', { part: '4q' })))).toBe('');
  });
  it('one saved while the period was on counts from then, as an estimate', () => {
    const whole = minutesOn(boxes[SPURS]!, wemby, '4q', null)!.after!;
    const b = read(pick('Wembanyama 5+ pts', { part: '4q', createdAt: when(2160 + 480) }));
    expect(b.legs[0]!.facts!.min).toMatchObject({ est: true });
    expect(b.legs[0]!.facts!.min!.after).toBeLessThan(whole);
    expect(text(read(pick('Wembanyama 5+ pts', { part: '4q', createdAt: when(2000) })))).toMatch(new RegExp(`^${whole} min post · at Q3 \\d+:\\d\\d \\(est\\)$`));
  });
});

describe('a "More" bet', () => {
  const more = (over: Partial<Bet> = {}, on: Partial<Leg> = {}) => read(pick('Wembanyama 5 more pts', { part: 'more', ...over }, on));
  it('goes by "Min coming in", with or without what he had', () => {
    expect(text(more({}, { minIn: wemby.min! - 9 }))).toBe('9 min post');
    expect(text(more({ had: 30 }, { minIn: wemby.min! - 9 }))).toBe('9 min post');
    // more than he played in all
    expect(text(more({}, { minIn: 60 }))).toBe('');
  });
  it('left empty: nothing, unless the bet was saved during the game', () => {
    expect(text(more())).toBe('');
    const b = more({ createdAt: when(1800) });
    const before = b.legs[0]!.facts!.min!.in!;
    expect(before).toBeGreaterThan(0);
    expect(text(b)).toMatch(new RegExp(`^${wemby.min! - before} min post · at Q3 \\d+:\\d\\d \\(est\\)$`));
    expect(minutesText({ ...b.legs[0]!, part: 'more', minIn: wemby.min! - 3 })).toMatch(/^3 min post · at Q3 \d+:\d\d \(est\)$/);
  });
  it('is not estimated where the bet’s time is not the pick’s', () => {
    const two = [leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Wembanyama 5 more pts', part: 'more' }), leg({ sport: 'NBA', game: 'Spurs @ Knicks', market: '', selection: 'Brunson 5 more pts', part: 'more' })];
    expect(read(pick('', { type: 'combination', part: 'more', createdAt: when(1800), rolloverId: 'l', legs: two })).legs.map((l) => l.facts!.min!.in)).toEqual([undefined, undefined]);
    expect(read(pick('', { type: 'combination', part: 'more', createdAt: when(1800), legs: two })).legs.every((l) => l.facts!.min!.in! > 0)).toBe(true);
  });
  it('asks for its box score once, also when it was read before this was kept', () => {
    const b = pick('Wembanyama 5 more pts', { part: 'more' });
    expect(boxesNeeded([b], ctx())).toEqual([SPURS]);
    expect(boxesNeeded([more()], ctx())).toEqual([]);
    const old = pick('Wembanyama 15+ pts', { part: '4q', result: 'won' }, { actual: '18 pts', facts: { box: ['5-8 FG'], says: '18 pts' } });
    expect(boxesNeeded([old], ctx())).toEqual([SPURS]);
    const now = read(old);
    expect(now.legs[0]!.facts).toMatchObject({ box: ['5-8 FG'], says: '18 pts', min: { game: wemby.min } });
    expect(boxesNeeded([now], ctx())).toEqual([]);
    const [found] = planFacts([old], ctx());
    expect(readFound(JSON.parse(JSON.stringify(found)))).toEqual(found);
  });
  it('stays when "Had coming in" is typed after the game', () => {
    const b = more();
    expect(keepFacts(b, { ...b, had: 30 }, b.legs)[0]!.facts).toEqual({ min: { game: wemby.min } });
    expect(keepFacts(b, { ...b, part: '4q' }, b.legs)[0]!.facts).toBeNull();
  });
});

describe('the line in a few words (BT-290)', () => {
  const on = (min: object, over: Partial<Leg> = {}) => ({ part: 'more' as const, facts: { min: { game: 30, ...min } }, ...over });
  it('says "(est)" once when both are estimates, and nothing of a clock it does not know', () => {
    const both = on({ in: 16, at: 1440 + 468 });
    expect(minutesText(both)).toBe('14 min post · at Q3 4:12 (est)');
    expect(minutesTitle(both)).toBe('Played 14 min after the bet was placed (estimated from the time you saved the bet). Placed at Q3 4:12 (estimated from the time you saved the bet).');
    expect(minutesText(on({ in: 16 }))).toBe('14 min post (est)');
    expect(minutesText(on({}, { minIn: 16 }))).toBe('14 min post');
    expect(minutesText(on({ after: 9, at: null }, { part: '4q' }))).toBe('9 min post');
    expect(minutesText(on({ at: 100 }))).toBe('');
  });
  it('the time left he typed goes before the estimate', () => {
    const typed = (timeLeft: string) => minutesText(on({ in: 16, at: 100 }, { timeLeft }));
    expect(typed('5 min left in 3Q')).toBe('14 min post (est) · at Q3 5:00');
    expect(typed('3Q 4:12')).toBe('14 min post (est) · at Q3 4:12');
    expect(typed('after the timeout')).toBe('14 min post (est)');
  });
  it('the game clock, overtimes too', () => {
    expect([0, 719, 720, 2879, 2880, 3180 + 170].map((s) => gameClock(s))).toEqual(['Q1 12:00', 'Q1 0:01', 'Q2 12:00', 'Q4 0:01', 'OT 5:00', '2OT 2:10']);
  });
  it('a bet read before this was kept is read once more', () => {
    const b = read(pick('Wembanyama 5 more pts', { part: 'more', createdAt: when(1800) }));
    const { at, ...min } = b.legs[0]!.facts!.min!;
    expect(at).toBeGreaterThan(1700);
    const old = { ...b, legs: [{ ...b.legs[0]!, facts: { ...b.legs[0]!.facts, min } }] };
    expect(boxesNeeded([old], ctx())).toEqual([SPURS]);
    const now = read(old);
    expect(now.legs[0]!.facts!.min!.at).toBe(at);
    expect(planFacts([now], ctx())).toEqual([]);
    // a 4Q bet written down after the game: read, and nothing to say
    const late = read(pick('Wembanyama 15+ pts', { part: '4q' }));
    expect(late.legs[0]!.facts!.min!.at).toBeNull();
    expect(planFacts([late], ctx())).toEqual([]);
    const [found] = planFacts([old], ctx());
    expect(readFound(JSON.parse(JSON.stringify(found)))).toEqual(found);
  });
});

describe('typing it', () => {
  it('"@more 5 min left in 3q had 18 min 24"', () => {
    const cut = (s: string) => {
      const { timeLeft, had, minIn } = cutPartEnding(s)!;
      return [timeLeft, had, minIn];
    };
    expect(cut('Shai 5 pts @more 5 min left in 3q had 18 min 24')).toEqual(['5 min left in 3Q', 18, 24]);
    expect(cut('Shai 5 pts @more 5 min left in 3q min 24')).toEqual(['5 min left in 3Q', undefined, 24]);
    expect(cut('Shai 5 pts @more had 18, min 24')).toEqual(['', 18, 24]);
    expect(cut('Shai 5 pts @more min 24')).toEqual(['', undefined, 24]);
    expect(cut('Shai 5 pts @more 5 min left in 3q had 18')).toEqual(['5 min left in 3Q', 18, undefined]);
    // the time left, not his minutes
    expect(cut('Shai 5 pts @more 5 min 24')).toEqual(['5 min 24', undefined, undefined]);
    expect(cut('Shai 5 pts @more 5 min')).toEqual(['5 min', undefined, undefined]);
    expect(cutPartEnding('Shai 5 pts @4q had 26')).toMatchObject({ part: '4q', had: 26 });
  });
  it('is kept on the leg of a solo and of a combination, on "More" only, and never on a duplicate', () => {
    const solo = formToBet({ ...newForm(D), stake: '10', odds: '2', type: 'solo', selection: 'Shai 5 pts', sport: 'NBA', part: 'more', had: '18', minIn: '24' });
    expect(solo.ok && solo.value.legs[0]).toMatchObject({ had: 18, minIn: 24 });
    const typed = formToBet({ ...newForm(D), stake: '10', odds: '2', type: 'combination', legs: [], betText: 'Shai 5 pts @more had 18 min 24' });
    expect(typed.ok && typed.value.legs[0]).toMatchObject({ had: 18, minIn: 24 });
    const part = formToBet({ ...newForm(D), stake: '10', odds: '2', type: 'solo', selection: 'Shai 5 pts', part: '4q', minIn: '24' });
    expect(part.ok && part.value.legs[0]).not.toHaveProperty('minIn');
    expect(formToBet({ ...newForm(D), stake: '10', odds: '2', type: 'solo', selection: 'Shai 5 pts', part: 'more', minIn: 'x' }).ok).toBe(false);
    const won = pick('Shai 5 pts', { part: 'more', result: 'won' }, { minIn: 24 });
    expect(formFromBet(won).minIn).toBe('24');
    expect(duplicateForm(won).minIn).toBe('');
    expect(copyOf({ kind: 'settled', bet: won }).minIn).toBe('24');
    expect(copyOf({ kind: 'pending', bet: { ...won, result: 'pending' } }).minIn ?? '').toBe('');
    const again = validateBet({ ...won, part: 'full' });
    expect(again.ok && again.value.legs[0]).not.toHaveProperty('minIn');
  });
});
