// BT-77: the top bar's odds converter readout.
import { describe, expect, it } from 'vitest';
import { bothOdds, oddsReadout, toAmerican } from '@/lib/oddsReadout';

const say = (t: string) => oddsReadout(t)?.text ?? null;

describe('odds converter readout', () => {
  it('American → decimal and its tier', () => {
    expect(say('-210')).toBe('1.48 Semi');
    expect(say('+150')).toBe('2.50 Shot');
    expect(say('-900')).toBe('1.11 Mini');
    expect(say('-150')).toBe('1.67 Pepsi');
  });
  it('decimal (dot or comma): the tier and the American form', () => {
    expect(say('1.48')).toBe('1.48 Semi · -208');
    expect(say('1,25')).toBe('1.25 Mini · -400');
    expect(say('2.5')).toBe('2.50 Shot · +150');
    expect(say('2')).toBe('2.00 Shot · +100');
    // under 1.10: no tier
    expect(say('1.05')).toBe('1.05 · -2000');
  });
  it('fractional and implied probability', () => {
    expect(say('4/9')).toBe('1.44 Semi');
    expect(say('40%')).toBe('2.50 Shot');
  });
  it('several at once: each one and their product', () => {
    expect(say('-210; 1,25')).toBe('1.48 × 1.25 = 1.85 Shot');
    expect(say('-210;1.25;4/9')).toBe('1.48 × 1.25 × 1.44 = 2.66 Shot');
    expect(say('1,1; 1,1')).toBe('1.10 × 1.10 = 1.21 Mini');
    // a trailing ";" while typing the next one
    expect(say('-210;')).toBe('1.48 Semi');
  });
  it('empty: nothing; unreadable: says which', () => {
    expect(oddsReadout('')).toBeNull();
    expect(oddsReadout('  ; ')).toBeNull();
    expect(oddsReadout('abc')).toEqual({ text: 'Cannot read "abc"', ok: false });
    expect(oddsReadout('-210; x')).toEqual({ text: 'Cannot read "x"', ok: false });
  });
  it('American form of decimal odds', () => {
    expect([1.5, 1.91, 2, 3.25].map(toAmerican)).toEqual(['-200', '-110', '+100', '+225']);
    expect(toAmerican(1)).toBe('');
  });
});

describe('BT-293: odds both ways', () => {
  it('the decimal as shown, then the American', () => {
    expect(['2.00', '1.76', '2.22', '1.47', '2.94', '1.8333'].map(bothOdds)).toEqual(['2.00 · +100', '1.76 · -132', '2.22 · +122', '1.47 · -213', '2.94 · +194', '1.8333 · -120']);
  });
  it('none without an American form', () => {
    expect(['', '1.00', '0.95', 'no odds yet'].map(bothOdds)).toEqual([null, null, null, null]);
  });
});
