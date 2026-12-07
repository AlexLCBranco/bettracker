// BT-79: the odds "Place this bet" (top bar's Odds box) hands to the New bet form.
import { describe, expect, it } from 'vitest';
import { placeOdds } from '@/lib/oddsReadout';

describe('Place this bet: the odds for the New bet form', () => {
  it('one odd, any format → the decimal number the readout shows', () => {
    expect(placeOdds('1.48')).toBe('1.48');
    expect(placeOdds('1,25')).toBe('1.25');
    expect(placeOdds('-210')).toBe('1.48');
    expect(placeOdds('+150')).toBe('2.50');
    expect(placeOdds(' 2 ')).toBe('2.00');
  });
  it('several with ";" → their product, the number after "="', () => {
    expect(placeOdds('-210; 1,25')).toBe('1.85');
    expect(placeOdds('2; 2; 1.5;')).toBe('6.00');
  });
  it('empty or unreadable → nothing to place', () => {
    expect(placeOdds('')).toBe(null);
    expect(placeOdds(' ; ')).toBe(null);
    expect(placeOdds('nope')).toBe(null);
    expect(placeOdds('1.5; nope')).toBe(null);
  });
});
