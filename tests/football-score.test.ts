// BT-337: football's scorelines: what is typed, what is stored, and what a pick on a team's goals needed and got.
import { describe, expect, it } from 'vitest';
import { goalsIn, readScoreIn, readScoreline, scoreText } from '@/lib/footballScore';
import { formFromBet, formToBet } from '@/lib/form';
import { actualHint, hadText, restOfActual, saidActual } from '@/lib/had';
import { onlyLive } from '@/lib/onlyLive';
import { cutPartEnding, partsFor } from '@/lib/part';
import { validateBet } from '@/lib/validate';
import { bet, leg } from './helpers';

const goal = (over = {}) => leg({ sport: 'Soccer', game: 'Chelsea vs Brighton', market: '2h G', selection: 'Brighton 2h G', part: '2h', ...over });

it('reads a scoreline', () => {
  for (const s of ['1-0', '1 - 0', '1x0', '1 x 0', '1–0', '1:0']) expect(readScoreIn(s), s).toBe('1-0');
  expect(readScoreline('2-1, red card')).toEqual({ home: 2, away: 1 });
  // BT-362: an NBA score is one too
  expect(readScoreIn('111-112')).toBe('111-112');
  for (const s of ['', '26', '1-0 and', 'one', null, 3]) expect(readScoreIn(s), String(s)).toBeNull();
});

describe('needed and got', () => {
  const got = (over: object) => goalsIn(goal(over))?.got;
  it('per part', () => {
    expect(goalsIn(goal({ scoreIn: '0-1', actual: '1-2' }))).toEqual({ needed: 1, under: false, got: 1 });
    expect(got({ actual: '1-2' })).toBeNull(); // no telling when the first one came
    expect(got({ actual: '1-0' })).toBe(0);
    expect(got({ part: '1h', scoreIn: '0-1', actual: '0-1' })).toBe(1);
    expect(got({ part: 'more', scoreIn: '0-1', actual: '1-3' })).toBe(2);
    expect(got({ part: 'et', scoreIn: '1-1', actual: '1-1' })).toBe(0);
    expect(got({ part: 'full', actual: '1-2' })).toBe(2);
    expect(got({ scoreIn: '0-3', actual: '1-2' })).toBeNull();
  });
  it('only on a goals pick of one of the two teams', () => {
    expect(goalsIn(goal({ selection: 'Chelsea 2G', actual: '2-0', part: 'full' }))).toEqual({ needed: 2, under: false, got: 2 });
    expect(goalsIn(goal({ selection: 'Brighton Hove G' }))?.needed).toBe(1);
    for (const over of [{ selection: 'Haaland G' }, { selection: 'Brighton ML', market: 'ML' }, { sport: 'NBA' }, { game: '' }]) expect(goalsIn(goal(over))).toBeNull();
  });
});

it('the grey words after the pick', () => {
  expect(scoreText(goal({ scoreIn: '0-1' }))).toBe('was 0-1 · needs 1 in the 2H');
  const over = goal({ scoreIn: '0-1', actual: '1-2', result: 'won' });
  expect(hadText(over)).toBe('was 0-1 → 1-2 · needed 1 in the 2H · scored 1');
  expect(restOfActual(over)).toBe('');
  expect(saidActual(over)).toBe(hadText(over));
  expect(restOfActual({ ...over, actual: '1-2, red card' })).toBe('1-2, red card');
  expect(hadText({ ...over, result: 'lost' })).toBe('was 0-1 → 1-2 · needed 1 in the 2H');
  expect(hadText(goal({ market: 'BTTS', selection: 'Yes', scoreIn: '0-1', actual: '1-2' }))).toBe('was 0-1 → 1-2');
  expect(hadText(goal())).toBe('');
  expect(hadText(goal({ part: 'full', scoreIn: '0-1', actual: '1-2' }))).toBe('');
  // a number saved before scorelines stays as it was; the NBA never reads a score
  expect(hadText(goal({ had: 26 }))).toContain('26');
  expect(hadText(leg({ sport: 'NBA', selection: 'Wemby 4 pts', part: '4q', had: 26 }))).toBe('needs 4 · has 26');
});

it('what the boxes ask for', () => {
  expect(actualHint('2h', 'Soccer')).toBe('The final score, home first');
  expect(actualHint('full', 'Football')).toBe('The final score, home first');
  expect(actualHint('1h', 'Soccer')).toBe('The score at half-time, home first');
  expect(actualHint('2h', 'NBA')).toBe('The number in the 2H; for the whole game write "28 total"');
  expect(actualHint('full', 'NBA')).toBe('');
  expect(partsFor(true)).toEqual(['full', '1h', '2h', 'et', 'more']);
  expect(partsFor(true, '4q')).toContain('4q');
  expect(partsFor(false)).toEqual(['full', '1h', '2h', '1q', '2q', '3q', '4q', 'ot', 'more']);
  expect(onlyLive({ part: 'et' })).toBe(true);
  expect(cutPartEnding('Brighton G @2h had 0-1')).toEqual({ text: 'Brighton G', part: '2h', timeLeft: '', scoreIn: '0-1' });
});

it('the form takes the score, saves it on the leg and shows it again', () => {
  const f = { ...formFromBet(bet({ betText: '', legs: [goal()], part: '2h' })), had: '0x1', result: 'pending' as const };
  const v = formToBet(f);
  if (!v.ok) throw new Error(v.error);
  expect(v.value.legs[0]).toMatchObject({ scoreIn: '0-1' });
  expect(v.value.had).toBeNull();
  expect(formFromBet(bet({ ...v.value, legs: [{ ...v.value.legs[0]!, id: 'x' }] })).had).toBe('0-1');
  expect(formToBet({ ...f, had: 'nil nil' })).toEqual({ ok: false, error: 'Score coming in: type it like "1-0", the home team first' });
  expect(formToBet({ ...f, sport: 'NBA' })).toMatchObject({ ok: false });
  // not kept on the full game
  const full = formToBet({ ...f, part: 'full' });
  expect(full.ok && full.value.legs[0]!.scoreIn).toBeFalsy();
  const combo = validateBet({ book: 'x', type: 'combination', stake: 1, odds: 3, result: 'pending', placedDate: '2026-12-30', gameDate: '2026-12-30', legs: [goal({ scoreIn: '1x1' }), goal({ part: 'full', scoreIn: '1-1' })] });
  expect(combo.ok && combo.value.legs.map((l) => l.scoreIn)).toEqual(['1-1', undefined]);
});
