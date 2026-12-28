// BT-94: Part of game: the "@" endings (quick add, bet form), the old-bets finder, the validator and the Analytics
// "By part of game" breakdown.
import { describe, expect, it } from 'vitest';
import { cutPartEnding, findOldBets, guessPart, partTag } from '@/lib/part';
import { parseQuickAdd } from '@/lib/quickadd';
import { validateBet } from '@/lib/validate';
import { breakdown } from '@/lib/analytics';
import { formToBet, newForm, withPartEnding } from '@/lib/form';
import { bet, leg } from './helpers';

describe('@ endings', () => {
  it('cuts @2h, @4q, @1q, @ot and sets the part', () => {
    expect(cutPartEnding('Shai 12 pts @2h')).toEqual({ text: 'Shai 12 pts', part: '2h', timeLeft: '' });
    expect(cutPartEnding('Jokic 6 pts @4Q')).toEqual({ text: 'Jokic 6 pts', part: '4q', timeLeft: '' });
    expect(cutPartEnding('Lakers ML @ot ')).toEqual({ text: 'Lakers ML', part: 'ot', timeLeft: '' });
    expect(cutPartEnding('Lakers -2.5 @1q')?.part).toBe('1q');
  });
  it('@more takes the rest as time left, halves and quarters written as the tags', () => {
    expect(cutPartEnding('Jokic 5 more pts @more 5 min left in 3q')).toEqual({ text: 'Jokic 5 more pts', part: 'more', timeLeft: '5 min left in 3Q' });
    expect(cutPartEnding('Jokic 5 more pts @more')).toEqual({ text: 'Jokic 5 more pts', part: 'more', timeLeft: '' });
  });
  it('only at the end, and never an odds or an email-like text', () => {
    expect(cutPartEnding('Shai @2h 12 pts')).toBeNull();
    expect(cutPartEnding('Shai 12 pts @2.10')).toBeNull();
    expect(cutPartEnding('a@2h')).toBeNull();
    expect(cutPartEnding('Shai 12 pts @5q')).toBeNull();
    expect(cutPartEnding('Shai 12 pts @moreover')).toBeNull();
  });
  it('quick add: "150 @2.10 Shai 12 pts @2h" is Shai 12 pts + 2H; the time left never becomes the stake', () => {
    expect(parseQuickAdd('150 @2.10 Shai 12 pts @2h')).toMatchObject({ ok: true, stake: 150, odds: 2.1, betText: 'Shai 12 pts', part: '2h', timeLeft: '' });
    expect(parseQuickAdd('50 @1.9 Jokic 5 more pts @more 5 min left in 3q')).toMatchObject({ ok: true, stake: 50, odds: 1.9, betText: 'Jokic 5 more pts', part: 'more', timeLeft: '5 min left in 3Q' });
    expect(parseQuickAdd('@1.9 Jokic more pts @more 5 min left')).toMatchObject({ ok: false, stake: null, betText: 'Jokic more pts', part: 'more', timeLeft: '5 min left' });
    expect(parseQuickAdd('150 Shai 12 pts @2h @2.10')).toMatchObject({ ok: true, odds: 2.1, betText: 'Shai 12 pts', part: '2h' });
    expect(parseQuickAdd('150 @2.10 Shai 12 pts')).not.toHaveProperty('part');
  });
  it('bet form: an ending moves into the chips; on save it is cut too', () => {
    expect(withPartEnding('Shai 12 pts @2h')).toEqual({ text: 'Shai 12 pts', part: '2h', timeLeft: '', had: '', minIn: '' });
    expect(withPartEnding('Shai 12 pts')).toBeNull();
    const v = formToBet({ ...newForm({ book: 'B', sport: 'Basketball', situation: 'live', type: 'solo' }, '2026-12-10'), stake: '10', odds: '2', betText: 'Shai 12 pts @4q' }, '2026-12-10');
    expect(v.ok && v.value).toMatchObject({ betText: 'Shai 12 pts', part: '4q', timeLeft: '' });
  });
});

describe('validator', () => {
  const base = { stake: 10, odds: 2, result: 'pending', placedDate: '2026-12-10', betText: 'Shai 12 pts' };
  it('no value is Full game; a bad value is refused; time left only on More', () => {
    expect(validateBet(base)).toMatchObject({ ok: true, value: { part: 'full', timeLeft: '' } });
    expect(validateBet({ ...base, part: '5q' })).toMatchObject({ ok: false });
    expect(validateBet({ ...base, part: '2h', timeLeft: 'x' })).toMatchObject({ ok: true, value: { part: '2h', timeLeft: '' } });
    expect(validateBet({ ...base, part: 'more', timeLeft: ' 5 min  left in 3q ' })).toMatchObject({ ok: true, value: { part: 'more', timeLeft: '5 min left in 3Q' } });
  });
  it('a solo bet: a part set back to Full game stays Full game (its leg does not bring it back)', () => {
    const v = validateBet({ ...base, part: '2h' });
    if (!v.ok) throw new Error(v.error);
    expect(v.value.legs[0]).toMatchObject({ part: '2h' });
    expect(validateBet({ ...v.value, part: 'full' })).toMatchObject({ ok: true, value: { part: 'full', legs: [{ part: 'full' }] } });
  });
  it('a combination keeps each leg its own part; a leg selection ending "@2h" is cut', () => {
    const v = validateBet({ ...base, type: 'combination', betText: 'a + b', legs: [{ selection: 'Shai 12 pts @2h' }, { selection: 'Jokic 5 reb', part: '4q' }] });
    expect(v).toMatchObject({ ok: true, value: { part: 'full', legs: [{ selection: 'Shai 12 pts', part: '2h' }, { selection: 'Jokic 5 reb', part: '4q' }] } });
  });
});

describe('the tag', () => {
  it('reads "2H", "More · 5 min left in 3Q", "More"; none on Full game', () => {
    expect(partTag('2h')).toBe('2H');
    expect(partTag('more', '5 min left in 3Q')).toBe('More · 5 min left in 3Q');
    expect(partTag('more', '')).toBe('More');
    expect(partTag('full')).toBeNull();
    expect(partTag(undefined)).toBeNull();
  });
});

describe('old-bets finder', () => {
  it('finds 2h / 4q written as their own word, and "more" with brackets (the text inside is the time left)', () => {
    expect(guessPart('Shai 12 pts 2h')).toEqual({ part: '2h', timeLeft: '' });
    expect(guessPart('Jokic 6 4Q pts')).toEqual({ part: '4q', timeLeft: '' });
    expect(guessPart('1H Lakers -3')).toEqual({ part: '1h', timeLeft: '' });
    expect(guessPart('Jokic 5 more pts (5 min left in 3q)')).toEqual({ part: 'more', timeLeft: '5 min left in 3Q' });
    expect(guessPart('Celtics 10 more (half time)')).toEqual({ part: 'more', timeLeft: 'half time' });
  });
  it('ignores texts that only look alike', () => {
    expect(guessPart('Lakers h2h')).toBeNull();
    expect(guessPart('Player 22h')).toBeNull();
    expect(guessPart('Q4 2026 bonus')).toBeNull();
    expect(guessPart('Jokic 5 more pts')).toBeNull();
    expect(guessPart('Moreno (injured)')).toBeNull();
    expect(guessPart('Lakers ML (alt)')).toBeNull();
    expect(guessPart('5q points')).toBeNull();
    expect(guessPart('1.2h')).toBeNull();
    // two different quarters: which one is not clear
    expect(guessPart('Shai 1q + Jokic 4q')).toBeNull();
    expect(guessPart('Shai 2h + Jokic 2h')).toEqual({ part: '2h', timeLeft: '' });
  });
  it('lists only bets still on Full game; a legless text uses its legs', () => {
    const a = bet({ betText: 'Shai 12 pts 2h' });
    const done = bet({ betText: 'Shai 12 pts 2h', part: '2h' });
    const plain = bet({ betText: 'Lakers ML' });
    const onLeg = bet({ betText: '', legs: [leg({ selection: 'Jokic 6 pts 4q' })] });
    expect(findOldBets([a, done, plain, onLeg]).map((f) => [f.bet.id, f.part])).toEqual([
      [a.id, '2h'],
      [onLeg.id, '4q'],
    ]);
  });
});

describe('Analytics: By part of game', () => {
  it('one row per value in use, in chip order; no value counts as Full game; same numbers as other breakdowns', () => {
    const bets = [
      bet({ result: 'won', odds: 2, stake: 10, part: '2h' }),
      bet({ result: 'lost', odds: 2, stake: 10, part: '2h' }),
      bet({ result: 'won', odds: 3, stake: 10 }),
      bet({ result: 'pending', stake: 5, part: 'more', timeLeft: '5 min left in 3Q' }),
      bet({ result: 'lost', stake: 10, part: 'more', timeLeft: 'half time' }),
      bet({ result: 'lost', stake: 10, part: 'full' }),
    ];
    const rows = breakdown(bets, 'part');
    expect(rows.map((r) => r.label)).toEqual(['Full game', '2H', 'More']);
    expect(rows[0]).toMatchObject({ bets: 2, wins: 1, losses: 1, wagered: 20, profit: 10, roi: 0.5 });
    expect(rows[1]).toMatchObject({ bets: 2, wins: 1, losses: 1, wagered: 20, profit: 0, winRate: 0.5, needs: 0.5 });
    expect(rows[2]).toMatchObject({ bets: 2, pending: 1, wins: 0, losses: 1, wagered: 15, profit: -10 });
  });
});
